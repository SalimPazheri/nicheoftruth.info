// Run from the project root with the path to india-pincode 2.5.9 data/pincodes.json.gz.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync,gzipSync} from 'node:zlib';
const data=JSON.parse(gunzipSync(readFileSync(process.argv[2])));
const title=s=>s.trim().toLowerCase().replace(/\s+/g,' ').replace(/\b[a-z]/g,x=>x.toUpperCase()).replace(/ And /g,' and ');
const groups=new Map(),known=new Set();
for(const x of data){
 if(!/^[1-9]\d{5}$/.test(x.p))continue;
 const state=x.s==='NA'?'':title(x.s.replace(/^THE /,''));
 const district=x.i==='NA'?'':title(x.i);
 if(state&&district)known.add(x.p);
 const key=JSON.stringify([x.p,state,district]);
 const row=groups.get(key)??{pin:x.p,state,district,lat:0,lon:0,n:0};
 if(+x.a>=6&&+x.a<=38&&+x.n>=68&&+x.n<=98){row.lat+=+x.a;row.lon+=+x.n;row.n++}
 groups.set(key,row);
}
const rows=[],states=new Map();
for(const r of groups.values()){
 if(!r.state||!r.district){
  if(known.has(r.pin))continue;
 }else{
  if(!states.has(r.state))states.set(r.state,new Set());
  states.get(r.state).add(r.district);
 }
 rows.push([r.pin,r.state,r.district,r.n?+(r.lat/r.n).toFixed(5):null,r.n?+(r.lon/r.n).toFixed(5):null]);
}
const regions=Object.fromEntries([...states].sort().map(([s,d])=>[s,[...d].sort()]));
const count=new Set(rows.map(x=>x[0])).size;
if(states.size!==36||regions.Kerala.length!==14||count<19000)throw Error('Unexpected PIN coverage');
const packed=gzipSync(JSON.stringify(rows),{level:9}).toString('base64');
writeFileSync('packages/uam-neon/pin-data.ts','// India Post records via india-pincode 2.5.9. See POSTAL.md.\nexport const packed = '+JSON.stringify(packed)+';\n');
writeFileSync('packages/uam-neon/regions.ts','export const regions:Record<string,string[]> = '+JSON.stringify(regions,null,2)+';\n');
console.log({count,unmapped:rows.filter(x=>!x[1]).length,noCoordinates:rows.filter(x=>!x[3]).length});
