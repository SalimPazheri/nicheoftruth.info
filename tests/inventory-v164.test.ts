import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PoolClient } from 'pg';
import type { Access } from '../packages/uam-core/policy.ts';
import { operations, operationPermission, stockOperations } from '../packages/uam-neon/quran-operations.ts';
import { streetInput, streetPermission, streetDawa } from '../packages/uam-neon/street-dawa.ts';
const id='dc23d47d-74ee-4a19-b895-f7bc4dd4fa16', other='dc23d47d-74ee-4a19-b895-f7bc4dd4fa17';
const actor:Access&{id:string}={id,state:'ACTIVE',role:'ADMIN',scope:'Wayanad',approved:true,emailVerified:true,mobileVerified:true,permissions:['S02']};
const identity={id,email:'fixture@example.test',emailVerified:true,name:'Fixture',issuer:'https://fixture.example/auth/',sessionId:'test'};
const edit={operation:'edit',opId:id,eventId:other,title:'Fixture event',location:'Fixture place',start:'2027-01-02',end:'2027-01-04'};
test('Event editing uses D03 and rejects district, stock and actor injection',async()=>{
 assert.equal(streetPermission(streetInput.parse(edit)),'D03');
 for(const extra of [{district:'Kozhikode'},{on_hand:100},{actor:id},{status:'ACTIVE'}])assert.equal(streetInput.safeParse({...edit,...extra}).success,false);
 assert.equal(streetInput.safeParse({...edit,start:'02/01/2027'}).success,false);
 const db={query(){throw new Error('unexpected database access');}} as unknown as PoolClient;
 await assert.rejects(streetDawa(db,'niche-of-truth',actor,identity,streetInput.parse(edit),id),/forbidden/);
});
test('Unified transfers and cross-district return requests retain independent permission keys',()=>{
 assert.equal(operationPermission(operations.parse({operation:'transfer',opId:id,stockistId:id,destinationId:other,quantity:20,note:'Fixture',crossDistrict:true})),'S07');
 assert.equal(streetPermission(streetInput.parse({operation:'transfer',opId:id,eventId:other,stockistId:id,quantity:20,confirmed:true,crossDistrict:true})),'D06');
 assert.equal(streetPermission(streetInput.parse({operation:'return-request',opId:id,eventId:other,stockistId:id,quantity:5,crossDistrict:true})),'D10');
 assert.equal(streetInput.safeParse({operation:'return-request',opId:id,eventId:other,stockistId:id,quantity:5,crossDistrict:'yes'}).success,false);
});
test('Consolidated inventory queries use the authorized district and include both location types',async()=>{
 const calls:string[]=[];
 const db={async query(sql:string,args:unknown[]){calls.push(sql);assert.deepEqual(args,['Wayanad']);if(sql.includes('UNION ALL'))return {rows:[{physical:'99',reserved:'3'}]};if(sql.includes('FROM public.stockists'))return {rows:[{title:'Permanent',on_hand:79,reserved:1}]};if(sql.includes('FROM public.street_dawa_events'))return {rows:[{title:'Event',on_hand:20,reserved:2}]};throw new Error('unexpected query');}} as unknown as PoolClient;
 const result=await stockOperations(db,'niche-of-truth',actor,identity,operations.parse({operation:'list',view:'S02'}),id);
 assert.deepEqual(result,{stockists:[{title:'Permanent',on_hand:79,reserved:1}],events:[{title:'Event',on_hand:20,reserved:2}],totals:{physical:99,reserved:3}});
 assert.equal(calls.length,3);
 await assert.rejects(stockOperations(db,'niche-of-truth',{...actor,permissions:['D06']},identity,operations.parse({operation:'list',view:'S02'}),id),/forbidden/);
 assert.equal(calls.length,3);
});
