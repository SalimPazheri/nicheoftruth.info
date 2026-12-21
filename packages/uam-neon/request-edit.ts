import {createHash} from 'node:crypto';
import type {PoolClient} from 'pg';
import {z} from 'zod';
import {permits,type Access} from '../uam-core/policy.ts';
import {deliveryRegistration} from './quran.ts';
import {districtKey} from './postal.ts';
import {lookupPin,parseDelivery} from './postal-directory.ts';
import {HttpError} from './http.ts';
import {one} from './db.ts';

const fields=deliveryRegistration.shape;
const editValues=z.strictObject({
 fullName:fields.fullName,phone:fields.phone,address:fields.address,state:fields.state,
 district:fields.district,pin:fields.pin,translation:fields.translation,topic:fields.topic,
 topicText:fields.topicText,forFriend:fields.forFriend,requesterName:fields.requesterName,
 requesterPhone:fields.requesterPhone,
}).refine(v=>(v.topic==='others')===!!v.topicText)
  .refine(v=>v.forFriend?!!v.requesterName&&!!v.requesterPhone:!v.requesterName&&!v.requesterPhone);
export const editInput=z.discriminatedUnion('action',[
 z.strictObject({action:z.literal('read'),id:z.uuid()}),
 z.strictObject({action:z.literal('save'),id:z.uuid(),revision:z.string().length(64),values:editValues})
]);
export function canEdit(row:Access,scope:string){
 return ['SUPER_ADMIN','ADMIN','EXECUTIVE'].includes(row.role??'')&&
   ['Q02','Q04','Q11'].every(p=>permits(row,p,scope));
}
export function editable(status:string){
 return ['SUBMITTED','NO_STOCK','ASSIGNED','CONTACTED','AWAITING_COLLECTION'].includes(status);
}
type RecordData={recipient_id:string;status:string;method:string;stockist_id:string|null;event_id:string|null;
 full_name:string;phone:string;district:string;area:string;address:string|null;for_friend:boolean;
 requester_name:string;requester_phone:string;topic:string|null;custom_text:string|null};

// Caller holds the application lock and a transaction for both edit and intake operations.
export async function editRequest(tx:PoolClient,row:Access&{id:string},data:z.infer<typeof editInput>,trace:string){
 if(!canEdit(row,row.scope))throw new HttpError(403,'forbidden');
 if(!(await one<{ready:boolean}>(tx,"SELECT to_regclass('uam.quran_edit_history') IS NOT NULL AS ready",[]))?.ready)
   throw new HttpError(503,'edit_setup_required');
 const r=await one<RecordData>(tx,`SELECT q.recipient_id,q.status::text,q.method::text,q.stockist_id,q.event_id,
   r.full_name,r.phone,r.district,r.area,r.address,q.for_friend,q.requester_name,q.requester_phone,t.topic,t.custom_text
   FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id
   LEFT JOIN uam.request_topics t ON t.request_id=q.id::text WHERE q.id=$1 FOR UPDATE OF q,r`,[data.id]);
 if(!r||!canEdit(row,r.district))throw new HttpError(403,'forbidden');
 if(!editable(r.status)||await one(tx,'SELECT 1 FROM public.handovers WHERE request_id=$1',[data.id]))
   throw new HttpError(409,'edit_locked');
 const revision=createHash('sha256').update(JSON.stringify([data.id,r])).digest('hex');
 const info=parseDelivery(r.area);
 const split=r.district.lastIndexOf(', ');
 if(data.action==='read'){
   const topics=(await tx.query('SELECT code,label FROM uam.learning_topics WHERE enabled OR code=$1 ORDER BY position,code',[r.topic])).rows;
   return {revision,topics,values:{fullName:r.full_name,phone:r.phone,address:r.address||(!info?r.area:''),
     state:split<0?'Kerala':r.district.slice(split+2),district:split<0?r.district:r.district.slice(0,split),
     pin:info?.pin??'',translation:info?.language??'Malayalam',topic:r.topic??'',topicText:r.custom_text??'',
     forFriend:r.for_friend,requesterName:r.requester_name,requesterPhone:r.requester_phone},legacy:!info};
 }
 if(revision!==data.revision)throw new HttpError(409,'edit_stale');
 const v=data.values,district=districtKey(v.state,v.district);
 if(!canEdit(row,district))throw new HttpError(403,'forbidden');
 if(!lookupPin(v.pin,district,v.state))throw new HttpError(400,'invalid_pin');
 if(await one(tx,'SELECT 1 FROM public.quran_requests WHERE recipient_id=$1 AND id<>$2',[r.recipient_id,data.id]))
   throw new HttpError(409,'shared_recipient');
 if(await one(tx,`SELECT 1 FROM public.recipients r JOIN public.quran_requests q ON q.recipient_id=r.id
    WHERE q.id<>$1 AND q.status<>'CANCELLED' AND (r.normalized_phone=$2 OR regexp_replace(r.phone,'[^0-9]','','g')=$2) LIMIT 1`,
    [data.id,v.phone.slice(1)]))throw new HttpError(409,'quran_duplicate');
 const revised={...r,full_name:v.fullName,phone:v.phone,district,address:v.address,area:`PIN ${v.pin} · Quran with ${v.translation}`,
   requester_name:v.forFriend?v.requesterName!:v.fullName,requester_phone:v.forFriend?v.requesterPhone!:v.phone,
   for_friend:v.forFriend,topic:v.topic??null,custom_text:v.topicText??null};
 const changed=Object.keys(r).filter(k=>r[k as keyof RecordData]!==revised[k as keyof RecordData]);
 if(!changed.length)return {changed};
 if(r.topic!==revised.topic||r.custom_text!==revised.custom_text){
   if(!v.topic)await tx.query('DELETE FROM uam.request_topics WHERE request_id=$1',[data.id]);
   else if(!(await tx.query(`INSERT INTO uam.request_topics(request_id,topic,custom_text)
    SELECT $1,code,$3 FROM uam.learning_topics WHERE code=$2 AND enabled
    ON CONFLICT(request_id) DO UPDATE SET topic=excluded.topic,custom_text=excluded.custom_text`,
    [data.id,v.topic,v.topicText??null])).rowCount)throw new HttpError(400,'invalid_topic');
 }
 await tx.query(`UPDATE public.recipients SET full_name=$2,phone=$3,normalized_phone=$4,district=$5,area=$6,address=$7 WHERE id=$1`,
   [r.recipient_id,v.fullName,v.phone,v.phone.slice(1),district,revised.area,v.address]);
 await tx.query('UPDATE public.quran_requests SET requester_name=$2,requester_phone=$3,for_friend=$4 WHERE id=$1',
   [data.id,revised.requester_name,revised.requester_phone,v.forFriend]);
 await tx.query('INSERT INTO uam.quran_edit_history(trace_id,request_id,actor_id,previous_values,revised_values) VALUES($1,$2,$3,$4,$5)',
   [trace,data.id,row.id,JSON.stringify(r),JSON.stringify(revised)]);
 return {changed};
}
