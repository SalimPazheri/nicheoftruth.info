import { z } from 'zod';
import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';
import { phone, uuid } from '../uam-contracts/index.ts';
import { permits, type Access } from '../uam-core/policy.ts';
import type { Identity } from './auth.ts';
import { one } from './db.ts';
import { HttpError } from './http.ts';
import { quranDistricts, postalNote } from './quran.ts';

const text = (n:number) => z.string().trim().min(1).max(n);
import {lookupPin,parseDelivery,rankStockists} from './postal-directory.ts';
import {postalDistricts} from './postal.ts';
const district = z.string().refine(s=>postalDistricts.has(s));
const qty = z.number().int().min(1).max(10000);
const opId = uuid;
export const operations = z.discriminatedUnion('operation', [
  z.strictObject({operation:z.literal('list'),view:z.enum(['S02','S03','S04','S05','S07','S12','Q05','Q06','Q07','Q08'])}),
  z.strictObject({operation:z.literal('create'),opId,title:text(160),district,state:text(100),pin:z.string().regex(/^[1-9][0-9]{5}$/),locality:text(140),contactName:text(160),contactPhone:phone,stockistType:z.enum(['MASJID','LIBRARY','SHOP','STOCKIST']),address:z.string().trim().max(500).optional()}),
  z.strictObject({operation:z.literal('prime'),opId,stockistId:uuid,prime:z.boolean()}),
  z.strictObject({operation:z.literal('receive'),opId,stockistId:uuid,quantity:qty,note:text(300)}),
  z.strictObject({operation:z.literal('transfer'),opId,stockistId:uuid,destinationId:uuid,quantity:qty,note:text(300),crossDistrict:z.boolean().optional()}),
  z.strictObject({operation:z.literal('assign'),opId,requestId:uuid,stockistId:uuid,crossDistrict:z.boolean()}),
  z.strictObject({operation:z.literal('reassign'),opId,requestId:uuid,stockistId:uuid,crossDistrict:z.boolean()}),
  z.strictObject({operation:z.literal('cancel'),opId,requestId:uuid}),
  z.strictObject({operation:z.literal('delegate'),opId,requestId:uuid,memberId:uuid}),
  z.strictObject({operation:z.literal('post'),opId,requestId:uuid,stockistId:uuid,dispatchConfirmed:z.literal(true)}),
  z.strictObject({operation:z.literal('deliver'),opId,requestId:uuid,physicallyConfirmed:z.literal(true)}),
]);
export type Operation = z.infer<typeof operations>;
type Actor = Access & {id:string};
type Stock = {id:string;title:string;district:string;locality:string;active:boolean;is_prime:boolean;on_hand:number;reserved:number;stockist_type:string};
type Req = {id:string;recipient_id:string;district:string;stockist_id:string|null;status:string;method:string};
export const operationPermission = (d:Operation):string => d.operation==='list'?d.view:({create:'S03',prime:'S04',receive:'S05',transfer:'S07',assign:'Q05',reassign:'Q08',cancel:'Q08',delegate:'Q06',deliver:'Q07',post:'Q07'} as const)[d.operation];
export function inScope(row:Access, permission:string, value:string) {
  const canonical=quranDistricts.find(d=>d.toLowerCase()===value.trim().toLowerCase());
  return canonical ? permits(row,permission,canonical) : postalDistricts.has(value) && permits(row,permission,value);
}
function deny():never {throw new HttpError(403,'forbidden');}
function conflict(code:string):never {throw new HttpError(409,code);}
function assertScope(row:Access,p:string,d:string){if(!inScope(row,p,d))deny();}
const stockCols='id,title,district,locality,active,is_prime,on_hand,reserved,stockist_type';
export async function stockOperations(tx:PoolClient, app:string, row:Actor, identity:Identity, data:Operation, trace:string) {
  const p=operationPermission(data);
  if (!permits(row,p,row.scope) || (row.role!=='SUPER_ADMIN' && row.scope!=='*' && !quranDistricts.includes(row.scope))) deny();
  const scope=row.role==='SUPER_ADMIN'?'*':row.scope;
  if(data.operation==='list') {
    const view=data.view;
    if(view==='S02') {
      const stockists=(await tx.query<Stock>(`SELECT ${stockCols} FROM public.stockists WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`,[scope])).rows;
      const events=(await tx.query(`SELECT id,title,district,location,status::text,on_hand,reserved FROM public.street_dawa_events WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`,[scope])).rows;
      const totals=await one<{physical:string;reserved:string}>(tx,`SELECT COALESCE(sum(on_hand),0)::text AS physical, COALESCE(sum(reserved),0)::text AS reserved FROM (SELECT on_hand,reserved FROM public.stockists WHERE ($1='*' OR lower(trim(district))=lower($1)) UNION ALL SELECT on_hand,reserved FROM public.street_dawa_events WHERE ($1='*' OR lower(trim(district))=lower($1))) inventory`,[scope]);
      return {stockists,events,totals:{physical:Number(totals?.physical??0),reserved:Number(totals?.reserved??0)}};
    }
    if(view==='S12') {
      const movements=(await tx.query(`SELECT m.id,m.kind::text AS kind,m.quantity,m.created_at,m.note,COALESCE(s.title,e.title) AS title FROM public.inventory_movements m LEFT JOIN public.stockists s ON s.id=m.stockist_id LEFT JOIN public.street_dawa_events e ON e.id=m.event_id WHERE ($1='*' OR lower(trim(COALESCE(s.district,e.district)))=lower($1)) ORDER BY m.created_at DESC,m.id LIMIT 100`,[scope])).rows;
      return {movements};
    }
    const stockists=(view==='Q06'||view==='Q07')?[]:(await tx.query<Stock>(`SELECT ${stockCols} FROM public.stockists WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title`,[scope])).rows;
    if(view.startsWith('S')) return {stockists};
    const print=view==='Q07'&&permits(row,'Q11',row.scope);
    const address=print&&(await tx.query("SELECT has_column_privilege('public.recipients','address','SELECT') AS ok")).rows[0]?.ok;
    const items=(await tx.query(`SELECT ${address?'r.address':'NULL::text'} AS delivery_address,${print?'r.phone':'NULL::text'} AS phone,q.id,q.public_reference,q.status::text AS status,r.full_name,r.district,r.area,q.stockist_id,s.title AS stockist_title, a.member_id AS assigned_member_id
      FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id LEFT JOIN public.stockists s ON s.id=q.stockist_id
      LEFT JOIN public.nqt_uam_delivery_assignments a ON a.request_id=q.id AND a.app_key=$2
      WHERE q.method='STOCKIST' AND ($1='*' OR (lower(trim(r.district))=lower($1) AND (s.id IS NULL OR lower(trim(s.district))=lower($1))))
      AND (CASE WHEN $3='Q05' THEN q.status IN ('SUBMITTED','NO_STOCK') AND q.stockist_id IS NULL ELSE q.status IN ('ASSIGNED','CONTACTED') AND q.stockist_id IS NOT NULL END)
      AND (NOT $4::boolean OR a.member_id=$5) ORDER BY q.created_at DESC,q.id LIMIT 100`,[scope,app,view,view==='Q07'&&row.role==='VOLUNTEER',row.id])).rows;
    const volunteers=view==='Q06'?(await tx.query(`SELECT m.id,COALESCE(m.profile->>'fullName','Volunteer') AS name,m.scope FROM uam.members m WHERE m.app_key=$1 AND m.state='ACTIVE' AND m.approved_at IS NOT NULL AND m.assigned_role='VOLUNTEER' AND ($2='*' OR m.scope=$2) AND EXISTS(SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission='Q07') ORDER BY name LIMIT 200`,[app,scope])).rows:[];
    const assigning=view==='Q05'||view==='Q08';
    const addresses=new Map<string,string>();
    if(assigning && stockists.length && (await tx.query("SELECT has_column_privilege('public.stockists','address','SELECT') AS ok")).rows[0]?.ok){
      const result=await tx.query('SELECT id,address FROM public.stockists WHERE id=ANY($1::uuid[])',[stockists.map(s=>s.id)]);
      for(const s of result.rows)addresses.set(s.id,s.address);
    }
    for(const item of items){
      const info=parseDelivery(item.area);
      if(print){item.can_print=true;item.postal_pin=info?.pin}
      if(!info)continue;
      item.area=item.district;
      item.translation_language=info.language;
      if(assigning)item.nearest=rankStockists(info.pin,item.district,stockists,addresses);
    }
    return {stockists,items,volunteers};
  }
  // All calls run inside the UAM transaction and app lock. No caller-provided actor.
  const prior=await one<{app_key:string;actor_id:string;payload_hash:string}>(tx,'SELECT app_key,actor_id,payload_hash FROM public.nqt_uam_stock_operations WHERE operation_id=$1',[data.opId]);
  const payloadHash=createHash('sha256').update(JSON.stringify(data)).digest('hex');
  if(prior){if(prior.app_key!==app || prior.actor_id!==row.id || prior.payload_hash!==payloadHash) conflict('operation_conflict');return {ok:true,replayed:true};}
  let staff=await one<{id:string;email:string}>(tx,'SELECT id,email FROM public.staff_users WHERE auth_subject=$1',[identity.id]);
  if(staff && staff.email.toLowerCase()!==identity.email.toLowerCase()) conflict('identity_mapping_conflict');
  if(!staff){
    if(await one(tx,'SELECT 1 FROM public.staff_users WHERE lower(email)=lower($1)',[identity.email])) conflict('identity_mapping_conflict');
    staff=await one<{id:string;email:string}>(tx,`INSERT INTO public.staff_users(auth_subject,display_name,email,role,active) VALUES($1,$2,$3,'EVENT_VOLUNTEER',false) RETURNING id,email`,[identity.id,identity.name||identity.email,identity.email]);
  }
  if(!staff) conflict('identity_mapping_conflict');
  const actor=staff.id;
  async function stock(id:string){const s=await one<Stock>(tx,`SELECT ${stockCols} FROM public.stockists WHERE id=$1 FOR UPDATE`,[id]);if(!s)conflict('stockist_not_found');assertScope(row,p,s.district);return s;}
  async function move(s:string,k:string,n:number,req:string|null,note:string){await tx.query(`INSERT INTO public.inventory_movements(stockist_id,request_id,kind,quantity,performed_by,note) VALUES($1,$2,$3,$4,$5,$6)`,[s,req,k,n,actor,note]);}
  async function reserve(s:Stock,r:Req){if(!s.active||s.on_hand-s.reserved<1)conflict('insufficient_stock');await tx.query('UPDATE public.stockists SET reserved=reserved+1 WHERE id=$1',[s.id]);await move(s.id,'RESERVE',1,r.id,'Quran assignment');}
  async function reservation(s:Stock,r:Req){const result=await one<{net:number}>(tx,`SELECT COALESCE(sum(quantity),0)::int AS net FROM public.inventory_movements WHERE stockist_id=$1 AND request_id=$2 AND kind IN ('RESERVE','RELEASE')`,[s.id,r.id]);if(result?.net!==1||s.reserved<1)conflict('reservation_mismatch');}
  async function release(s:Stock,r:Req){await reservation(s,r);await tx.query('UPDATE public.stockists SET reserved=reserved-1 WHERE id=$1',[s.id]);await move(s.id,'RELEASE',-1,r.id,'Quran reservation released');}
  let target:string;
  if(data.operation==='create') {
    assertScope(row,p,data.district);
    if(!lookupPin(data.pin,data.district,data.state))throw new HttpError(400,'invalid_pin');
    const s=await one<{id:string}>(tx,`INSERT INTO public.stockists(title,district,locality,address,contact_name,contact_phone,stockist_type,is_prime,active,on_hand,reserved) VALUES($1,$2,$3,$4,$5,$6,$7,false,true,0,0) RETURNING id`,[data.title,data.district,data.locality+' · '+data.pin,data.address??null,data.contactName,data.contactPhone,data.stockistType]);if(!s)conflict('stockist_not_found');target=s.id;
  } else if(data.operation==='prime'||data.operation==='receive'||data.operation==='transfer') {
    if(data.operation==='transfer'&&data.stockistId===data.destinationId)conflict('same_stockist');
    const s=await stock(data.stockistId);target=s.id;
    if(data.operation==='prime') await tx.query('UPDATE public.stockists SET is_prime=$2 WHERE id=$1',[s.id,data.prime]);
    else if(data.operation==='receive') {if(!s.active)conflict('stockist_inactive');await tx.query('UPDATE public.stockists SET on_hand=on_hand+$2 WHERE id=$1',[s.id,data.quantity]);await move(s.id,'ISSUE',data.quantity,null,data.note);}
    else {const d=await stock(data.destinationId);if(s.district.trim().toLowerCase()!==d.district.trim().toLowerCase()&&(scope!=='*'||!data.crossDistrict))conflict('cross_district_confirmation');if(!s.active||!d.active||s.on_hand-s.reserved<data.quantity)conflict('insufficient_stock');await tx.query('UPDATE public.stockists SET on_hand=on_hand-$2 WHERE id=$1',[s.id,data.quantity]);await tx.query('UPDATE public.stockists SET on_hand=on_hand+$2 WHERE id=$1',[d.id,data.quantity]);await move(s.id,'TRANSFER_OUT',-data.quantity,null,`To ${d.id}: ${data.note}`);await move(d.id,'TRANSFER_IN',data.quantity,null,`From ${s.id}: ${data.note}`);}
  } else {
    const r=await one<Req>(tx,`SELECT q.id,q.recipient_id,q.stockist_id,q.status::text AS status,q.method::text AS method,r.district FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id WHERE q.id=$1 FOR UPDATE OF q`,[data.requestId]);
    if(!r)conflict('request_not_found');assertScope(row,p,r.district);target=r.id;
    if(r.method!=='STOCKIST')conflict('event_not_supported');
    if(data.operation==='assign'||data.operation==='reassign') {
      const dest=await stock(data.stockistId);if(dest.district.trim().toLowerCase()!==r.district.trim().toLowerCase()&&!data.crossDistrict)conflict('cross_district_confirmation');
      if(data.operation==='assign'){if(r.stockist_id||!['SUBMITTED','NO_STOCK'].includes(r.status))conflict('request_not_assignable');}
      else {if(!r.stockist_id||!['ASSIGNED','CONTACTED'].includes(r.status))conflict('request_not_assignable');if(r.stockist_id===dest.id)conflict('same_stockist');await release(await stock(r.stockist_id),r);}
      await reserve(dest,r);await tx.query(`UPDATE public.quran_requests SET stockist_id=$2,status='ASSIGNED' WHERE id=$1`,[r.id,dest.id]);
      await tx.query('DELETE FROM public.nqt_uam_delivery_assignments WHERE request_id=$1',[r.id]);
    } else {
      if(!r.stockist_id||!['ASSIGNED','CONTACTED'].includes(r.status))conflict('request_not_assignable');const s=await stock(r.stockist_id);
      if(data.operation==='delegate'){
        const v=await one<{scope:string}>(tx,`SELECT scope FROM uam.members m WHERE app_key=$1 AND id=$2 AND state='ACTIVE' AND approved_at IS NOT NULL AND assigned_role='VOLUNTEER' AND EXISTS(SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission='Q07')`,[app,data.memberId]);
        if(!v||!(v.scope==='*'||(v.scope.toLowerCase()===r.district.trim().toLowerCase()&&v.scope.toLowerCase()===s.district.trim().toLowerCase()))||(scope!=='*'&&v.scope!==scope))deny();
        await tx.query(`INSERT INTO public.nqt_uam_delivery_assignments(request_id,app_key,member_id) VALUES($1,$2,$3) ON CONFLICT(request_id) DO UPDATE SET app_key=EXCLUDED.app_key,member_id=EXCLUDED.member_id`,[r.id,app,data.memberId]);
      } else if(data.operation==='cancel'){
        await release(s,r);await tx.query(`UPDATE public.quran_requests SET status='CANCELLED' WHERE id=$1`,[r.id]);await tx.query('DELETE FROM public.nqt_uam_delivery_assignments WHERE request_id=$1',[r.id]);
      } else {
        if(row.role==='VOLUNTEER'&&!await one(tx,'SELECT 1 FROM public.nqt_uam_delivery_assignments WHERE request_id=$1 AND app_key=$2 AND member_id=$3',[r.id,app,row.id]))deny();
        const postal=data.operation==='post';
        if(postal&&data.stockistId!==s.id)conflict('stockist_changed');
        await reservation(s,r);if(s.on_hand<1)conflict('insufficient_stock');
        if(await one(tx,'SELECT 1 FROM public.handovers WHERE recipient_id=$1 OR request_id=$2',[r.recipient_id,r.id]))conflict('recipient_already_received');
        await tx.query(`INSERT INTO public.handovers(request_id,recipient_id,method,confirmed_by,notes) VALUES($1,$2,'STOCKIST',$3,$4)`,[r.id,r.recipient_id,actor,postal?'Parcel handed to postal service':'Physical delivery confirmed in UAM']);
        await tx.query('UPDATE public.stockists SET on_hand=on_hand-1,reserved=reserved-1 WHERE id=$1',[s.id]);await move(s.id,'HANDOVER',-1,r.id,postal?postalNote:'Physical handover');
        await tx.query(`UPDATE public.quran_requests SET status='DELIVERED',completed_at=now() WHERE id=$1`,[r.id]);
        await tx.query('DELETE FROM public.nqt_uam_delivery_assignments WHERE request_id=$1',[r.id]);
      }
    }
  }
  await tx.query(`INSERT INTO public.nqt_uam_stock_operations(operation_id,app_key,actor_id,payload_hash) VALUES($1,$2,$3,$4)`,[data.opId,app,row.id,payloadHash]);
  await tx.query(`INSERT INTO uam.audit_events(app_key,trace_id,actor_id,action,details) VALUES($1,$2,$3,$4,$5::jsonb)`,[app,trace,row.id,'quran_'+data.operation,JSON.stringify({operation_id:data.opId,target_id:target})]);
  return {ok:true};
}
