import webpush from 'web-push';
import {waitUntil} from '@vercel/functions';
import {z} from 'zod';
import {createHash} from 'node:crypto';
import {database} from './db.ts';
import {input,json,HttpError} from './http.ts';
import {hostedPilot} from '../uam-core/policy.ts';

const endpoint=z.string().max(1900).refine(s=>{
 try {
  const u=new URL(s);
  return u.protocol==='https:' && !u.username && !u.password && !u.port && !u.hash &&
    ['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(u.hostname)
    && u.pathname.length>1 && u.href===s;
 } catch {return false}
});
const subscription=z.object({endpoint,keys:z.object({
 p256dh:z.string().regex(/^[A-Za-z0-9_-]{87}$/),auth:z.string().regex(/^[A-Za-z0-9_-]{22}$/)
})});
const command=z.discriminatedUnion('op',[
 z.strictObject({op:z.literal('list')}),
 z.strictObject({op:z.literal('enable'),subscription}),
 z.strictObject({op:z.literal('disable'),endpoint})
]);
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
function key(){
 return hostedPilot() && process.env.NQT_PUSH_PRIVATE ? process.env.NQT_PUSH_PUBLIC : undefined;
}
export async function alerts(request:Request, app:string, member:{id:string;scope:string;role:string|null;security_version:number}, session:string, expires?:string){
 const data=await input(request,command);
 const db=database();
 const scope=member.role==='SUPER_ADMIN'?'*':member.scope;
 if(data.op==='list'){
  const {rows}=await db.query(`SELECT q.public_reference AS ref, q.created_at AS stamp,r.district
   FROM public.quran_requests q JOIN public.recipients r ON q.recipient_id=r.id
   WHERE q.method='STOCKIST' AND ($1='*' OR lower(trim(r.district))=lower($1))
   ORDER BY q.created_at DESC,q.id DESC LIMIT 30`,[scope]);
  return json({items:rows,owner:hash(app+member.id),key:key()});
 }
 if(data.op==='disable'){
  await db.query('DELETE FROM uam.nqt_push WHERE app=$1 AND member=$2 AND endpoint=$3',[app,member.id,data.endpoint]);
 } else {
  if(!key() || !expires || !(Date.parse(expires)>Date.now())) throw new HttpError(503,'push_unavailable');
  const s=data.subscription;
  await db.query(`INSERT INTO uam.nqt_push(endpoint,app,member,sid,version,keys,expires)
   VALUES($1,$2,$3,$4,$5,$6,least($7::timestamptz,now()+interval '7 days'))
   ON CONFLICT(endpoint) DO UPDATE SET app=excluded.app,member=excluded.member,sid=excluded.sid,
   version=excluded.version,keys=excluded.keys,expires=excluded.expires`,
   [s.endpoint,app,member.id,hash(session),member.security_version,JSON.stringify(s.keys),expires]);
 }
 return json({ok:true});
}
export async function revokeAlerts(session:string){
 if(hostedPilot()) await database().query('DELETE FROM uam.nqt_push WHERE sid=$1',[hash(session)]);
}
async function dispatch(app:string,district:string,publicKey:string){
 const db=database();
 await db.query('DELETE FROM uam.nqt_push WHERE expires<=now()');
 const {rows}=await db.query(`SELECT p.endpoint,p.keys,p.sid FROM uam.nqt_push p
 JOIN uam.members m ON m.app_key=p.app AND m.id::text=p.member
 WHERE p.app=$1 AND p.expires>now() AND p.version=m.security_version
 AND m.state='ACTIVE' AND m.approved_at IS NOT NULL
 AND (m.assigned_role='SUPER_ADMIN' OR ((m.scope='*' OR lower(m.scope)=lower($2)) AND EXISTS
 (SELECT 1 FROM uam.role_permissions rp WHERE rp.app_key=m.app_key AND rp.role=m.assigned_role AND rp.permission='Q02')))`,[app,district]);
 const send=async(row:Record<string,unknown>)=>{
  const parsed=subscription.safeParse(row);
  if(!parsed.success)return;
  try{
   await webpush.sendNotification(parsed.data,JSON.stringify({kind:'new-request'}),{
    TTL:300,timeout:4000,urgency:'high',vapidDetails:{subject:'https://freequran.nicheoftruth.info',publicKey,privateKey:process.env.NQT_PUSH_PRIVATE!}
   });
  }catch(e){
   const status=(e as {statusCode?:number}).statusCode;
   if(status===404||status===410)await db.query('DELETE FROM uam.nqt_push WHERE endpoint=$1 AND sid=$2',[row.endpoint,row.sid]);
   else console.warn('nqt_push_failed',status);
  }
 };
 for(let i=0;i<rows.length;i+=12)await Promise.allSettled(rows.slice(i,i+12).map(send));
}
export function afterRequest(app:string,district:string){
 const publicKey=key();
 if(publicKey)try{waitUntil(dispatch(app,district,publicKey).catch(()=>console.warn('nqt_dispatch_failed')))}catch{console.warn('nqt_dispatch_unavailable')}
}
