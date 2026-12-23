import {editInput,editRequest,canEdit,editable} from './request-edit.ts';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import type { PoolClient } from 'pg';
import { appScope, code, email, phone, registrationSchema, role, uuid, type AppConfig, type Role, type State } from '../uam-contracts/index.ts';
import { active, canManage, permits, privileged, hostedPilot, localOtpOptional, type Access } from '../uam-core/policy.ts';
import { resendEmail, twilioVerify } from '../uam-delivery/providers.ts';
import { identity, type Identity } from './auth.ts';
import { alerts, afterRequest } from './alerts.ts';
import { allowRate, database, digest, one, required, transaction } from './db.ts';
import { eventInput, eventPermission, eventDistribution } from './event-distribution.ts';
import { streetInput, streetPermission, streetDawa } from './street-dawa.ts';
import { operations, operationPermission, stockOperations } from './quran-operations.ts';
import {districtKey} from './postal.ts';
import {lookupPin,parseDelivery} from './postal-directory.ts';
import { deliveryRegistration, quranRead, requestLedger, requestWindow, quranDistricts } from './quran.ts';
import { action, appOrigin, assertReady, endpoint, guard, HttpError, input, json, networkKey } from './http.ts';

type Member = Access & { id: string; mobile: string; mobile_verified_at: Date | null; security_version: number };
type Target = { id: string; scope: string; state: State; assigned_role: Role | null; proposed_role: Role | null; mobile_verified_at: Date | null };
type Db = Pick<PoolClient, 'query'>;

async function member(db: Db, app: string, actor: Identity) {
  return one<Member>(db, `SELECT id, mobile, mobile_verified_at, security_version, state, scope, assigned_role AS role,
    approved_at IS NOT NULL AS approved, email = $5 AS "emailBound", $4 AND email = $5 AS "emailVerified", mobile_verified_at IS NOT NULL AS "mobileVerified",
    ARRAY(SELECT permission FROM uam.role_permissions p WHERE p.app_key = m.app_key AND p.role = m.assigned_role) AS permissions
    FROM uam.members m WHERE app_key = $1 AND auth_issuer = $2 AND auth_subject = $3`,
  [app, actor.issuer, actor.id, actor.emailVerified, actor.email]);
}

async function current(db: Db, app: string, actor: Identity) {
  const row = await member(db, app, actor);
  if (!row || !row.emailBound || (!row.emailVerified && !localOtpOptional())) throw new HttpError(403, 'verified_membership_required');
  return row;
}

async function audit(db: Db, app: string, trace: string, actor: string, event: string, target?: string, details = {}) {
  await db.query('INSERT INTO uam.audit_events(app_key, trace_id, actor_id, target_id, action, details) VALUES ($1,$2,$3,$4,$5,$6)',
    [app, trace, actor, target ?? null, event, JSON.stringify(details)]);
}

async function lockApp(db: Db, app: string) {
  if (!await one(db, 'SELECT app_key FROM uam.apps WHERE app_key=$1 FOR UPDATE', [app])) throw new HttpError(503, 'app_unavailable');
}

async function elevated(db: Db, app: string, actor: Identity, row: Member) {
  return !!await one(db, `SELECT 1 FROM uam.challenges WHERE app_key=$1 AND member_id=$2 AND session_id=$3 AND security_version=$4
    AND destination=$5 AND purpose='stepup' AND consumed_at > now() - interval '10 minutes' LIMIT 1`,
  [app, row.id, actor.sessionId, row.security_version, row.mobile]);
}

async function manage(db: Db, app: string, actor: Identity, pilotSessionAllowed = false) {
  const row = await current(db, app, actor);
  if (!active(row) || !privileged(row.role)) throw new HttpError(403, 'forbidden');
  if (!(pilotSessionAllowed && hostedPilot()) && !localOtpOptional() && !await elevated(db, app, actor, row)) throw new HttpError(403, 'step_up_required');
  return row;
}

export async function accessFor(db: Db, app: string, actor: Identity, permission: string, scope: string | null) {
  const row = await current(db, app, actor);
  if (!permits(row, permission, scope ?? row.scope)) throw new HttpError(403, 'forbidden');
  if (!localOtpOptional() && !hostedPilot() && privileged(row.role) && !await elevated(db, app, actor, row)) throw new HttpError(403, 'step_up_required');
  return row;
}

function sms() {
  if (required('SMS_VERIFICATION_PROVIDER') !== 'twilio') throw new Error('Unsupported SMS provider');
  return twilioVerify(required('SMS_PROVIDER_SERVICE_ID'), required('SMS_PROVIDER_API_KEY'), required('SMS_PROVIDER_API_SECRET'));
}

function invitations() {
  if (required('EMAIL_DELIVERY_PROVIDER') !== 'resend') throw new Error('Unsupported mail provider');
  return resendEmail(required('EMAIL_PROVIDER_API_KEY'), required('EMAIL_FROM'));
}

const purposeSchema = z.enum(['mobile','stepup']);
const verification = z.strictObject({ purpose: purposeSchema });
const check = z.strictObject({ purpose: purposeSchema, challenge: uuid, code });
const invitation = z.strictObject({ id: uuid, email, role: role.exclude(['SUPER_ADMIN']), scope: z.string().min(1).max(100) });
const change = z.discriminatedUnion('operation', [
  z.strictObject({ target: uuid, operation: z.enum(['approve','assign']), role, scope: z.string().min(1).max(100) }),
  z.strictObject({ target: uuid, operation: z.enum(['reject','suspend','deactivate','reactivate','reopen']), reason: z.enum(['reviewed','policy','requested','security']) }),
]);
const permissionChange = z.strictObject({ role: role.exclude(['SUPER_ADMIN']), permissions: z.array(z.string().max(100)).max(100), expected: z.array(z.string().max(100)).max(100).optional() });
const invitationSession = z.strictObject({ token: z.string().regex(/^[\da-f-]{36}\.[\w-]{43}$/) });

function inviteSignature(app: string, id: string) {
  return digest('INVITE_TOKEN_HMAC_KEY', `${app}:${id}`);
}

function verifiedInvite(app: string, token: string) {
  const parsed = invitationSession.safeParse({ token });
  if (!parsed.success) throw new HttpError(400, 'invalid_invitation');
  const [id, signature] = parsed.data.token.split('.');
  const expected = inviteSignature(app, id);
  if (!uuid.safeParse(id).success || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new HttpError(400, 'invalid_invitation');
  return id;
}

function inviteCookie(value: string, age: number) {
  return new Headers({ 'Set-Cookie': `__Host-uam-invitation=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}` });
}

function subjectScope(config: AppConfig, fields: Record<string, string | number | undefined>) {
  const requested = config.scopeField && fields[config.scopeField];
  return typeof requested === 'string' && requested !== appScope && config.scopes.includes(requested) ? requested : 'unassigned';
}

async function saveTopic(tx:Db,id:string,data:{topic?:string;topicText?:string}) {
  if(!data.topic)return;
  const result=await tx.query(`INSERT INTO uam.request_topics(request_id,topic,custom_text)
    SELECT $1,code,$3 FROM uam.learning_topics WHERE code=$2 AND enabled`,[id,data.topic,data.topicText??null]);
  if(result.rowCount!==1)throw new HttpError(400,'invalid_topic');
}

export function uamEndpoint(config: AppConfig) {
  const app = config.key;
  return endpoint(async (request, trace) => {
    const route = action(request);
    guard(request, ['status','admin','audit','learning-topics'].includes(route ?? '') ? 'GET' : 'POST');
    assertReady(config.noticeVersion);
    if (app === 'niche-of-truth' && route === 'learning-topics') {
      if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503,'quran_pilot_unavailable');
      const topics = await database().query('SELECT code,label FROM uam.learning_topics WHERE enabled ORDER BY position,code');
      return json({topics:topics.rows});
    }
    // Anonymous intake only: never grants membership, assignment, or stock access.
    if (app === 'niche-of-truth' && route === 'public-quran-register') {
      if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, 'quran_pilot_unavailable');
      const delivery = await input(request, deliveryRegistration);
      const data = {...delivery,district:districtKey(delivery.state,delivery.district),area:`PIN ${delivery.pin} · Quran with ${delivery.translation}`};
      // Commit rate counters independently, including duplicate/rejected submissions.
      const allowed = await transaction(async tx => {
        const global = await allowRate(tx, `quran:public:${app}:global`, 600, 120);
        if (!global) return false;
        const network = await allowRate(tx, `quran:public:${app}:network:${networkKey(request)}`, 600, 20);
        if (!network) return false;
        return allowRate(tx, `quran:public:${app}:phone:${data.phone}`, 3600, 5);
      });
      if (!allowed) throw new HttpError(429, 'try_again_later');
      let added=false;
      const response=await transaction(async tx => {
        await lockApp(tx, app);
        if(!lookupPin(data.pin,data.district,data.state))throw new HttpError(400,'invalid_pin');
        const existing = await one(tx, `SELECT 1 FROM public.recipients r JOIN public.quran_requests q ON q.recipient_id=r.id
          WHERE (r.normalized_phone=$1 OR regexp_replace(r.phone, '[^0-9]', '', 'g')=$1)
          AND q.status<>'CANCELLED' LIMIT 1`,
          [data.phone.slice(1)]);
        // Do not expose an existing recipient's reference or details to an anonymous caller.
        if (existing) return json({ accepted: true }, 202);
        const recipient = await one<{id:string}>(tx, `INSERT INTO public.recipients(full_name,gender,district,area,address,phone,normalized_phone)
          VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [data.fullName,data.gender ?? null,data.district,data.area,data.address ?? null,data.phone,data.phone.slice(1)]);
        if (!recipient) throw new HttpError(503, 'service_unavailable');
        const created = await one<{id:string;public_reference:string}>(tx, `INSERT INTO public.quran_requests(recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status)
          VALUES($1,$2,$3,$4,now(),'STOCKIST','SUBMITTED') RETURNING id,public_reference`,
          [recipient.id,data.forFriend ? data.requesterName : data.fullName,data.forFriend ? data.requesterPhone : data.phone,data.forFriend]);
        if (!created) throw new HttpError(503, 'service_unavailable');
          await saveTopic(tx,created.id,data);
        await tx.query('INSERT INTO uam.audit_events(app_key, trace_id, action, details) VALUES ($1,$2,$3,$4)',
          [app,trace,'quran_request_registered',JSON.stringify({request_id:created.id,source:'public',district:data.district})]);
        added=true;
        // Uniform response avoids disclosing whether a matching person already exists.
        return json({ accepted: true }, 202);
      });
      if(added)afterRequest(app,data.district);
      return response;
    }
    if (route === 'invitation-session') {
      const data = await input(request, invitationSession);
      const id = verifiedInvite(app, data.token);
      if (!await one(database(), 'SELECT id FROM uam.invitations WHERE app_key=$1 AND id=$2 AND redeemed_at IS NULL AND expires_at>now()', [app, id])) {
        throw new HttpError(400, 'invalid_invitation');
      }
      return json({ ok: true }, 200, inviteCookie(data.token, 86_400));
    }
    let actor: Identity;
    try { actor = await identity(request); }
    catch (error) {
      if (route === 'status' && (localOtpOptional() || hostedPilot()) && error instanceof HttpError && error.status === 401) return json({ authenticated: false, otpRequired: false });
      throw error;
    }
    const db = database();
    if (hostedPilot() && route !== 'status' && route !== 'register' && !active(await current(db, app, actor))) throw new HttpError(403,'forbidden');

    if(app==='niche-of-truth' && route==='alerts'){
      const row=await accessFor(db,app,actor,'Q02',null);
      return alerts(request,app,row,actor.sessionId,actor.expiresAt);
    }
    if (app==='niche-of-truth' && route==='event-distribution') {
      if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503,'quran_pilot_unavailable');
      const data=await input(request,eventInput);
      return transaction(async tx=>{
        await lockApp(tx,app);
        const row=await accessFor(tx,app,actor,eventPermission(data),null);
        return json(await eventDistribution(tx,app,row,actor,data,trace));
      });
    }

    if (app==='niche-of-truth' && route==='street-dawa') {
      if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503,'quran_pilot_unavailable');
      const data=await input(request,streetInput);
      return transaction(async tx=>{
        await lockApp(tx,app);
        const row=await accessFor(tx,app,actor,streetPermission(data),null);
        return json(await streetDawa(tx,app,row,actor,data,trace));
      });
    }

    if(app==='niche-of-truth'&&route==='quran-edit'){
      if(!localOtpOptional()&&!hostedPilot())throw new HttpError(503,'quran_pilot_unavailable');
      const data=await input(request,editInput);
      return transaction(async tx=>{
        await lockApp(tx,app);
        const row=await accessFor(tx,app,actor,'Q04',null);
        const result=await editRequest(tx,row,data,trace);
        if(result.changed?.length)await audit(tx,app,trace,row.id,'quran_request_edited',undefined,{request_id:data.id,fields:result.changed});
        return json(result);
      });
    }

    // V1.6.2 local-only stockist pilot, with UAM authorization and atomic ledger writes.
    if (app==='niche-of-truth' && route==='quran-operations') {
      if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503,'quran_pilot_unavailable');
      const data=await input(request,operations);
      return transaction(async tx=>{
        await lockApp(tx,app);
        const row=await accessFor(tx,app,actor,operationPermission(data),null);
        return json(await stockOperations(tx,app,row,actor,data,trace));
      });
    }

    // NQT V1.6.1: local Development pilot only; no new legacy login or stock writes.
    if (config.key === 'niche-of-truth' && ['quran-register','quran-summary','quran-requests','quran-pending'].includes(route ?? '')) {
      if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, 'quran_pilot_unavailable');
      const permission = route === 'quran-register' ? 'Q03' : route === 'quran-summary' ? 'Q01' : route === 'quran-pending' ? 'Q09' : 'Q02';
      if (route === 'quran-register') {
        const delivery = await input(request, deliveryRegistration);
        const data = {...delivery,district:districtKey(delivery.state,delivery.district),area:`PIN ${delivery.pin} · Quran with ${delivery.translation}`};
        const response=await transaction(async tx => {
          await lockApp(tx, app);
          const row = await accessFor(tx, app, actor, permission, data.district);
          if (!await allowRate(tx, `quran:register:${app}:${row.id}`, 600, 30)) throw new HttpError(429, 'try_again_later');
          if(!lookupPin(data.pin,data.district,data.state))throw new HttpError(400,'invalid_pin');
          const existing = await one(tx, `SELECT 1 FROM public.recipients r JOIN public.quran_requests q ON q.recipient_id=r.id
            WHERE (r.normalized_phone=$1 OR regexp_replace(r.phone, '[^0-9]', '', 'g')=$1)
            AND q.status<>'CANCELLED' LIMIT 1`,
            [data.phone.slice(1)]);
          if (existing) throw new HttpError(409, 'quran_duplicate');
          const recipient = await one<{id:string}>(tx, `INSERT INTO public.recipients(full_name,gender,district,area,address,phone,normalized_phone)
            VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [data.fullName,data.gender ?? null,data.district,data.area,data.address ?? null,data.phone,data.phone.slice(1)]);
          if (!recipient) throw new HttpError(503, 'service_unavailable');
          const created = await one<{id:string;public_reference:string;status:string}>(tx, `INSERT INTO public.quran_requests(recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status)
            VALUES($1,$2,$3,$4,now(),'STOCKIST','SUBMITTED') RETURNING id,public_reference,status`,
            [recipient.id,data.forFriend ? data.requesterName : data.fullName,data.forFriend ? data.requesterPhone : data.phone,data.forFriend]);
          if (!created) throw new HttpError(503, 'service_unavailable');
          await saveTopic(tx,created.id,data);
          // UAM audit provides authenticated attribution without fabricating a legacy staff identity.
          await audit(tx, app, trace, row.id, 'quran_request_registered', undefined, { request_id: created.id, source: 'assisted', district: data.district });
          return json({ reference: created.public_reference, status: created.status }, 201);
        });
        afterRequest(app,data.district);
        return response;
      }
      const data = await input(request, quranRead);
      return transaction(async tx => {
        await lockApp(tx, app);
        const row = await accessFor(tx, app, actor, permission, null);
        const scope = row.role === 'SUPER_ADMIN' ? '*' : row.scope;
        if (scope !== '*' && !quranDistricts.includes(scope)) throw new HttpError(403, 'forbidden');
        if (route === 'quran-summary') {
          const counts = (await tx.query(`SELECT q.status::text AS status, count(*)::int AS total FROM ${requestLedger}
            JOIN public.recipients r ON r.id=q.recipient_id WHERE ($1='*' OR lower(trim(r.district))=lower($1)) GROUP BY q.status ORDER BY q.status`, [scope])).rows;
          return json({ counts });
        }
        // Q11 is separate: never disclose telephone numbers just because Q02/Q09 is granted.
        const contact = permits(row, 'Q11', row.scope);
        // Older Development roles can insert addresses but cannot read them.
        const canReadAddress = contact && (await tx.query("SELECT has_column_privilege('public.recipients','address','SELECT') AS ok")).rows[0]?.ok;
        const items = (await tx.query(`SELECT q.id,q.public_reference,q.status::text AS status,q.method::text AS method,q.created_at,
          r.full_name,r.district,r.area,${canReadAddress?'r.address':'NULL::text'} AS delivery_address,CASE WHEN $3::boolean THEN
            (SELECT coalesce(rt.custom_text,lt.label) FROM uam.request_topics rt JOIN uam.learning_topics lt ON lt.code=rt.topic WHERE rt.request_id=q.id::text)
            ELSE NULL END AS learning,CASE WHEN $3::boolean THEN r.phone ELSE NULL END AS phone
          FROM ${requestLedger} JOIN public.recipients r ON r.id=q.recipient_id
          WHERE ($1='*' OR lower(trim(r.district))=lower($1)) AND (NOT $2::boolean OR q.status IN ('ASSIGNED','CONTACTED','AWAITING_COLLECTION'))
          AND ($4::text='' OR q.public_reference=$4) ${requestWindow}`,
          [scope,route==='quran-pending',contact,data.reference ?? '',data.status??'ALL',
            data.sort??(route==='quran-pending'?'ASSIGNED':'SUBMITTED'),(data.page??0)*100,data.recipientName??''])).rows;
        for(const item of items) {
          item.can_edit=route==='quran-requests'&&editable(item.status)&&canEdit(row,item.district);
          const info=parseDelivery(item.area);
          if(contact&&['STOCKIST','BY_POST'].includes(item.method)&&item.status!=='CANCELLED')item.can_print=true;
          if(!info)continue;
          if(contact)item.postal_pin=info.pin;
          item.translation_language=info.language;
          item.area=contact?'PIN '+info.pin:'';
          
        }
        return json({ items: items.slice(0,100), truncated: items.length>100 });
      });
    }

    if (route === 'status') {
      const row = await member(db, app, actor);
      if (hostedPilot() && (!row || !active(row))) {
        return json({registered:!!row, name:actor.name, email:actor.email, emailVerified:actor.emailVerified,
          emailBound:row?.emailBound ?? false, otpRequired:false, mobileVerified:row?.mobileVerified ?? false,
          state:row?.state, role:null, active:false, permissions:[], stepUp:false});
      }
      return json({ registered: !!row, name: actor.name, email: actor.email, emailVerified: actor.emailVerified, emailBound: row?.emailBound ?? false, otpRequired: !localOtpOptional() && !hostedPilot(),
        mobileVerified: row?.mobileVerified ?? false, state: row?.state, role: row?.role, active: !!row && active(row),
        permissions: row?.permissions ?? [], stepUp: !!row && privileged(row.role) && await elevated(db, app, actor, row) });
    }

    if (route === 'register') {
      if (!actor.emailVerified && !localOtpOptional()) throw new HttpError(403, 'email_verification_required');
      const schema = registrationSchema(config);
      const data = app === 'niche-of-truth'
        ? { ...await input(request, schema.omit({requestedRole:true})), requestedRole: 'WELL_WISHER' as const } // Legacy non-null field only. Never an assignment.
        : await input(request, schema);
      const destination = phone.safeParse(data.fields[config.contactField]);
      if (!destination.success) throw new HttpError(400, 'invalid_input');
      const token = request.headers.get('cookie')?.split(';').map(value => value.trim())
        .find(value => value.startsWith('__Host-uam-invitation='))?.slice('__Host-uam-invitation='.length);
      await transaction(async tx => {
        await lockApp(tx, app);
        const existing = await member(tx, app, actor);
        if (existing) return;
        let scope = subjectScope(config, data.fields);
        let proposal: Role | null = null;
        let inviteId: string | undefined;
        if (token) {
          if (!actor.emailVerified) throw new HttpError(403, 'email_verification_required');
          const id = verifiedInvite(app, token);
          const invite = await one<{ id: string; role: Role; scope: string }>(tx, `SELECT id, role, scope FROM uam.invitations
            WHERE app_key=$1 AND id=$2 AND email=$3 AND redeemed_at IS NULL AND expires_at>now() FOR UPDATE`, [app, id, actor.email]);
          if (!invite) throw new HttpError(400, 'invalid_invitation');
          scope = invite.scope;
          proposal = invite.role;
          inviteId = invite.id;
        }
        const created = await one<{ id: string }>(tx, `INSERT INTO uam.members
          (app_key,auth_issuer,auth_subject,email,mobile,profile,requested_role,proposed_role,scope)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING id`,
        [app, actor.issuer, actor.id, actor.email, destination.data, JSON.stringify(data.fields), data.requestedRole, proposal, scope]);
        if (!created) throw new HttpError(409, 'membership_conflict');
        await tx.query('INSERT INTO uam.consent_receipts (app_key,member_id,notice_version,locale) VALUES ($1,$2,$3,$4)', [app, created.id, data.noticeVersion, data.locale]);
        if (inviteId) await tx.query('UPDATE uam.invitations SET redeemed_by=$3, redeemed_at=now() WHERE app_key=$1 AND id=$2', [app, inviteId, created.id]);
        await audit(tx, app, trace, created.id, 'access_requested', created.id);
      });
      return json({ ok: true }, 200, inviteCookie('', 0));
    }

    if (route === 'send-code' || route === 'check-code') {
      if (localOtpOptional()) throw new HttpError(403, 'verification_unavailable');
      const data = route === 'send-code' ? await input(request, verification) : await input(request, check);
      const provider = sms();
      const row = await current(db, app, actor);
      if (data.purpose === 'mobile' ? row.state !== 'PENDING' || row.mobileVerified : !active(row) || !privileged(row.role)) {
        throw new HttpError(403, 'verification_unavailable');
      }
      if (route === 'send-code') {
        const keys = [
          [`${app}:sms:member:${row.id}`, 60, 1], [`${app}:sms:destination:${row.mobile}`, 3600, 5],
          [`${app}:sms:network:${networkKey(request)}`, 3600, 30],
        ] as const;
        for (const [key, seconds, limit] of keys) if (!await allowRate(db, key, seconds, limit)) throw new HttpError(429, 'try_again_later');
        const issued = await one<{ id: string }>(db, `INSERT INTO uam.challenges
          (app_key,member_id,purpose,session_id,security_version,destination) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
        [app, row.id, data.purpose, actor.sessionId, row.security_version, row.mobile]);
        const reference = await provider.startVerification(row.mobile);
        await db.query('UPDATE uam.challenges SET provider_ref=$3 WHERE app_key=$1 AND id=$2', [app, issued.id, reference]);
        return json({ challenge: issued.id });
      }
      if (!('code' in data) || typeof data.code !== 'string' || !('challenge' in data)) throw new HttpError(400, 'invalid_input');
      if (!await allowRate(db, `${app}:check:destination:${row.mobile}`, 900, 20)) throw new HttpError(429, 'try_again_later');
      const attempt = await one<{ provider_ref: string }>(db, `UPDATE uam.challenges SET attempts=attempts+1
        WHERE app_key=$1 AND id=$2 AND member_id=$3 AND purpose=$4 AND session_id=$5 AND security_version=$6
        AND destination=$7 AND expires_at>now() AND consumed_at IS NULL AND provider_ref IS NOT NULL AND attempts<5 RETURNING provider_ref`,
      [app, data.challenge, row.id, data.purpose, actor.sessionId, row.security_version, row.mobile]);
      if (!attempt || !await provider.checkVerification(attempt.provider_ref, row.mobile, data.code)) throw new HttpError(400, 'invalid_code');
      await transaction(async tx => {
        await lockApp(tx, app);
        const latest = await current(tx, app, actor);
        if (latest.id !== row.id || latest.mobile !== row.mobile || latest.security_version !== row.security_version ||
          (data.purpose === 'mobile' ? latest.state !== 'PENDING' : !active(latest) || !privileged(latest.role))) throw new HttpError(409, 'verification_changed');
        if (!await one(tx, `UPDATE uam.challenges SET consumed_at=now() WHERE app_key=$1 AND id=$2 AND consumed_at IS NULL
          AND expires_at>now() RETURNING id`, [app, data.challenge])) throw new HttpError(400, 'invalid_code');
        if (data.purpose === 'mobile') await tx.query('UPDATE uam.members SET mobile_verified_at=now(), updated_at=now() WHERE app_key=$1 AND id=$2', [app, row.id]);
        await audit(tx, app, trace, row.id, data.purpose === 'mobile' ? 'mobile_verified' : 'step_up_verified', row.id);
      });
      return json({ ok: true });
    }

    if (route === 'admin' || route === 'audit') {
      const row = await manage(db, app, actor, route === 'admin');
      if (route === 'audit') {
        if (row.role !== 'SUPER_ADMIN') throw new HttpError(403, 'forbidden');
        const result = await db.query(`SELECT id, actor_id, target_id, action, details, trace_id, created_at
          FROM uam.audit_events WHERE app_key=$1 ORDER BY id DESC LIMIT 100`, [app]);
        return json({ events: result.rows });
      }
      if (!permits(row, 'users.list', row.scope)) throw new HttpError(403, 'forbidden');
      const result = await db.query(`SELECT id, state, proposed_role, assigned_role, scope, mobile_verified_at IS NOT NULL AS mobile_verified,
        profile->>$4 AS name, created_at FROM uam.members WHERE app_key=$1 AND ($2='*' OR scope=$2) AND
        ($3 OR (assigned_role IS NULL OR assigned_role NOT IN ('ADMIN','SUPER_ADMIN')) AND proposed_role IS DISTINCT FROM 'ADMIN')
        AND ($5::boolean = false OR state='PENDING') ORDER BY (state='PENDING') DESC, created_at DESC, id LIMIT 100`, [app, row.scope, row.role === 'SUPER_ADMIN', config.displayNameField, hostedPilot()]);
      const grid = (!hostedPilot() || app === 'niche-of-truth') && row.role === 'SUPER_ADMIN' ? (await db.query('SELECT role, permission FROM uam.role_permissions WHERE app_key=$1 ORDER BY role,permission', [app])).rows : [];
      return json({ members: result.rows, grid, otpRequired: !localOtpOptional() && !hostedPilot() });
    }

    if (route === 'member-detail') {
      const data = await input(request, z.strictObject({ id: uuid }));
      return transaction(async tx => {
        await lockApp(tx, app);
        const row = await manage(tx, app, actor, true);
        const target = await one<Target & { profile: Record<string, unknown>; email: string }>(tx,
          'SELECT id, state, scope, assigned_role, proposed_role, profile, email FROM uam.members WHERE app_key=$1 AND id=$2', [app, data.id]);
        if (!target || (hostedPilot() && target.state !== 'PENDING') || !canManage(row, 'users.profile.read', target.scope, target.assigned_role ?? target.proposed_role)) throw new HttpError(403, 'forbidden');
        await audit(tx, app, trace, row.id, 'member_profile_viewed', target.id);
        return json({ profile: target.profile, email: target.email });
      });
    }

    if (route === 'invite') {
      const data = await input(request, invitation);
      if (!config.scopes.includes(data.scope)) throw new HttpError(400, 'invalid_scope');
      const mail = invitations();
      const token = `${data.id}.${inviteSignature(app, data.id)}`;
      await transaction(async tx => {
        await lockApp(tx, app);
        const row = await manage(tx, app, actor);
        if (!canManage(row, 'users.invite', data.scope, data.role)) throw new HttpError(403, 'forbidden');
        const pending = await one(tx, `INSERT INTO uam.invitations(app_key,id,email,role,scope,created_by)
          VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`, [app, data.id, data.email, data.role, data.scope, row.id]);
        if (pending) await audit(tx, app, trace, row.id, 'invitation_created', undefined, { inviteId: data.id, role: data.role, scope: data.scope });
        else if (!await one(tx, `SELECT id FROM uam.invitations WHERE app_key=$1 AND id=$2 AND email=$3 AND role=$4 AND scope=$5
          AND created_by=$6 AND redeemed_at IS NULL AND expires_at>now()`, [app, data.id, data.email, data.role, data.scope, row.id])) throw new HttpError(409, 'invitation_conflict');
      });
      await mail.sendInvitation({ to: data.email, origin: appOrigin(), token, id: data.id });
      return json({ ok: true });
    }

    if (route === 'permissions') {
      const data = await input(request, permissionChange);
      if (data.permissions.some(permission => !config.permissions.includes(permission))) throw new HttpError(400, 'invalid_permission');
      await transaction(async tx => {
        await lockApp(tx, app);
        const pilot = hostedPilot() && app === 'niche-of-truth';
        const row = await manage(tx, app, actor, pilot);
        if (row.role !== 'SUPER_ADMIN') throw new HttpError(403, 'forbidden');
        if (pilot || data.expected) {
          const saved = await tx.query<{permission:string}>('SELECT permission FROM uam.role_permissions WHERE app_key=$1 AND role=$2', [app, data.role]);
          const expected = new Set(data.expected);
          if (!data.expected || saved.rows.length !== expected.size || saved.rows.some(p => !expected.has(p.permission)))
            throw new HttpError(409, 'permissions_stale');
        }
        await tx.query('DELETE FROM uam.role_permissions WHERE app_key=$1 AND role=$2', [app, data.role]);
        await tx.query('INSERT INTO uam.role_permissions(app_key,role,permission) SELECT $1,$2,unnest($3::text[])', [app, data.role, [...new Set(data.permissions)]]);
        await audit(tx, app, trace, row.id, 'permissions_updated', undefined, { role: data.role, permissions: [...new Set(data.permissions)] });
      });
      return json({ ok: true });
    }

    if (route === 'member-change') {
      const data = await input(request, change);
      await transaction(async tx => {
        await lockApp(tx, app);
        if (hostedPilot() && (data.operation !== 'reject' && (data.operation !== 'approve' || data.role === 'SUPER_ADMIN' || (data.role === 'ADMIN' && app !== 'niche-of-truth')))) throw new HttpError(403,'forbidden');
        const row = await manage(tx, app, actor, true);
        const target = await one<Target>(tx, `SELECT id, scope, state, assigned_role, proposed_role, mobile_verified_at FROM uam.members
          WHERE app_key=$1 AND id=$2 FOR UPDATE`, [app, data.target]);
        if (!target) throw new HttpError(404, 'member_not_found');
        if (hostedPilot() && (target.state !== 'PENDING' || privileged(target.proposed_role) || privileged(target.assigned_role))) throw new HttpError(403,'forbidden');
        const operation = data.operation;
        const permission = ['approve','reject','reopen'].includes(operation) ? 'users.approve' : operation === 'assign' ? 'users.assign' : 'users.lifecycle';
        if (row.id === target.id || !canManage(row, permission, target.scope, target.assigned_role ?? target.proposed_role)) throw new HttpError(403, 'forbidden');
        if (target.assigned_role === 'SUPER_ADMIN' && target.state === 'ACTIVE') {
          const other = await one(tx, `SELECT 1 FROM uam.members WHERE app_key=$1 AND id<>$2 AND state='ACTIVE' AND assigned_role='SUPER_ADMIN' LIMIT 1`, [app, target.id]);
          if (!other) throw new HttpError(409, 'last_super_admin');
        }
        if ('role' in data) {
          if (app === 'niche-of-truth' && (data.role === 'SUPER_ADMIN' || (data.role === 'ADMIN' && row.role !== 'SUPER_ADMIN'))) throw new HttpError(403, 'forbidden');
          if (!config.scopes.includes(data.scope) || (data.role === 'SUPER_ADMIN' && data.scope !== appScope)) throw new HttpError(400, 'invalid_scope');
          if (!canManage(row, permission, data.scope, data.role)) throw new HttpError(403, 'forbidden');
          if (operation === 'approve' && target.state === 'ACTIVE' && target.assigned_role === data.role && target.scope === data.scope) return;
          if ((operation === 'approve' ? target.state !== 'PENDING' : target.state !== 'ACTIVE') || (!target.mobile_verified_at && !localOtpOptional() && !(hostedPilot() && operation === 'approve'))) throw new HttpError(409, 'invalid_transition');
          await tx.query(`UPDATE uam.members SET state='ACTIVE', assigned_role=$3, scope=$4, approved_at=now(), approved_by=$5,
            security_version=security_version+1, updated_at=now() WHERE app_key=$1 AND id=$2`, [app, target.id, data.role, data.scope, row.id]);
        } else {
          const transitions = { reject: ['PENDING','REJECTED'], suspend: ['ACTIVE','SUSPENDED'], deactivate: ['ACTIVE','DEACTIVATED'],
            reactivate: ['SUSPENDED','ACTIVE'], reopen: ['REJECTED','PENDING'] } as const;
          const [from, to] = transitions[data.operation];
          if (target.state === to) return;
          if (target.state !== from && !(operation === 'deactivate' && target.state === 'SUSPENDED') &&
            !(operation === 'reopen' && target.state === 'DEACTIVATED')) throw new HttpError(409, 'invalid_transition');
          await tx.query(`UPDATE uam.members SET state=$3, security_version=security_version+1,
            approved_at=CASE WHEN $3='DEACTIVATED' THEN NULL ELSE approved_at END,
            mobile_verified_at=CASE WHEN state='DEACTIVATED' AND $3='PENDING' THEN NULL ELSE mobile_verified_at END,
            updated_at=now() WHERE app_key=$1 AND id=$2`, [app, target.id, to]);
        }
        await audit(tx, app, trace, row.id, `member_${operation}`, target.id, 'role' in data ? { role: data.role, scope: data.scope } : { reason: data.reason });
      });
      return json({ ok: true });
    }

    throw new HttpError(404, 'not_found');
  });
}
