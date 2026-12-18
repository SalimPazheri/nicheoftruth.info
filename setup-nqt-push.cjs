const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const file=path.join(os.homedir(),'.nqt-pilot-push.json')
async function setup(){
 const env=require('node:util').parseEnv(fs.readFileSync('.env.access.local','utf8'))
 for(const value of [env.DATABASE_URL,env.DATABASE_MIGRATION_URL]){
  const url=new URL(value)
  if(!/^ep-mute-band-beklilbq(-pooler)?\.c-9\.us-east-2\.aws\.neon\.tech$/.test(url.hostname)||url.pathname!='/neondb'||!url.username)throw Error('Unexpected database')
 }
 const role=decodeURIComponent(new URL(env.DATABASE_URL).username).replaceAll('"','""')
 const db=new (require('pg').Client)({connectionString:env.DATABASE_MIGRATION_URL,connectionTimeoutMillis:10000})
 await db.connect()
 try{
 await db.query(`BEGIN;
 CREATE TABLE IF NOT EXISTS uam.nqt_push(endpoint text PRIMARY KEY,app text NOT NULL,member text NOT NULL,sid text NOT NULL,version integer NOT NULL,keys jsonb NOT NULL,expires timestamptz NOT NULL);
 REVOKE ALL ON uam.nqt_push FROM PUBLIC;
 GRANT SELECT,INSERT,UPDATE,DELETE ON uam.nqt_push TO "${role}";
 COMMIT;`)
 } finally {await db.end()}
 if(!fs.existsSync(file))fs.writeFileSync(file,JSON.stringify(require('web-push').generateVAPIDKeys()),{mode:0o600,flag:'wx'})
 console.log('Pilot table ready. Keep keys private in '+file)
}
const arg=process.argv[2]
if(arg==='--public'||arg==='--private'){
 const key=JSON.parse(fs.readFileSync(file,'utf8'))[arg.slice(2)+'Key']
 if(!key)throw Error('No key')
 process.stdout.write(key)
}else if(!arg)setup().catch(e=>{console.error('Setup failed. Check development DB settings and permissions.',e.code||e.name);process.exitCode=1})
else throw Error('Unknown option')
