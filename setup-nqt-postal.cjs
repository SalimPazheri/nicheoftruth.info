// Optional mirror for reporting in Neon Development. Runtime uses the bundled directory.
const fs=require('node:fs')
async function setup(){
 const {postalRows}=await import('./packages/uam-neon/postal-directory.ts')
 const env=require('node:util').parseEnv(fs.readFileSync('.env.access.local','utf8'))
 for(const value of [env.DATABASE_URL,env.DATABASE_MIGRATION_URL]){
  const url=new URL(value)
  if(!/^ep-mute-band-beklilbq(-pooler)?\.c-9\.us-east-2\.aws\.neon\.tech$/.test(url.hostname)||url.pathname!='/neondb'||!url.username)throw Error('Unexpected database')
 }
 const role=decodeURIComponent(new URL(env.DATABASE_URL).username).replaceAll('"','""')
 const db=new (require('pg').Client)({connectionString:env.DATABASE_MIGRATION_URL})
 await db.connect()
 try{
 await db.query(`BEGIN;
 CREATE TABLE IF NOT EXISTS uam.postal_directory(pin text,state text,district text,lat double precision,lon double precision,PRIMARY KEY(pin,state,district));
 GRANT SELECT ON uam.postal_directory TO "${role}";`)
 const rows=postalRows.map(([pin,state,district,lat,lon])=>({pin,state,district,lat,lon}))
 for(let i=0;i<rows.length;i+=2000)await db.query(`INSERT INTO uam.postal_directory SELECT * FROM jsonb_to_recordset($1::jsonb) AS x(pin text,state text,district text,lat double precision,lon double precision) ON CONFLICT(pin,state,district) DO UPDATE SET lat=excluded.lat,lon=excluded.lon`,[JSON.stringify(rows.slice(i,i+2000))])
 await db.query('COMMIT')
 console.log('Postal rows imported:',rows.length)
 }catch(e){await db.query('ROLLBACK');throw e}finally{await db.end()}
}
if(require.main===module)setup().catch(e=>{console.error(e.code||'Check development configuration');process.exitCode=1})
