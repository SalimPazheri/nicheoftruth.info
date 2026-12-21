import {requestLedger} from '../packages/uam-neon/quran.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { operations, operationPermission, inScope } from '../packages/uam-neon/quran-operations.ts';
import type { Access } from '../packages/uam-core/policy.ts';
const id='dc23d47d-74ee-4a19-b895-f7bc4dd4fa16';
const other='dc23d47d-74ee-4a19-b895-f7bc4dd4fa17';
const base:Access={state:'ACTIVE',role:'VOLUNTEER',scope:'Kozhikode',approved:true,emailVerified:true,mobileVerified:true,permissions:['Q07']};
test('stock operations validate quantities, physical confirmation and reject caller-supplied identities',()=>{
  const receive={operation:'receive',opId:id,stockistId:other,quantity:10,note:'Fixture'};
  assert.equal(operations.safeParse(receive).success,true);
  for(const quantity of [0,-1,1.5,10001])assert.equal(operations.safeParse({...receive,quantity}).success,false);
  assert.equal(operations.safeParse({...receive,actor:'untrusted'}).success,false);
  const delivery={operation:'deliver',opId:id,requestId:other,physicallyConfirmed:true};
  assert.equal(operations.safeParse(delivery).success,true);
  assert.equal(operations.safeParse({...delivery,physicallyConfirmed:false}).success,false);
  assert.equal(operations.safeParse({...delivery,memberId:id}).success,false);
});
test('stock mutations map to independent permissions and district scope',()=>{
  assert.equal(operationPermission(operations.parse({operation:'deliver',opId:id,requestId:other,physicallyConfirmed:true})),'Q07');
  assert.equal(operationPermission(operations.parse({operation:'reassign',opId:id,requestId:other,stockistId:id,crossDistrict:false})),'Q08');
  assert.equal(operationPermission(operations.parse({operation:'assign',opId:id,requestId:other,stockistId:id,crossDistrict:false})),'Q05');
  assert.equal(inScope(base,'Q07',' kOZHIKODE '),true);
  assert.equal(inScope(base,'Q07','Kannur'),false);
  assert.equal(inScope(base,'S05','Kozhikode'),false);
  assert.equal(inScope({...base,state:'SUSPENDED'},'Q07','Kozhikode'),false);
});

import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { PoolClient } from 'pg';
import { stockOperations } from '../packages/uam-neon/quran-operations.ts';
const read=(path:string)=>readFile(new URL(path,import.meta.url),'utf8');
test('isolated PostgreSQL stock cycle: reserve, delegate, deliver once, replay receipt, release, transfer, and scope',async()=>{
  const db=new PGlite();
  const app='niche-of-truth', adminId=randomUUID(), volunteerId=randomUUID(), adminAuth=randomUUID(), volunteerAuth=randomUUID(), issuer='https://fixture.example/auth/';
  const admin={...base,id:adminId,role:'SUPER_ADMIN' as const,scope:'*',permissions:[]};
  const volunteer={...base,id:volunteerId,permissions:['Q07']};
  const identity={id:adminAuth,email:'admin@example.test',emailVerified:true,name:'Fixture Admin',issuer,sessionId:'admin-session'};
  const volunteerIdentity={id:volunteerAuth,email:'volunteer@example.test',emailVerified:true,name:'Fixture Volunteer',issuer,sessionId:'volunteer-session'};
  const execute=async(body:unknown,actor=admin as Access&{id:string},auth=identity)=>{
    await db.exec('BEGIN');
    try {const result=await stockOperations(db as unknown as PoolClient,app,actor,auth,operations.parse(body),randomUUID());await db.exec('COMMIT');return result;}
    catch(error){await db.exec('ROLLBACK');throw error;}
  };
  const mutate=(body:Record<string,unknown>,actor?:Access&{id:string},auth?:typeof identity)=>execute({opId:randomUUID(),...body},actor,auth);
  const balance=async(id:string)=> (await db.query<{on_hand:number;reserved:number}>('SELECT on_hand,reserved FROM public.stockists WHERE id=$1',[id])).rows[0];
  try{
    await db.exec(await read('../packages/uam-neon/001-initial.sql'));
    await db.exec(await read('../packages/uam-neon/002-grants.sql'));
    await db.exec(await read('./fixtures/quran-foundation.sql'));
    await db.exec(`ALTER TABLE public.stockists ADD COLUMN is_prime boolean NOT NULL DEFAULT false, ADD COLUMN stockist_type text NOT NULL DEFAULT 'STOCKIST'; ALTER TABLE public.recipients ADD COLUMN address text; CREATE ROLE localhost_access LOGIN; GRANT uam_runtime TO localhost_access; ALTER TABLE uam.members ADD CONSTRAINT members_active_approval_dev_check CHECK(state<>'ACTIVE' OR (assigned_role IS NOT NULL AND approved_at IS NOT NULL));`);
    // Only the isolated fixture bypasses the live database-name guard. Never change the delivered SQL file.
    for(const file of ['./fixtures/0161-grants.sql','../0162-development-stock.sql']) await db.exec((await read(file)).replace("current_database() <> 'neondb'",'false'));
    for(const [member,subject,email,role,scope] of [[adminId,adminAuth,identity.email,'SUPER_ADMIN','*'],[volunteerId,volunteerAuth,volunteerIdentity.email,'VOLUNTEER','Kozhikode']]) await db.query(`INSERT INTO uam.members(app_key,id,auth_issuer,auth_subject,email,mobile,profile,requested_role,scope,state,assigned_role,approved_at,mobile_verified_at) VALUES($1,$2,$3,$4,$5,'+919876543210','{"fullName":"Fixture"}','VOLUNTEER',$6,'ACTIVE',$7,now(),now())`,[app,member,issuer,subject,email,scope,role]);
    await db.query(`INSERT INTO uam.role_permissions(app_key,role,permission) VALUES($1,'VOLUNTEER','Q07')`,[app]);
    const first=randomUUID(),second=randomUUID(),third=randomUUID(),recipient=randomUUID(),recipient2=randomUUID(),request=randomUUID(),request2=randomUUID();
    for(const [id,district] of [[first,'Kozhikode'],[second,'Kozhikode'],[third,'Kannur']])await db.query(`INSERT INTO public.stockists(id,title,district,locality,contact_name,contact_phone) VALUES($1,'Fixture stockist',$2,'Fixture','Fixture','+919876543210')`,[id,district]);
    for(const id of [recipient,recipient2])await db.query(`INSERT INTO public.recipients(id,full_name,district,area,phone) VALUES($1,'Fixture recipient','Kozhikode','Fixture','+919876543211')`,[id]);
    for(const [id,person] of [[request,recipient],[request2,recipient2]])await db.query(`INSERT INTO public.quran_requests(id,recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status) VALUES($1,$2,'Fixture','+919876543211',false,now(),'STOCKIST','SUBMITTED')`,[id,person]);
    const mailing=randomUUID(),person=randomUUID();
    await db.query("INSERT INTO public.recipients(id,full_name,district,area,phone) VALUES($1,'Test','Kozhikode','PIN 673001 · Quran with Tamil','+919876543211')",[person]);
    await db.query("INSERT INTO public.quran_requests(id,recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status) VALUES($1,$2,'Test','+919876543211',false,now(),'STOCKIST','SUBMITTED')",[mailing,person]);
    const eventId=randomUUID(),eventRequest=randomUUID();
    await db.query("INSERT INTO public.street_dawa_events(id,title,district,location,event_date) VALUES($1,'Test','Kozhikode','Test',current_date)",[eventId]);
    await db.query("INSERT INTO public.quran_requests(id,recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status,event_id) VALUES($1,$2,'Test','+919876543211',false,now(),'STREET_DAWA','ASSIGNED',$3)",[eventRequest,person,eventId]);
    await db.query("UPDATE public.recipients SET address='Sample House, Test Street' WHERE id=$1",[recipient]);
    await db.exec('SET ROLE localhost_access');
    const receipt={operation:'receive',opId:randomUUID(),stockistId:first,quantity:10,note:'Test receipt'};
    await execute(receipt);await execute(receipt);assert.deepEqual(await balance(first),{on_hand:10,reserved:0});
    await mutate({operation:'assign',requestId:request,stockistId:first,crossDistrict:false});assert.deepEqual(await balance(first),{on_hand:10,reserved:1});
    await assert.rejects(mutate({operation:'deliver',requestId:request,physicallyConfirmed:true},volunteer,volunteerIdentity),/forbidden/);
    await mutate({operation:'delegate',requestId:request,memberId:volunteerId});
    const listing={operation:'list',view:'Q07'};
    const before=await execute(listing);
    assert.equal((before as {items:any[]}).items[0].delivery_address,null);
    await db.exec('RESET ROLE');
    await db.exec((await read('../0185-development-address.sql')).replace("current_database() <> 'neondb'",'false'));
    await db.exec('SET ROLE localhost_access');
    const after=await execute(listing);
    assert.equal((after as {items:any[]}).items[0].delivery_address,'Sample House, Test Street');
    const hidden=await execute(listing,volunteer,volunteerIdentity);
    assert.equal((hidden as {items:any[]}).items[0].delivery_address,null);
    assert.equal((hidden as {items:any[]}).items[0].can_print,undefined);
    await mutate({operation:'deliver',requestId:request,physicallyConfirmed:true},volunteer,volunteerIdentity);assert.deepEqual(await balance(first),{on_hand:9,reserved:0});
    await assert.rejects(mutate({operation:'deliver',requestId:request,physicallyConfirmed:true},volunteer,volunteerIdentity),/request_not_assignable/);
    await mutate({operation:'transfer',stockistId:first,destinationId:second,quantity:3,note:'Test transfer'});assert.deepEqual(await balance(first),{on_hand:6,reserved:0});assert.deepEqual(await balance(second),{on_hand:3,reserved:0});
    await mutate({operation:'assign',requestId:request2,stockistId:first,crossDistrict:false});
    await mutate({operation:'reassign',requestId:request2,stockistId:second,crossDistrict:false});assert.deepEqual(await balance(first),{on_hand:6,reserved:0});assert.deepEqual(await balance(second),{on_hand:3,reserved:1});
    await mutate({operation:'cancel',requestId:request2});assert.deepEqual(await balance(second),{on_hand:3,reserved:0});
    const districtAdmin={...admin,role:'ADMIN' as const,scope:'Kozhikode',permissions:['S07']};
    await assert.rejects(mutate({operation:'transfer',stockistId:first,destinationId:third,quantity:1,note:'Forbidden transfer'},districtAdmin),/forbidden/);assert.deepEqual(await balance(first),{on_hand:6,reserved:0});
    assert.equal((await db.query('SELECT request_id FROM public.handovers WHERE request_id=$1',[request])).rows.length,1);
    await mutate({operation:'assign',requestId:mailing,stockistId:second,crossDistrict:false});
    const post={opId:randomUUID(),operation:'post',requestId:mailing,stockistId:second,dispatchConfirmed:true};
    await assert.rejects(execute({...post,requestId:eventRequest}),/event_not_supported/);
    assert(!operations.safeParse({...post,dispatchConfirmed:false}).success);
    await assert.rejects(execute({...post,stockistId:first}),/stockist_changed/);
    await assert.rejects(execute(post,volunteer,volunteerIdentity),/forbidden/);
    assert.deepEqual(await balance(second),{on_hand:3,reserved:1});
    await execute(post);await execute(post);
    await assert.rejects(execute({...post,opId:randomUUID()}),/request_not_assignable/);
    await assert.rejects(mutate({operation:'deliver',requestId:mailing,physicallyConfirmed:true}),/request_not_assignable/);
    assert.deepEqual(await balance(second),{on_hand:2,reserved:0});
    assert.deepEqual((await db.query(`SELECT status,method FROM ${requestLedger} WHERE id=$1`,[mailing])).rows,[{status:'POSTED',method:'BY_POST'}]);
    assert.deepEqual((await db.query(`SELECT status,method FROM ${requestLedger} WHERE id=$1`,[request])).rows,[{status:'DELIVERED',method:'STOCKIST'}]);
  }finally{await db.close();}
});
