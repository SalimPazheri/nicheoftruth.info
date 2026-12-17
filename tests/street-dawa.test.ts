import assert from 'node:assert/strict';
import { test } from 'node:test';
import { streetInput, streetPermission, streetDawa, eventTransferAllowed } from '../packages/uam-neon/street-dawa.ts';
import type { PoolClient } from 'pg';
import type { Access } from '../packages/uam-core/policy.ts';
const id='dc23d47d-74ee-4a19-b895-f7bc4dd4fa16';
const other='dc23d47d-74ee-4a19-b895-f7bc4dd4fa17';
const transfer={operation:'transfer',opId:id,eventId:id,stockistId:other,quantity:10,confirmed:true};
test('Street Dawa transfer requires explicit receipt, valid quantity and no caller-supplied actor',()=>{
 assert.equal(streetPermission(streetInput.parse(transfer)),'D06');
 for(const quantity of [0,-1,1.5,10001]) assert.equal(streetInput.safeParse({...transfer,quantity}).success,false);
 assert.equal(streetInput.safeParse({...transfer,confirmed:false}).success,false);
 assert.equal(streetInput.safeParse({...transfer,actor:id}).success,false);
 assert.equal(streetInput.safeParse({operation:'list',view:'D09'}).success,false);
});
test('Street Dawa return and activation require separate permission keys and explicit confirmation',()=>{
 assert.equal(streetPermission(streetInput.parse({operation:'return-receive',opId:id,returnId:other,confirmed:true})),'D10');
 assert.equal(streetPermission(streetInput.parse({operation:'status',opId:id,eventId:other,status:'ACTIVE',confirmed:true})),'D04');
 assert.equal(streetInput.safeParse({operation:'return-receive',opId:id,returnId:other}).success,false);
});
test('Unauthorized Street Dawa calls fail before database access',async()=>{
 const row:Access&{id:string}={id,state:'ACTIVE',role:'VOLUNTEER',scope:'Kozhikode',approved:true,emailVerified:true,mobileVerified:true,permissions:['D08','D09']};
 const identity={id,email:'fixture@example.test',emailVerified:true,name:'Fixture',issuer:'https://fixture.example/auth/',sessionId:'test'};
 const db={query(){throw new Error('unexpected database access');}} as unknown as PoolClient;
 await assert.rejects(streetDawa(db,'niche-of-truth',row,identity,streetInput.parse(transfer),id),/forbidden/);
 await assert.rejects(streetDawa(db,'niche-of-truth',{...row,state:'SUSPENDED',permissions:['D06']},identity,streetInput.parse(transfer),id),/forbidden/);
});

test('Cross-district event transfer requires app-wide scope and explicit approval',()=>{
 assert.equal(eventTransferAllowed('*','Wayanad','Kozhikode',true),true);
 assert.equal(eventTransferAllowed('*','Wayanad','Kozhikode',false),false);
 assert.equal(eventTransferAllowed('Wayanad','Wayanad','Kozhikode',true),false);
 assert.equal(eventTransferAllowed('Wayanad','Wayanad',' wayanad ',false),true);
 assert.equal(streetInput.safeParse({...transfer,crossDistrict:true}).success,true);
});
