import {gunzipSync} from 'node:zlib';
import {packed} from './pin-data.ts';
import {districtKey,distance,postalDistricts,regions} from './postal.ts';

type RecordRow=[string,string,string,number|null,number|null];
export const postalRows:RecordRow[]=JSON.parse(gunzipSync(Buffer.from(packed,'base64')).toString());
const directory=new Map<string,RecordRow[]>();
for(const row of postalRows){
 const entries=directory.get(row[0])??[];
 entries.push(row);
 directory.set(row[0],entries);
}

export function lookupPin(pin:string,key:string,state?:string){
 if(!postalDistricts.has(key))return;
 const row=directory.get(pin)?.find(([,s,d])=>s?districtKey(s,d)===key&&(!state||state===s):
   !state||regions[state]?.some(d=>districtKey(state,d)===key));
 if(row)return {postal_pin:pin,lat:row[3],lon:row[4]};
}

// A readable area label preserves compatibility with the existing restricted INSERT grant.
export function parseDelivery(area:string){
 const match=/^PIN ([1-9]\d{5}) · Quran with (.+)$/u.exec(area);
 return match?{pin:match[1],language:match[2]}:undefined;
}

type Stock={id:string;district:string;locality:string;active:boolean;on_hand:number;reserved:number};
export function rankStockists(pin:string,key:string,stocks:Stock[],addresses:Map<string,string>){
 const origin=lookupPin(pin,key);
 if(!origin)return [];
 const ranks:{id:string;km:number}[]=[];
 for(const s of stocks){
  if(!s.active||s.on_hand<=s.reserved)continue;
  const code=/\b([1-9]\d{5})\s*$/.exec(s.locality)?.[1]??/\b([1-9]\d{5})\b/.exec(addresses.get(s.id)??'')?.[1];
  const place=code&&lookupPin(code,s.district);
  if(!place)continue;
  const km=distance(origin,place);
  if(Number.isFinite(km))ranks.push({id:s.id,km});
 }
 return ranks.sort((a,b)=>a.km-b.km).map(x=>x.id);
}
