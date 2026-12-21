import { z } from 'zod';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { uuid } from '../uam-contracts/index.ts';
import { permits, type Access } from '../uam-core/policy.ts';
import type { Identity } from './auth.ts';
import { one, allowRate } from './db.ts';
import { HttpError } from './http.ts';
import { quranDistricts, quranRegistration } from './quran.ts';
import { inScope } from './quran-operations.ts';

const views=['D05','D07','D08','D09','Q05','Q07','Q08'] as const;
export const eventInput=z.discriminatedUnion('operation',[
 z.strictObject({operation:z.literal('list'),view:z.enum(views)}),
 z.strictObject({operation:z.literal('volunteer'),opId:uuid,eventId:uuid,memberId:uuid,assigned:z.boolean()}),
 z.strictObject({operation:z.literal('volunteer-batch'),opId:uuid,eventId:uuid,memberIds:z.array(uuid).min(1).max(100).refine(ids=>new Set(ids).size===ids.length),assigned:z.boolean()}),
 z.strictObject({operation:z.literal('replenish-request'),opId:uuid,eventId:uuid,quantity:z.number().int().min(1).max(10000)}),
 z.strictObject({operation:z.literal('replenish-fulfill'),opId:uuid,replenishmentId:uuid,stockistId:uuid,crossDistrict:z.boolean(),confirmed:z.literal(true)}),
 z.strictObject({operation:z.literal('replenish-cancel'),opId:uuid,replenishmentId:uuid,confirmed:z.literal(true)}),
 z.strictObject({operation:z.literal('register'),opId:uuid,eventId:uuid,registration:quranRegistration}),
 z.strictObject({operation:z.literal('assign'),opId:uuid,eventId:uuid,requestId:uuid,crossDistrict:z.boolean()}),
 z.strictObject({operation:z.literal('deliver'),opId:uuid,view:z.enum(['D09','Q07']),requestId:uuid,confirmed:z.literal(true)}),
 z.strictObject({operation:z.literal('cancel'),opId:uuid,requestId:uuid,confirmed:z.literal(true)}),
 z.strictObject({operation:z.literal('reassign'),opId:uuid,eventId:uuid,requestId:uuid,crossDistrict:z.boolean()}),
]);
type Data=z.infer<typeof eventInput>;
type Actor=Access & {id:string};
type Event={id:string;district:string;status:string;on_hand:number;reserved:number};
type Request={id:string;recipient_id:string;district:string;status:string;method:string;event_id:string|null;stockist_id:string|null};
export const eventPermission=(d:Data):string=>d.operation==='list'||d.operation==='deliver'?d.view:({volunteer:'D05','volunteer-batch':'D05','replenish-request':'D07','replenish-fulfill':'D06','replenish-cancel':'D06',register:'D08',assign:'Q05',cancel:'Q08',reassign:'Q08'} as const)[d.operation];
function deny():never{throw new HttpError(403,'forbidden');}
function conflict(code:string):never{throw new HttpError(409,code);}
export function eventReservation(net:number,reserved:number){if(![0,1].includes(net)||reserved<net)conflict('EVENT_RESERVATION_MISMATCH');return net;}
export async function eventDistribution(tx:PoolClient,app:string,row:Actor,identity:Identity,data:Data,trace:string){
 const p=eventPermission(data),scope=row.role==='SUPER_ADMIN'?'*':row.scope;
 if(!permits(row,p,row.scope)||(scope!=='*'&&!quranDistricts.includes(scope)))deny();
 const check=(district:string)=>{if(!inScope(row,p,district))deny();};
 const volunteer=row.role==='VOLUNTEER';
 // Only explicit event membership may override a volunteer's district for event operations.
 // Other roles retain their normal district scope; regular stockist APIs are untouched.
 const eventScope=volunteer?'*':scope;
 if(p==='D05'&&!['SUPER_ADMIN','ADMIN'].includes(row.role??''))deny();
 if(volunteer&&['Q05','Q08'].includes(p))deny();
 if(data.operation==='list'){
  const events=(await tx.query(`SELECT e.id,e.title,e.district,e.status::text,e.on_hand,e.reserved FROM public.street_dawa_events e
    WHERE ($1='*' OR lower(trim(e.district))=lower($1))
    AND (CASE WHEN $2='D05' THEN e.status IN ('PLANNED','ACTIVE','CLOSED') WHEN $2='D07' THEN e.status IN ('PLANNED','ACTIVE','CLOSED') WHEN $2 IN ('D08','Q05','Q08') THEN e.status='ACTIVE' ELSE e.status IN ('ACTIVE','CLOSED') END)
    AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM public.nqt_uam_event_volunteers v WHERE v.event_id=e.id AND v.app_key=$4 AND v.member_id=$5)) ORDER BY e.title,e.id LIMIT 200`,[eventScope,data.view,volunteer,app,row.id])).rows;
  const volunteers=data.view==='D05'?(await tx.query(`SELECT m.id,COALESCE(m.profile->>'fullName','Volunteer') AS name,m.scope FROM uam.members m WHERE m.app_key=$1 AND m.state='ACTIVE' AND m.approved_at IS NOT NULL AND m.assigned_role='VOLUNTEER' AND EXISTS (SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission IN ('D07','D08','D09','Q07')) ORDER BY name,m.id LIMIT 200`,[app])).rows:[];
  const assignments=data.view==='D05'?(await tx.query(`SELECT v.event_id,v.member_id,COALESCE(m.profile->>'fullName','Volunteer') AS name,m.scope FROM public.nqt_uam_event_volunteers v JOIN uam.members m ON m.app_key=v.app_key AND m.id=v.member_id JOIN public.street_dawa_events e ON e.id=v.event_id WHERE v.app_key=$1 AND ($2='*' OR lower(trim(e.district))=lower($2)) ORDER BY name LIMIT 500`,[app,scope])).rows:[];
  const items=['Q05','Q08','Q07','D09'].includes(data.view)?(await tx.query(`SELECT q.id,q.public_reference,q.status::text,r.full_name,r.district,CASE WHEN r.area ~ '^PIN [1-9][0-9]{5} · Quran with ' THEN r.district ELSE r.area END AS area,q.event_id,e.title AS event_title FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id LEFT JOIN public.street_dawa_events e ON e.id=q.event_id WHERE ($1='*' OR (lower(trim(r.district))=lower($1) AND (e.id IS NULL OR lower(trim(e.district))=lower($1))))
    AND (CASE WHEN $2='Q05' THEN q.method='STOCKIST' AND q.stockist_id IS NULL AND q.event_id IS NULL AND q.status IN ('SUBMITTED','NO_STOCK') ELSE q.method='STREET_DAWA' AND q.status IN ('ASSIGNED','CONTACTED') AND e.status IN ('ACTIVE','CLOSED') END)
    AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM public.nqt_uam_event_volunteers v WHERE v.event_id=q.event_id AND v.app_key=$4 AND v.member_id=$5)) ORDER BY q.created_at DESC,q.id LIMIT 100`,[eventScope,data.view,volunteer,app,row.id])).rows:[];
  const replenish=data.view==='D07'?(await tx.query(`SELECT x.id,x.event_id,x.quantity,x.status,e.title AS event_title,e.district, x.stockist_id FROM public.nqt_uam_event_replenishment x JOIN public.street_dawa_events e ON e.id=x.event_id WHERE x.app_key=$1 AND ($2='*' OR lower(trim(e.district))=lower($2)) AND (NOT $3::boolean OR EXISTS(SELECT 1 FROM public.nqt_uam_event_volunteers v WHERE v.event_id=e.id AND v.app_key=$1 AND v.member_id=$4)) ORDER BY x.created_at DESC LIMIT 100`,[app,eventScope,volunteer,row.id])).rows:[];
  const canFulfill=data.view==='D07'&&!volunteer&&permits(row,'D06',row.scope);
  const stockists=canFulfill?(await tx.query(`SELECT id,title,district,on_hand,reserved FROM public.stockists WHERE active AND on_hand>reserved AND ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`,[scope])).rows:[];
  return {events,volunteers,assignments,items,replenish,canFulfill,stockists};
 }
 const hash=createHash('sha256').update(JSON.stringify(data)).digest('hex');
 const prior=await one<{app_key:string;actor_id:string;payload_hash:string}>(tx,'SELECT app_key,actor_id,payload_hash FROM public.nqt_uam_stock_operations WHERE operation_id=$1',[data.opId]);
 if(prior){if(prior.app_key!==app||prior.actor_id!==row.id||prior.payload_hash!==hash)conflict('operation_conflict');return {ok:true,replayed:true};}
 // Serialize activation and assignment with the existing event status function. UAM also locks the app row.
 await tx.query('SELECT pg_advisory_xact_lock(621543,651)');
 async function event(id:string){const e=await one<Event>(tx,'SELECT id,district,status::text,on_hand,reserved FROM public.street_dawa_events WHERE id=$1 FOR UPDATE',[id]);if(!e)conflict('EVENT_NOT_FOUND');if(volunteer)await membership(e.id);else check(e.district);return e;}
 async function membership(id:string){if(volunteer&&!await one(tx,'SELECT 1 FROM public.nqt_uam_event_volunteers WHERE event_id=$1 AND app_key=$2 AND member_id=$3',[id,app,row.id]))deny();}
 async function request(id:string){const r=await one<Request>(tx,'SELECT q.id,q.recipient_id,q.status::text,q.method::text,q.event_id,q.stockist_id,r.district FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id WHERE q.id=$1 FOR UPDATE OF q',[id]);if(!r)conflict('REQUEST_NOT_FOUND');if(volunteer){if(r.method!=='STREET_DAWA'||!r.event_id)deny();await membership(r.event_id);}else check(r.district);return r;}
 // Legacy staff ID is attribution only; never authorize using the legacy role.
 let staff=await one<{id:string;email:string}>(tx,'SELECT id,email FROM public.staff_users WHERE auth_subject=$1',[identity.id]);
 if(staff&&staff.email.toLowerCase()!==identity.email.toLowerCase())conflict('identity_mapping_conflict');
 if(!staff){if(await one(tx,'SELECT 1 FROM public.staff_users WHERE lower(email)=lower($1)',[identity.email]))conflict('identity_mapping_conflict');staff=await one<{id:string;email:string}>(tx,`INSERT INTO public.staff_users(auth_subject,display_name,email,role,active) VALUES($1,$2,$3,'EVENT_VOLUNTEER',false) RETURNING id,email`,[identity.id,identity.name||identity.email,identity.email]);}
 if(!staff)conflict('identity_mapping_conflict');const actor=staff.id;
 async function move(e:string,r:string,k:string,n:number,note:string){await tx.query('INSERT INTO public.inventory_movements(event_id,request_id,kind,quantity,performed_by,note) VALUES($1,$2,$3,$4,$5,$6)',[e,r,k,n,actor,note]);}
 async function net(e:Event,r:Request){const n=await one<{net:number}>(tx,`SELECT COALESCE(sum(quantity),0)::int AS net FROM public.inventory_movements WHERE event_id=$1 AND request_id=$2 AND kind IN ('RESERVE','RELEASE')`,[e.id,r.id]);return eventReservation(n?.net??0,e.reserved);}
 async function reserve(e:Event,r:Request){if(await net(e,r)!==0)conflict('EVENT_RESERVATION_MISMATCH');if(e.on_hand-e.reserved<1)return false;await tx.query('UPDATE public.street_dawa_events SET reserved=reserved+1 WHERE id=$1',[e.id]);await move(e.id,r.id,'RESERVE',1,'Event assignment reservation');return true;}
 async function release(e:Event,r:Request){if(await net(e,r)){await tx.query('UPDATE public.street_dawa_events SET reserved=reserved-1 WHERE id=$1',[e.id]);await move(e.id,r.id,'RELEASE',-1,'Event reservation released');}}
 function cross(e:Event,r:Request,approved:boolean){if(e.district.trim().toLowerCase()!==r.district.trim().toLowerCase()&&(scope!=='*'||!approved))conflict('CROSS_DISTRICT_ASSIGNMENT');}
 let target:string,reference:string|undefined;
 if(data.operation==='volunteer'||data.operation==='volunteer-batch'){
  if(!['SUPER_ADMIN','ADMIN'].includes(row.role??''))deny();
  const e=await event(data.eventId);target=e.id;
  const memberIds=data.operation==='volunteer'?[data.memberId]:data.memberIds;
  if(data.assigned&&!['PLANNED','ACTIVE'].includes(e.status))conflict('EVENT_NOT_ELIGIBLE');
  // Validate every target before changing membership; event scope limits the administrator, not the volunteer's home district.
  for(const memberId of memberIds){
   const v=await one<{id:string}>(tx,`SELECT id FROM uam.members m WHERE app_key=$1 AND id=$2 AND ($3::boolean=false OR (assigned_role='VOLUNTEER' AND state='ACTIVE' AND approved_at IS NOT NULL AND EXISTS(SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission IN ('D07','D08','D09','Q07'))))`,[app,memberId,data.assigned]);
   if(!v)deny();
  }
  for(const memberId of memberIds){
   if(data.assigned)await tx.query('INSERT INTO public.nqt_uam_event_volunteers(event_id,app_key,member_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',[e.id,app,memberId]);
   else await tx.query('DELETE FROM public.nqt_uam_event_volunteers WHERE event_id=$1 AND app_key=$2 AND member_id=$3',[e.id,app,memberId]);
  }
 }else if(data.operation==='replenish-request'){
  const e=await event(data.eventId);target=e.id;await membership(e.id);
  if(!['PLANNED','ACTIVE'].includes(e.status)&&!(e.status==='CLOSED'&&await one(tx,`SELECT 1 FROM public.quran_requests WHERE event_id=$1 AND status IN ('ASSIGNED','CONTACTED') LIMIT 1`,[e.id])))conflict('EVENT_NOT_ELIGIBLE');
  await tx.query('INSERT INTO public.nqt_uam_event_replenishment(id,app_key,event_id,quantity,requested_by) VALUES($1,$2,$3,$4,$5)',[data.opId,app,e.id,data.quantity,row.id]);
 }else if(data.operation==='replenish-fulfill'||data.operation==='replenish-cancel'){
  if(volunteer)deny();
  const x=await one<{event_id:string;quantity:number;status:string}>(tx,'SELECT event_id,quantity,status FROM public.nqt_uam_event_replenishment WHERE id=$1 AND app_key=$2 FOR UPDATE',[data.replenishmentId,app]);if(!x||x.status!=='PENDING')conflict('REPLENISHMENT_NOT_PENDING');
  const e=await event(x.event_id);target=e.id;
  if(data.operation==='replenish-fulfill'){
   const s=await one<{id:string;district:string;active:boolean}>(tx,'SELECT id,district,active FROM public.stockists WHERE id=$1 FOR UPDATE',[data.stockistId]);if(!s||!s.active)conflict('STOCKIST_NOT_ACTIVE');check(s.district);
   if(s.district.trim().toLowerCase()!==e.district.trim().toLowerCase()&&(scope!=='*'||!data.crossDistrict))conflict('CROSS_DISTRICT_ASSIGNMENT');
   const transferred=await one<{result:string}>(tx,'SELECT public.nqt_event_transfer($1,$2,$3,$4) AS result',[s.id,e.id,x.quantity,actor]);if(transferred?.result!=='OK')conflict(transferred?.result??'operation_failed');
   await tx.query(`UPDATE public.nqt_uam_event_replenishment SET status='FULFILLED',stockist_id=$2,resolved_by=$3,resolved_at=now() WHERE id=$1`,[data.replenishmentId,s.id,row.id]);
  }else await tx.query(`UPDATE public.nqt_uam_event_replenishment SET status='CANCELLED',resolved_by=$2,resolved_at=now() WHERE id=$1`,[data.replenishmentId,row.id]);
 }else if(data.operation==='register'){
  const e=await event(data.eventId),d=data.registration;target=e.id;
  if(e.status!=='ACTIVE')conflict('EVENT_NOT_ACTIVE');await membership(e.id);if(!volunteer)check(d.district);
  if(!await allowRate(tx,`quran:register:${app}:${row.id}`,600,30))throw new HttpError(429,'try_again_later');
  if(await one(tx,`SELECT 1 FROM public.recipients r JOIN public.quran_requests q ON q.recipient_id=r.id WHERE (r.normalized_phone=$1 OR regexp_replace(r.phone,'[^0-9]','','g')=$1) AND lower(trim(r.full_name))=lower($2) AND lower(trim(r.district))=lower($3) AND q.status<>'CANCELLED' LIMIT 1`,[d.phone.slice(1),d.fullName,d.district]))conflict('quran_duplicate');
  const recipient=await one<{id:string}>(tx,'INSERT INTO public.recipients(full_name,gender,district,area,address,phone,normalized_phone) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',[d.fullName,d.gender??null,d.district,d.area,d.address??null,d.phone,d.phone.slice(1)]);if(!recipient)conflict('operation_failed');
  const created=await one<{id:string;public_reference:string}>(tx,`INSERT INTO public.quran_requests(recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status,event_id) VALUES($1,$2,$3,$4,now(),'STREET_DAWA','ASSIGNED',$5) RETURNING id,public_reference`,[recipient.id,d.forFriend?d.requesterName:d.fullName,d.forFriend?d.requesterPhone:d.phone,d.forFriend,e.id]);if(!created)conflict('operation_failed');
  await reserve(e,{id:created.id,recipient_id:recipient.id,district:d.district,status:'ASSIGNED',method:'STREET_DAWA',event_id:e.id,stockist_id:null});target=created.id;reference=created.public_reference;
 }else{
  const r=await request(data.requestId);target=r.id;reference=undefined;
  if(data.operation==='assign'){
   if(volunteer)deny();if(r.method!=='STOCKIST'||r.stockist_id||r.event_id||!['SUBMITTED','NO_STOCK'].includes(r.status))conflict('REQUEST_NOT_ASSIGNABLE');
   const e=await event(data.eventId);if(e.status!=='ACTIVE')conflict('EVENT_NOT_ACTIVE');cross(e,r,data.crossDistrict);await reserve(e,r);
   await tx.query(`UPDATE public.quran_requests SET method='STREET_DAWA',event_id=$2,stockist_id=NULL,status='ASSIGNED' WHERE id=$1`,[r.id,e.id]);
  }else{
   if(r.method!=='STREET_DAWA'||!r.event_id||!['ASSIGNED','CONTACTED'].includes(r.status))conflict('REQUEST_NOT_ASSIGNABLE');
   const e=await event(r.event_id);if(!['ACTIVE','CLOSED'].includes(e.status))conflict('EVENT_NOT_ELIGIBLE');
   if(data.operation==='deliver'){
    await membership(e.id);const reserved=await net(e,r);
    if(e.on_hand<1||(!reserved&&e.on_hand-e.reserved<1))conflict('INSUFFICIENT_STOCK_PENDING_REPLENISHMENT');
    if(await one(tx,'SELECT 1 FROM public.handovers WHERE recipient_id=$1 OR request_id=$2',[r.recipient_id,r.id]))conflict('RECIPIENT_ALREADY_RECEIVED');
    await tx.query(`INSERT INTO public.handovers(request_id,recipient_id,method,confirmed_by,notes) VALUES($1,$2,'STREET_DAWA',$3,'Physical event delivery confirmed in UAM')`,[r.id,r.recipient_id,actor]);
    await tx.query('UPDATE public.street_dawa_events SET on_hand=on_hand-1,reserved=reserved-$2 WHERE id=$1',[e.id,reserved]);await move(e.id,r.id,'HANDOVER',-1,'Event physical handover');
    await tx.query(`UPDATE public.quran_requests SET status='DELIVERED',completed_at=now() WHERE id=$1`,[r.id]);
   }else if(data.operation==='cancel'){
    if(volunteer)deny();await release(e,r);await tx.query(`UPDATE public.quran_requests SET status='CANCELLED' WHERE id=$1`,[r.id]);
   }else{
    if(volunteer)deny();const dest=await event(data.eventId);if(dest.id===e.id||dest.status!=='ACTIVE')conflict('EVENT_NOT_ELIGIBLE');cross(dest,r,data.crossDistrict);await release(e,r);await reserve(dest,r);await tx.query(`UPDATE public.quran_requests SET event_id=$2,status='ASSIGNED' WHERE id=$1`,[r.id,dest.id]);
   }
  }
  await tx.query('DELETE FROM public.nqt_uam_delivery_assignments WHERE request_id=$1',[r.id]);
 }
 await tx.query('INSERT INTO public.nqt_uam_stock_operations(operation_id,app_key,actor_id,payload_hash) VALUES($1,$2,$3,$4)',[data.opId,app,row.id,hash]);
 await tx.query('INSERT INTO uam.audit_events(app_key,trace_id,actor_id,action,details) VALUES($1,$2,$3,$4,$5::jsonb)',[app,trace,row.id,'event_distribution_'+data.operation,JSON.stringify({operation_id:data.opId,target_id:target,...(data.operation==='volunteer'?{member_id:data.memberId,assigned:data.assigned}:data.operation==='volunteer-batch'?{member_ids:data.memberIds,assigned:data.assigned}:{}),...('eventId' in data?{event_id:data.eventId}:{}),...('requestId' in data?{request_id:data.requestId}:{}),...('replenishmentId' in data?{replenishment_id:data.replenishmentId}:{}),...('quantity' in data?{quantity:data.quantity}:{})})]);
 return {ok:true,reference};
}
