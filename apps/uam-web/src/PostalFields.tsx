import {useLocale} from './locale.ts';
import {useState} from 'react';
import {regions} from '../../../packages/uam-neon/postal.ts';

export function RequiredLabel({children}:{children:string}){
 return <span>{children} <span aria-hidden="true" style={{color:'#a32323'}}>*</span></span>;
}

export function Translation(){
  const {t}=useLocale();
 const [other,setOther]=useState(false);
 return <><label className="wide"><RequiredLabel>{t("Quran with")}</RequiredLabel>
 <select aria-label={t("Quran with")} required name="translation" defaultValue="Malayalam" onChange={e=>setOther(e.target.value==='Other')}>
 {['Malayalam','Tamil','Kannada','English','Other'].map(x=><option key={x} value={x}>{t(x)}</option>)}
 </select></label>
 {other&&<label className="wide"><RequiredLabel>{t("Translation language")}</RequiredLabel>
 <input name="customLanguage" required pattern=".*\S.*" maxLength={60} placeholder={t("Enter your language")}/></label>}</>;
}
export function PostalFields(){
  const {t}=useLocale();
 const [state,setState]=useState('Kerala');
 return <><label><RequiredLabel>{t("State")}</RequiredLabel>
 <select required name="state" value={state} onChange={e=>setState(e.target.value)} autoComplete="address-level1">
 {Object.keys(regions).sort().map(x=><option key={x} value={x}>{t(x)}</option>)}</select></label>
 <label><RequiredLabel>{t("District")}</RequiredLabel>
 <select required key={state} name="district" defaultValue="" autoComplete="address-level2">
 <option disabled value="">{t("Select district")}</option>
 {regions[state]!.map(x=><option key={x} value={x}>{t(x)}</option>)}</select></label>
 <label className="wide"><RequiredLabel>{t("PIN code")}</RequiredLabel>
 <input name="pin" dir="ltr" inputMode="numeric" autoComplete="postal-code" required pattern="[1-9][0-9]{5}" maxLength={6} title={t("Enter a six-digit PIN code")} placeholder={t("6-digit PIN code")}/></label></>;
}
