import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {quranRead,requestWindow} from '../packages/uam-neon/quran.ts';
test('status filters and sort apply before pagination and respect pending delivery scope',async()=>{
 const db=new PGlite();
 try{
  await db.exec(`CREATE TABLE sample(id int,created_at int,status text);
   INSERT INTO sample SELECT n,n,'DELIVERED' FROM generate_series(1,110) n;
   INSERT INTO sample VALUES(-1,-1,'SUBMITTED'),(0,0,'ASSIGNED'),(-2,-2,'NO_STOCK');`);
  const list=async(status:string,sort:string,offset=0,pending=false)=>(await db.query<{id:number}>(`
   SELECT id FROM sample q WHERE $1::boolean AND (NOT $2::boolean OR q.status IN ('ASSIGNED','CONTACTED','AWAITING_COLLECTION'))
   AND $3::boolean AND $4::boolean ${requestWindow}`,[true,pending,true,true,status,sort,offset])).rows.map(x=>x.id);
  assert.equal((await list('ALL','SUBMITTED'))[0],-1);
  assert.equal((await list('ALL','ASSIGNED'))[0],0);
  assert.deepEqual(await list('PENDING','OLDEST'),[-2,-1,0]);
  assert.deepEqual(await list('ASSIGNED','NEWEST'),[0]);
  assert.deepEqual(await list('ALL','ASSIGNED',0,true),[0]);
  assert.deepEqual(await list('SUBMITTED','NEWEST',0,true),[]);
  assert.equal((await list('ALL','NEWEST',100))[0],10);
  assert(!quranRead.safeParse({page:-1}).success);
  assert(!quranRead.safeParse({sort:'unknown'}).success);
 }finally{await db.close()}
});
