import {regions} from './regions.ts';
export {regions};
export function districtKey(state:string,district:string){
 return state==='Kerala'?district:district+', '+state;
}
export const postalDistricts=new Set(Object.entries(regions).flatMap(([state,list])=>list.map(d=>districtKey(state,d))));
type Place={postal_pin?:string|null;lat?:number|null;lon?:number|null};
export function distance(a:Place,b:Place){
 if(a.postal_pin&&a.postal_pin===b.postal_pin)return 0;
 if(a.lat==null||a.lon==null||b.lat==null||b.lon==null)return Infinity;
 const rad=Math.PI/180;
 const h=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;
 return 12742*Math.asin(Math.min(1,Math.sqrt(h)));
}
