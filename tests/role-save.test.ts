import test from 'node:test';
import assert from 'node:assert/strict';
import {database} from '../packages/uam-neon/db.ts';
import {uamEndpoint} from '../packages/uam-neon/members.ts';
import {appConfig} from '../integrations/niche-of-truth/config.ts';

test('Hosted role settings load, compare and save only for active Super Admin',async t=>{
 const origin='https://freequran.nicheoftruth.info';
 const env={...process.env};
 t.after(()=>{process.env=env});
 Object.assign(process.env,{VERCEL:'1',VERCEL_ENV:'production',UAM_APP_ORIGIN:origin,
   DATABASE_URL:'postgres://ep-mute-band-beklilbq.c-9.us-east-2.aws.neon.tech/neondb',
   NEON_AUTH_BASE_URL:'https://ep-mute-band-beklilbq.neonauth.c-9.us-east-2.aws.neon.tech'});
 t.mock.method(globalThis,'fetch',async()=>Response.json({user:{id:'user',email:'test@example.com',emailVerified:true},session:{userId:'user',id:'session'}}));
 const actor={role:'SUPER_ADMIN',approved:true,state:'ACTIVE',emailVerified:true,emailBound:true,scope:'*',permissions:[]};
 const writes:string[]=[];
 const query=async(sql:string)=>{
   if(sql.includes('FROM uam.members m WHERE'))return {rows:[actor]};
   if(sql.includes('FROM uam.apps'))return {rows:[{}]};
   if(sql.startsWith('SELECT')&&sql.includes('FROM uam.role_permissions'))return {rows:[{role:'ADMIN',permission:'Q02'}]};
   if(/^(INSERT|DELETE|UPDATE)/.test(sql))writes.push(sql);
   return {rows:[]};
 };
 t.mock.method(database(),'query',query);
 t.mock.method(database(),'connect',async()=>({query,release(){}}));
 const handle=uamEndpoint(appConfig);
 const call=(body?:object)=>handle(new Request(origin+'/api/uam/'+(body?'permissions':'admin'),{
   method:body?'POST':'GET',headers:{origin,cookie:'__Host-uam-neon-session=fixture','content-type':'application/json'},body:JSON.stringify(body)}));
 const draft={role:'ADMIN',permissions:['Q02','Q04','Q11'],expected:['Q02']};
 assert.deepEqual((await (await call()).json()).grid,[{role:'ADMIN',permission:'Q02'}]);
 actor.role='ADMIN';
 assert.equal((await call(draft)).status,403);
 actor.role='SUPER_ADMIN';
 assert.equal((await call({...draft,role:'SUPER_ADMIN'})).status,400);
 assert.equal((await call({...draft,expected:[]})).status,409);
 assert.equal((await call({...draft,expected:undefined})).status,409);
 assert.equal(writes.length,0);
 assert.equal((await call(draft)).status,200);
 assert.equal(writes.length,3);
 assert.match(writes[2],/audit_events/);
});
