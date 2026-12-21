import {useLocale} from './locale.ts';
import {useState} from 'react';
import {regions} from '../../../packages/uam-neon/postal.ts';

export function Translation(){
  const {t}=useLocale();
 const [other,setOther]=useState(false);
 return <><label className="wide">{t("Quran with")}
 <select aria-label={t("Quran with")} required name="translation" defaultValue="Malayalam" onChange={e=>setOther(e.target.value==='Other')}>
 {['Malayalam','Tamil','Kannada','English','Other'].map(x=><option key={x} value={x}>{t(x)}</option>)}
 </select></label>
 {other&&<label className="wide">{t("Translation language")} *
 <input name="customLanguage" required pattern=".*\S.*" maxLength={60} placeholder={t("Enter your language")}/></label>}</>;
}
export function PostalFields(){
  const {t}=useLocale();
 const [state,setState]=useState('Kerala');
 return <><label>{t("State")} *
 <select required name="state" value={state} onChange={e=>setState(e.target.value)} autoComplete="address-level1">
 {Object.keys(regions).sort().map(x=><option key={x} value={x}>{t(x)}</option>)}</select></label>
 <label>{t("District")} *
 <select required key={state} name="district" defaultValue="" autoComplete="address-level2">
 <option disabled value="">{t("Select district")}</option>
 {regions[state]!.map(x=><option key={x} value={x}>{t(x)}</option>)}</select></label>
 <label className="wide">{t("PIN code")} *
 <input name="pin" dir="ltr" inputMode="numeric" autoComplete="postal-code" required pattern="[1-9][0-9]{5}" maxLength={6} title={t("Enter a six-digit PIN code")} placeholder={t("6-digit PIN code")}/></label></>;
}
