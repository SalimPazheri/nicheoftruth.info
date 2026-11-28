import { z } from 'zod';
import { phone, uuid } from '../../packages/uam-contracts/index.ts';
import { identity } from '../../packages/uam-neon/auth.ts';
import { database, digest, one, transaction } from '../../packages/uam-neon/db.ts';
import { action, assertReady, endpoint, guard, HttpError, input, json, networkKey } from '../../packages/uam-neon/http.ts';
import { accessFor } from '../../packages/uam-neon/members.ts';
import { appConfig, districts, guideIntentions, guideLanguages } from './config.ts';

const language = z.enum(guideLanguages);
const intention = z.enum(guideIntentions);
const district = z.enum(districts);
const name = z.string().trim().min(1).max(160);
const feedback = z.strictObject({ submission: uuid, name, phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,29}$/), district,
  message: z.string().trim().min(1).max(5000) });

export const publicSite = endpoint(async request => {
  const route = action(request);
  if (route === 'guide') {
    guard(request, 'GET');
    const url = new URL(request.url);
    const fields = z.tuple([language, intention]).safeParse([url.searchParams.get('language'), url.searchParams.get('intention')]);
    if (!fields.success) throw new HttpError(400, 'invalid_input');
    const row = await one<{ phone: string | null }>(database(), 'SELECT niche.resolve_guide($1,$2) AS phone', fields.data);
    return json({ phone: row?.phone ?? null });
  }
  if (route === 'feedback') {
    guard(request, 'POST');
    const data = await input(request, feedback);
    const quota = await one<{ ok: boolean }>(database(), 'SELECT niche.take_feedback_quota($1) AS ok',
      [digest('RATE_LIMIT_HMAC_KEY', `feedback:${networkKey(request)}`)]);
    if (!quota?.ok) throw new HttpError(429, 'try_again_later');
    const result = await one<{ ok: boolean }>(database(), 'SELECT niche.submit_feedback($1,$2,$3,$4,$5) AS ok',
      [data.submission, data.name, data.phone, data.district, data.message]);
    if (!result?.ok) throw new HttpError(409, 'submission_conflict');
    return json({ ok: true });
  }
  throw new HttpError(404, 'not_found');
});

const guideBody = z.strictObject({ id: uuid.optional(), name, phone, languages: z.array(language).min(1).max(4),
  intentions: z.array(intention).min(1).max(5), active: z.boolean() });

export const siteAdmin = endpoint(async (request, trace) => {
  assertReady(appConfig.noticeVersion);
  const route = action(request);
  const app = appConfig.key;
  guard(request, route === 'feedback' || route === 'guides' ? 'GET' : 'POST');
  const actor = await identity(request);
  const db = database();
  if (route === 'feedback') {
    const url = new URL(request.url);
    const selected = url.searchParams.get('district');
    const day = url.searchParams.get('date');
    if ((selected && !district.safeParse(selected).success) || (day && !z.iso.date().safeParse(day).success)) throw new HttpError(400, 'invalid_filter');
    const row = await accessFor(db, app, actor, 'feedback.read', selected);
    const result = await db.query(`SELECT created_at, name, phone, district, message FROM niche.feedback_entries
      WHERE ($1::text IS NULL OR district=$1) AND ($2::date IS NULL OR (created_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Kolkata')
        AND created_at < (($2::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')))
      AND ($3='*' OR district=$3) ORDER BY created_at DESC, id DESC LIMIT 200`, [selected || null, day || null, row.scope]);
    return json({ rows: result.rows });
  }
  if (route === 'guides') {
    await accessFor(db, app, actor, 'guides.read', '*');
    return json({ rows: (await db.query(`SELECT id,name,phone,languages,intentions,is_active FROM niche.guide_numbers
      ORDER BY created_at DESC,id LIMIT 200`)).rows });
  }
  if (route === 'guide-save' || route === 'guide-remove') {
    const data = route === 'guide-save' ? await input(request, guideBody) : await input(request, z.strictObject({ id: uuid }));
    await transaction(async tx => {
      await tx.query('SELECT app_key FROM uam.apps WHERE app_key=$1 FOR UPDATE', [app]);
      const row = await accessFor(tx, app, actor, 'guides.manage', '*');
      const saved = 'name' in data ? await one<{ id: string }>(tx, data.id
        ? 'UPDATE niche.guide_numbers SET name=$1,phone=$2,languages=$3,intentions=$4,is_active=$5 WHERE id=$6 RETURNING id'
        : 'INSERT INTO niche.guide_numbers(name,phone,languages,intentions,is_active) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [data.name, data.phone, [...new Set(data.languages)], [...new Set(data.intentions)], data.active, ...(data.id ? [data.id] : [])])
        : await one<{ id: string }>(tx, 'DELETE FROM niche.guide_numbers WHERE id=$1 RETURNING id', [data.id]);
      if (!saved) throw new HttpError(404, 'guide_not_found');
      await tx.query(`INSERT INTO uam.audit_events(app_key,actor_id,action,details,trace_id) VALUES ($1,$2,$3,$4,$5)`,
        [app, row.id, route === 'guide-remove' ? 'guide_removed' : data.id ? 'guide_updated' : 'guide_created', JSON.stringify({ guideId: saved.id }), trace]);
    });
    return json({ ok: true });
  }
  throw new HttpError(404, 'not_found');
});
