import {RequiredLabel} from './PostalFields.tsx';
import {useLocale} from './locale.ts';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {api,message} from './client.ts';
import {regions} from '../../../packages/uam-neon/postal.ts';
import type {RequestItem} from './RequestTable.tsx';
import './request-editor.css';

type Fields={fullName:string;phone:string;address:string;state:string;district:string;pin:string;
 translation:string;forFriend:boolean;requesterName:string;requesterPhone:string;topic:string;topicText:string};
type Details={revision:string;values:Fields;topics:{code:string;label:string}[];legacy:boolean};
const languages=['Malayalam','Tamil','Kannada','English'];
const messages:Record<string,string>={
 edit_locked:'This request has been completed or cancelled and cannot be edited.',
 edit_stale:'The request changed while you were editing. Close and reopen it to review the latest details.',
 edit_setup_required:'Editing needs the NQT database update. Contact your administrator.',
 shared_recipient:'This recipient is linked to multiple requests. A separate record is needed before editing.',
 invalid_pin:'Check the PIN code against the selected state and district.',
 invalid_topic:'Select an available learning topic.',
 quran_duplicate:'Another request already uses this mobile number.',
 invalid_input:'Check the required fields and include the country code in each phone number.',
 forbidden:'You do not have editing permission for this district.'
};
const explain=(e:unknown)=>e instanceof Error&&messages[e.message]||message(e);
export function RequestEditor({item,close,saved}:{item:RequestItem;close:()=>void;saved:()=>void}){
  const {t:tr}=useLocale();
 const dialog=useRef<HTMLDialogElement>(null);
 const [data,setData]=useState<Details>(),[fault,setFault]=useState(''),[saving,setSaving]=useState(false);
 const [other,setOther]=useState(false);
 useEffect(()=>{
   const el=dialog.current!;
   let live=true;
   el.showModal();
   api<Details>('uam','quran-edit',{action:'read',id:item.id}).then(result=>{
     if(live){setData(result);setOther(!languages.includes(result.values.translation))}
   }).catch(err=>{if(live)setFault(explain(err))});
   return ()=>{live=false;el.close()};
 },[item.id]);
 const v=data?.values;
 function patch(values:Partial<Fields>){
   setFault('');
   setData(old=>old?{...old,values:{...old.values,...values}}:old);
 }
 async function save(){
   if(!data||!v||saving)return;
   if(!v.address.trim()){setFault('Enter your delivery address.');return}
   if(!/^\+[1-9]\d{7,14}$/.test(v.phone.replace(/[\s()-]/g,''))){
     setFault('Enter a mobile number with a country code, for example +91 9876543210.');return
   }
   setSaving(true);setFault('');
   const values={...v,topic:v.topic||undefined,topicText:v.topic==='others'?v.topicText:undefined,
    requesterName:v.forFriend?v.requesterName:undefined,requesterPhone:v.forFriend?v.requesterPhone:undefined};
   try{
     await api('uam','quran-edit',{action:'save',id:item.id,revision:data.revision,values});
     saved();
   }catch(err){setFault(explain(err));setSaving(false)}
 }
 return createPortal(<dialog ref={dialog} className="nqt-editor" aria-labelledby="edit-heading"
    onCancel={e=>{e.preventDefault();if(!saving)close()}}>
  <form autoComplete="off" onSubmit={e=>{e.preventDefault();void save()}}>
   <div className="nqt-edit-head"><h2 id="edit-heading">{tr("Edit Quran request")}</h2><small>{item.public_reference}</small></div>
   {!data&&!fault&&<p role="status">{tr("Loading request…")}</p>}
   {v&&data&&<fieldset disabled={saving}>
    {data.legacy&&<p className="all">{tr("Older request. Verify the full address, PIN and translation before saving.")}</p>}
    <label><RequiredLabel>{tr("Recipient name")}</RequiredLabel><input required minLength={2} maxLength={160} value={v.fullName} onChange={e=>patch({fullName:e.target.value})}/></label>
    <label><RequiredLabel>{tr("Mobile with country code")}</RequiredLabel><input type="tel" dir="ltr" maxLength={30} required value={v.phone} onChange={e=>patch({phone:e.target.value})}/></label>
    <label className="all"><RequiredLabel>{tr("Full address")}</RequiredLabel><textarea rows={3} required maxLength={500} value={v.address} onChange={e=>patch({address:e.target.value})}/></label>
    <label><RequiredLabel>{tr("State")}</RequiredLabel><select required aria-label={tr("State")} value={v.state} onChange={e=>patch({state:e.target.value,district:'',pin:''})}>
      {Object.keys(regions).map(x=><option key={x} value={x}>{tr(x)}</option>)}</select></label>
    <label><RequiredLabel>{tr("District")}</RequiredLabel><select aria-label={tr("District")} required value={v.district} onChange={e=>patch({district:e.target.value})}>
      <option value="">{tr("Select district")}</option>{regions[v.state]?.map(x=><option key={x} value={x}>{tr(x)}</option>)}</select></label>
    <label><RequiredLabel>{tr("PIN code")}</RequiredLabel><input required dir="ltr" title={tr("Enter a six-digit PIN code")} inputMode="numeric" maxLength={6} pattern="[1-9][0-9]{5}" value={v.pin} onChange={e=>patch({pin:e.target.value})}/></label>
    <label><RequiredLabel>{tr("Translation")}</RequiredLabel><select required value={other?'Other':v.translation} onChange={e=>{const custom=e.target.value==='Other';setOther(custom);patch({translation:custom?'':e.target.value})}}>
      {[...languages,'Other'].map(x=><option key={x} value={x}>{tr(x)}</option>)}</select></label>
    {other&&<label className="all"><RequiredLabel>{tr("Translation language")}</RequiredLabel><input required pattern=".*\S.*" maxLength={60} value={v.translation} onChange={e=>patch({translation:e.target.value})}/></label>}
    <label className="all">{tr("Learning interest")}<select value={v.topic} onChange={e=>patch({topic:e.target.value})}>
      <option value="">{tr("None")}</option>{data.topics.map(t=><option key={t.code} value={t.code}>{tr(t.label)}</option>)}</select></label>
    {v.topic==='others'&&<label className="all"><RequiredLabel>{tr("Other interest")}</RequiredLabel><input required pattern=".*\S.*" maxLength={200} value={v.topicText} onChange={e=>patch({topicText:e.target.value})}/></label>}
    <label className="all check"><input type="checkbox" checked={v.forFriend} onChange={e=>patch({forFriend:e.target.checked})}/> {tr("Requested by another person")}</label>
    {v.forFriend&&<><label><RequiredLabel>{tr("Requester name")}</RequiredLabel><input required minLength={2} maxLength={160} value={v.requesterName} onChange={e=>patch({requesterName:e.target.value})}/></label>
     <label><RequiredLabel>{tr("Requester mobile")}</RequiredLabel><input required type="tel" value={v.requesterPhone} onChange={e=>patch({requesterPhone:e.target.value})}/></label></>}
    {['ASSIGNED','CONTACTED','AWAITING_COLLECTION'].includes(item.status)&&<small className="all">{tr("The current assignment and reservation will stay in place.")}</small>}
   </fieldset>}
   <div className="nqt-edit-foot">
    {fault&&<p role="alert">{tr(fault)}</p>}
    <button type="button" disabled={saving} className="subtle" onClick={close}>{tr("Cancel")}</button>
    {data&&<button disabled={saving}>{tr(saving?'Saving…':'Save changes')}</button>}
   </div>
  </form>
 </dialog>,document.body);
}
