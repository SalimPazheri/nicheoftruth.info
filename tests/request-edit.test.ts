import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {PGlite} from '@electric-sql/pglite';
import {editInput,editRequest,canEdit,editable} from '../packages/uam-neon/request-edit.ts';
import type {Access} from '../packages/uam-core/policy.ts';
const staff:Access&{id:string}={id:randomUUID(),role:'EXECUTIVE',scope:'Wayanad',state:'ACTIVE',approved:true,emailVerified:true,mobileVerified:true,permissions:['Q02','Q04','Q11']};
test('edit role, district, status and contact permissions',()=>{
 assert(canEdit(staff,'Wayanad'));
 assert(!canEdit(staff,'Kannur'));
 assert(!canEdit({...staff,role:'VOLUNTEER'},'Wayanad'));
 for(const key of staff.permissions)assert(!canEdit({...staff,permissions:staff.permissions.filter(x=>x!==key)},'Wayanad'));
 for(const status of ['POSTED','DELIVERED','COLLECTED','CANCELLED'])assert(!editable(status));
 assert(!editInput.safeParse({action:'read',id:randomUUID(),role:'ADMIN'}).success);
});
test('edit assigned request atomically with audit, conflict detection and intact stock',async()=>{
 const db=new PGlite();
 const read=(p:string)=>readFile(new URL(p,import.meta.url),'utf8');
 const id=randomUUID(),recipient=randomUUID(),stock=randomUUID();
 const run=async(input:unknown,who=staff)=>{
  await db.exec('BEGIN');
  try{
   const result=await editRequest(db as unknown as PoolClient,who,editInput.parse(input),randomUUID());
   await db.exec('COMMIT');return result;
  }catch(e){await db.exec('ROLLBACK');throw e}
 };
 try{
  await db.exec(await read('./fixtures/quran-foundation.sql'));
  await db.exec(`CREATE SCHEMA uam; CREATE ROLE localhost_access LOGIN;
   ALTER TABLE recipients ADD COLUMN address text;
   CREATE TABLE uam.members(id uuid); CREATE TABLE nqt_uam_delivery_assignments(request_id uuid);
   CREATE TABLE uam.learning_topics(code text PRIMARY KEY,label text,enabled boolean,position integer);
   CREATE TABLE uam.request_topics(request_id text PRIMARY KEY,topic text,custom_text text);
   INSERT INTO uam.learning_topics VALUES ('others','Others',true,1);
   GRANT USAGE ON SCHEMA uam TO localhost_access;
   GRANT SELECT ON uam.learning_topics,uam.request_topics TO localhost_access;
   GRANT INSERT ON uam.request_topics TO localhost_access;
   GRANT SELECT(id,full_name,phone,district,area,normalized_phone),INSERT(address) ON recipients TO localhost_access;
   GRANT SELECT(id,recipient_id,method,status,stockist_id,event_id) ON quran_requests TO localhost_access;
   GRANT SELECT(request_id) ON handovers TO localhost_access;`);
  await db.query("INSERT INTO stockists(id,title,district,locality,contact_name,contact_phone,on_hand,reserved) VALUES($1,'Test','Wayanad','Test','Test','+919999999991',5,1)",[stock]);
  for(const [person,request,phone] of [[recipient,id,'919876543210'],[randomUUID(),randomUUID(),'919876543211']]){
   await db.query("INSERT INTO recipients(id,full_name,address,phone,normalized_phone,district,area) VALUES($1,'Old Name','Old Road',$2,$3,'Wayanad','PIN 670645 · Quran with Tamil')",[person,'+'+phone,phone]);
   await db.query("INSERT INTO quran_requests(id,recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status,stockist_id) VALUES($1,$2,'Old Name',$3,false,now(),'STOCKIST','ASSIGNED',$4)",[request,person,'+'+phone,stock]);
  }
  const get={action:'read',id};
  await db.exec('SET ROLE localhost_access');
  await assert.rejects(run(get),/edit_setup_required/);
  await db.exec('RESET ROLE');
  await db.exec((await read('../0187-development-edit.sql')).replace("current_database() <> 'neondb'",'false'));
  await db.exec('SET ROLE localhost_access');
  const original=await run(get);
  assert.equal(original.values?.address,'Old Road');
  const values={fullName:'New Name',phone:'+919876543210',address:'New Road',state:'Kerala',district:'Wayanad',pin:'670645',translation:'English',topic:'others',topicText:'History',forFriend:true,requesterName:'Friend',requesterPhone:'+919876543212'};
  const save={action:'save',id,revision:original.revision,values};
  await assert.rejects(run({...save,values:{...values,phone:'+91 98765 43211'}}),/quran_duplicate/);
  await assert.rejects(run({...save,values:{...values,district:'Kannur'}}),/forbidden/);
  await assert.rejects(run({...save,values:{...values,pin:'600001'}}),/invalid_pin/);
  await run(save);
  await assert.rejects(run(save),/edit_stale/);
  const updated=await run(get);
  assert.deepEqual(updated.values,values);
  await assert.rejects(db.query('SELECT * FROM uam.quran_edit_history'),/permission denied/);
  await db.exec('RESET ROLE');
  assert.deepEqual((await db.query("SELECT previous_values->>'full_name' AS old,revised_values->>'full_name' AS new FROM uam.quran_edit_history")).rows,[{old:'Old Name',new:'New Name'}]);
  assert.deepEqual((await db.query('SELECT stockist_id,on_hand,reserved FROM quran_requests q JOIN stockists s ON s.id=q.stockist_id WHERE q.id=$1',[id])).rows,[{stockist_id:stock,on_hand:5,reserved:1}]);
  await db.query("UPDATE quran_requests SET status='DELIVERED' WHERE id=$1",[id]);
  await db.exec('SET ROLE localhost_access');
  await assert.rejects(run(get),/edit_locked/);
 }finally{await db.close()}
});
