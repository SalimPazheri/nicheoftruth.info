const fs=require('node:fs')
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
CREATE TABLE IF NOT EXISTS uam.learning_topics(code text PRIMARY KEY,label text NOT NULL,position integer NOT NULL,enabled boolean NOT NULL DEFAULT true);
 INSERT INTO uam.learning_topics(code,label,position) VALUES ('belief','Islamic Belief',1),('prayer','Prayer',2),('fasting','Fasting',3),('zakat','Zakat',4),('hajj','Hajj',5),('others','Others',6) ON CONFLICT(code) DO NOTHING;
 CREATE TABLE IF NOT EXISTS uam.request_topics(request_id text PRIMARY KEY,topic text NOT NULL REFERENCES uam.learning_topics(code),custom_text text,
 CHECK ((topic='others')=(custom_text IS NOT NULL)),CHECK (length(trim(custom_text)) BETWEEN 1 AND 200));
 REVOKE ALL ON uam.learning_topics,uam.request_topics FROM PUBLIC;
 GRANT SELECT ON uam.learning_topics TO "${role}";
 GRANT SELECT,INSERT ON uam.request_topics TO "${role}";
 COMMIT;`)
 console.log('NQT learning topics ready')
 }finally{await db.end()}
}
setup().catch(e=>{console.error('Check development database settings and permissions.',e.code||e.name);process.exitCode=1})
