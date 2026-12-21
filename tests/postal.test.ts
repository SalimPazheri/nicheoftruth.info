import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deliveryRegistration} from '../packages/uam-neon/quran.ts';
import {regions,districtKey} from '../packages/uam-neon/postal.ts';
import {lookupPin,parseDelivery,postalRows,rankStockists} from '../packages/uam-neon/postal-directory.ts';
import {inScope} from '../packages/uam-neon/quran-operations.ts';
const valid={fullName:'Test Recipient',phone:'+919876543210',state:'Kerala',district:'Wayanad',address:'Test street',pin:'670645',translation:'Malayalam',forFriend:false,consent:true};
test('delivery fields, custom languages and consent',()=>{
 for(const translation of ['Malayalam','Tamil','English','Kannada','اردو'])assert(deliveryRegistration.safeParse({...valid,translation}).success);
 for(const patch of [{pin:'067890'},{pin:'12345'},{pin:'12345x'},{address:'  '},{address:undefined},{state:''},{district:''},{translation:'Other'},{translation:''},{consent:false},{role:'ADMIN'}])assert(!deliveryRegistration.safeParse({...valid,...patch}).success);
 assert.deepEqual(parseDelivery('PIN 670645 · Quran with தமிழ்'),{language:'தமிழ்',pin:'670645'});
 assert.equal(parseDelivery('Town'),undefined);
});
test('all India coverage, correct state and district, no invented district for incomplete records',()=>{
 assert.equal(Object.keys(regions).length,36);
 assert.equal(regions.Kerala.length,14);
 assert.equal(new Set(postalRows.map(r=>r[0])).size,19586);
 assert(lookupPin('670645','Wayanad','Kerala'));
 assert(lookupPin('600001',districtKey('Tamil Nadu','Chennai'),'Tamil Nadu'));
 assert(lookupPin('560001','Bengaluru Urban, Karnataka','Karnataka'));
 assert(!lookupPin('600001','Wayanad','Kerala'));
 assert(!lookupPin('670645','Wayanad','Delhi'));
 assert(!lookupPin('000000','Wayanad','Kerala'));
 const incomplete=postalRows.find(x=>!x[1])!;
 assert(lookupPin(incomplete[0],'Wayanad','Kerala'));
 assert(!lookupPin(incomplete[0],'Wayanad','Tamil Nadu'));
});
test('rank stocked locations by PIN distance and skip inactive, reserved and unmapped locations',()=>{
 const a={id:'same',district:'Wayanad',locality:'Town · 670645',on_hand:3,reserved:0,active:true};
 const rows=[{...a,id:'far',district:'Ernakulam',locality:'Town'},{...a,id:'close',locality:'Town · 673121'},a,{...a,id:'reserved',reserved:3},{...a,id:'inactive',active:false},{...a,id:'unknown',locality:'No PIN'}];
 assert.deepEqual(rankStockists('670645','Wayanad',rows,new Map([['far','Test, 682001']])),['same','close','far']);
});
test('existing district scopes do not authorize another state',()=>{
 const user={state:'ACTIVE',role:'EXECUTIVE',scope:'Wayanad',approved:true,emailVerified:true,mobileVerified:true,permissions:['Q05']} as const;
 const access={...user,permissions:['Q05']};
 assert(!inScope(access,'Q05','Chennai, Tamil Nadu'));
 assert(inScope({...access,scope:'*'},'Q05','Chennai, Tamil Nadu'));
 assert(!inScope({...access,scope:'*'},'Q05','Unknown'));
});
