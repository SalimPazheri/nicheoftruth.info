import { z } from 'zod';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { uuid } from '../uam-contracts/index.ts';
import { permits, type Access } from '../uam-core/policy.ts';
import type { Identity } from './auth.ts';
import { one } from './db.ts';
import { HttpError } from './http.ts';
import { quranDistricts } from './quran.ts';
import { inScope } from './quran-operations.ts';
const text=(n:number)=>z.string().trim().min(1).max(n);
const date=z.iso.date();
const quantity=z.number().int().min(1).max(10000);
const views=['D01','D02','D03','D04','D06','D10'] as const;
export const streetInput=z.discriminatedUnion('operation',[
 z.strictObject({operation:z.literal('list'),view:z.enum(views)}),
 z.strictObject({operation:z.literal('create'),opId:uuid,title:text(160),district:z.string().refine(s=>quranDistricts.includes(s)),location:text(160),start:date,end:date}),
 z.strictObject({operation:z.literal('edit'),opId:uuid,eventId:uuid,title:text(160),location:text(160),start:date,end:date}),
 z.strictObject({operation:z.literal('status'),opId:uuid,eventId:uuid,status:z.enum(['ACTIVE','CLOSED']),confirmed:z.literal(true)}),
 z.strictObject({operation:z.literal('transfer'),opId:uuid,eventId:uuid,stockistId:uuid,quantity,confirmed:z.literal(true),crossDistrict:z.boolean().optional()}),
 z.strictObject({operation:z.literal('return-request'),opId:uuid,eventId:uuid,stockistId:uuid,quantity,crossDistrict:z.boolean().optional()}),
 z.strictObject({operation:z.literal('return-receive'),opId:uuid,returnId:uuid,confirmed:z.literal(true)}),
]);
type Data=z.infer<typeof streetInput>;
type Actor=Access & {id:string};
type Event={id:string;district:string;status:string;on_hand:number;reserved:number};
export function streetPermission(d:Data){return d.operation==='list'?d.view:({create:'D02',edit:'D03',status:'D04',transfer:'D06','return-request':'D10','return-receive':'D10'} as const)[d.operation];}
export function eventTransferAllowed(scope:string,eventDistrict:string,stockDistrict:string,approved:boolean){return eventDistrict.trim().toLowerCase()===stockDistrict.trim().toLowerCase()||(scope==='*'&&approved);}
function deny():never{throw new HttpError(403,'forbidden');}
function conflict(code:string):never{throw new HttpError(409,code);}
export async function streetDawa(tx:PoolClient,app:string,row:Actor,identity:Identity,data:Data,trace:string){
 const p=streetPermission(data),scope=row.role==='SUPER_ADMIN'?'*':row.scope;
 if(!permits(row,p,row.scope)||(scope!=='*'&&!quranDistricts.includes(scope)))deny();
 const check=(d:string)=>{if(!inScope(row,p,d))deny();};
 if(data.operation==='list'){
  const events=data.view==='D02'?[]:(await tx.query(`SELECT id,title,district,location,event_date::text,end_date::text,status::text,public_visible,on_hand,reserved,(status IN ('PLANNED','ACTIVE') OR (status='CLOSED' AND EXISTS (SELECT 1 FROM public.quran_requests q WHERE q.event_id=street_dawa_events.id AND q.method='STREET_DAWA' AND q.status IN ('ASSIGNED','CONTACTED')))) AS transfer_eligible FROM public.street_dawa_events WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY event_date DESC,id LIMIT 200`,[scope])).rows;
  const stockists=['D06','D10'].includes(data.view)?(await tx.query(`SELECT id,title,district,on_hand,reserved FROM public.stockists WHERE active AND ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`,[scope])).rows:[];
  const returns=data.view==='D10'?(await tx.query(`SELECT x.id,x.quantity,x.status,e.title AS event_title,s.title AS stockist_title FROM public.nqt_event_returns x JOIN public.street_dawa_events e ON e.id=x.event_id JOIN public.stockists s ON s.id=x.stockist_id WHERE x.status='PENDING' AND ($1='*' OR (lower(trim(e.district))=lower($1) AND lower(trim(s.district))=lower($1))) ORDER BY x.requested_at DESC,x.id LIMIT 100`,[scope])).rows:[];
  return {events,stockists,returns};
 }
 const payloadHash=createHash('sha256').update(JSON.stringify(data)).digest('hex');
 const prior=await one<{app_key:string;actor_id:string;payload_hash:string}>(tx,'SELECT app_key,actor_id,payload_hash FROM public.nqt_uam_stock_operations WHERE operation_id=$1',[data.opId]);
 if(prior){if(prior.app_key!==app||prior.actor_id!==row.id||prior.payload_hash!==payloadHash)conflict('operation_conflict');return {ok:true,replayed:true};}
 let staff=await one<{id:string;email:string}>(tx,'SELECT id,email FROM public.staff_users WHERE auth_subject=$1',[identity.id]);
 if(staff&&staff.email.toLowerCase()!==identity.email.toLowerCase())conflict('identity_mapping_conflict');
 if(!staff){if(await one(tx,'SELECT 1 FROM public.staff_users WHERE lower(email)=lower($1)',[identity.email]))conflict('identity_mapping_conflict');staff=await one<{id:string;email:string}>(tx,`INSERT INTO public.staff_users(auth_subject,display_name,email,role,active) VALUES($1,$2,$3,'EVENT_VOLUNTEER',false) RETURNING id,email`,[identity.id,identity.name||identity.email,identity.email]);}
 if(!staff)conflict('identity_mapping_conflict');
 const actor=staff.id;
 async function event(id:string){const e=await one<Event>(tx,`SELECT id,district,status::text,on_hand,reserved FROM public.street_dawa_events WHERE id=$1 FOR UPDATE`,[id]);if(!e)conflict('EVENT_NOT_FOUND');check(e.district);return e;}
 async function stock(id:string){const s=await one<{district:string;active:boolean}>(tx,'SELECT district,active FROM public.stockists WHERE id=$1 FOR UPDATE',[id]);if(!s||!s.active)conflict('STOCKIST_NOT_ACTIVE');check(s.district);return s;}
 async function call(sql:string,args:unknown[]){const r=await one<{result:string}>(tx,sql,args);if(r?.result!=='OK')conflict(r?.result||'operation_failed');}
 let target:string;
 if(data.operation==='create'){
  check(data.district);if(data.end<data.start)conflict('INVALID_DATES');
  const e=await one<{id:string}>(tx,`INSERT INTO public.street_dawa_events(title,district,location,event_date,end_date,status,public_visible,opening_stock,on_hand,reserved,created_by) VALUES($1,$2,$3,$4,$5,'PLANNED',false,0,0,0,$6) RETURNING id`,[data.title,data.district,data.location,data.start,data.end,actor]);if(!e)conflict('operation_failed');target=e.id;
 }else if(data.operation==='edit'){
  const e=await event(data.eventId);target=e.id;
  if(!['PLANNED','ACTIVE'].includes(e.status))conflict('EVENT_NOT_ELIGIBLE');
  if(data.end<data.start)conflict('INVALID_DATES');
  await tx.query('UPDATE public.street_dawa_events SET title=$2,location=$3,event_date=$4,end_date=$5 WHERE id=$1',[e.id,data.title,data.location,data.start,data.end]);
 }else if(data.operation==='status'){
  // Activating an event closes the previous active event globally. Only app-wide authority can do that.
  if(data.status==='ACTIVE'&&scope!=='*')deny();
  await tx.query('SELECT pg_advisory_xact_lock(621543,651)');
  const e=await event(data.eventId);target=e.id;
  if(e.status==='CANCELLED')conflict('EVENT_NOT_ELIGIBLE');
  // Public visibility remains off until the public request interface is integrated.
  await call('SELECT public.nqt_event_set_status($1,$2::public.event_state,false,$3) AS result',[e.id,data.status,actor]);
 }else if(data.operation==='transfer'||data.operation==='return-request'){
  const e=await event(data.eventId);const s=await stock(data.stockistId);target=e.id;
  if(!eventTransferAllowed(scope,e.district,s.district,data.crossDistrict===true))conflict('CROSS_DISTRICT_EVENT_TRANSFER');
  if(data.operation==='transfer')await call('SELECT public.nqt_event_transfer($1,$2,$3,$4) AS result',[data.stockistId,e.id,data.quantity,actor]);
  else await call('SELECT public.nqt_event_return_request($1,$2,$3,$4) AS result',[e.id,data.stockistId,data.quantity,actor]);
 }else{
  const x=await one<{event_id:string;stockist_id:string;status:string}>(tx,'SELECT event_id,stockist_id,status FROM public.nqt_event_returns WHERE id=$1 FOR UPDATE',[data.returnId]);if(!x)conflict('RETURN_NOT_FOUND');
  const e=await event(x.event_id);const s=await stock(x.stockist_id);if(!eventTransferAllowed(scope,e.district,s.district,scope==='*'))deny();target=e.id;
  await call('SELECT public.nqt_event_return_receive($1,$2) AS result',[data.returnId,actor]);
 }
 await tx.query('INSERT INTO public.nqt_uam_stock_operations(operation_id,app_key,actor_id,payload_hash) VALUES($1,$2,$3,$4)',[data.opId,app,row.id,payloadHash]);
 await tx.query('INSERT INTO uam.audit_events(app_key,trace_id,actor_id,action,details) VALUES($1,$2,$3,$4,$5)',[app,trace,row.id,'street_dawa_'+data.operation,JSON.stringify({event_id:target})]);
 return {ok:true};
}
