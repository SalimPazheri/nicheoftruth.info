import {useState} from 'react';
import {regions} from '../../../packages/uam-neon/postal.ts';

export function Translation(){
 const [other,setOther]=useState(false);
 return <><label className="wide">Quran with
 <select aria-label="Quran with" required name="translation" defaultValue="Malayalam" onChange={e=>setOther(e.target.value==='Other')}>
 {['Malayalam','Tamil','Kannada','English','Other'].map(x=><option key={x}>{x}</option>)}
 </select></label>
 {other&&<label className="wide">Translation language *
 <input name="customLanguage" required pattern=".*\S.*" maxLength={60} placeholder="Enter your language"/></label>}</>;
}
export function PostalFields(){
 const [state,setState]=useState('Kerala');
 return <><label>State *
 <select required name="state" value={state} onChange={e=>setState(e.target.value)} autoComplete="address-level1">
 {Object.keys(regions).sort().map(x=><option key={x}>{x}</option>)}</select></label>
 <label>District *
 <select required key={state} name="district" defaultValue="" autoComplete="address-level2">
 <option disabled value="">Select district</option>
 {regions[state]!.map(x=><option key={x}>{x}</option>)}</select></label>
 <label className="wide">PIN code *
 <input name="pin" inputMode="numeric" autoComplete="postal-code" required pattern="[1-9][0-9]{5}" maxLength={6} title="Enter a six-digit PIN code" placeholder="6-digit PIN code"/></label></>;
}
