import {useLocale} from './locale.ts';
import { useEffect, useState, useRef } from 'react';
import { api, message } from './client.ts';
import {Translation, PostalFields, RequiredLabel} from './PostalFields.tsx';
export type QuranView = 'quran-register' | 'quran-summary' | 'quran-requests' | 'quran-pending';
export const quranMenus: {id:QuranView;permission:string;title:string;icon:string}[] = [
  {id:'quran-summary',permission:'Q01',title:'Quran Dashboard',icon:'▦'},
  {id:'quran-requests',permission:'Q02',title:'View Quran Requests',icon:'☷'},
  {id:'quran-register',permission:'Q03',title:'Register Quran Request',icon:'＋'},
  {id:'quran-pending',permission:'Q09',title:'Pending Deliveries',icon:'◷'},
];
const errors: Record<string,string> = { invalid_pin:'Check that your PIN code matches the selected state and district.', invalid_topic:'Please refresh the topic list or leave the topic blank.', quran_duplicate:'A request already exists for this mobile number. No second request was created.', quran_pilot_unavailable:'Quran pilot is available only in the configured local Development environment.' };
function explain(e:unknown) { return e instanceof Error && errors[e.message] || message(e); }
import {RequestTable,type RequestItem as Item} from './RequestTable.tsx';
type Result = {counts?:{status:string;total:number}[];items?:Item[];truncated?:boolean};
function LearningTopic(){
  const {t}=useLocale();
  const [topics,setTopics]=useState<{code:string;label:string}[]>();
  const [selected,select]=useState('');
  const [retry,reload]=useState(0);
  useEffect(()=>{
    let live=true;
    api<{topics:{code:string;label:string}[]}>('uam','learning-topics').then(r=>{if(live)setTopics(r.topics)}).catch(()=>{if(live)setTopics([])});
    return ()=>{live=false};
  },[retry]);
  return <><label className="wide">{t("I would like to learn more about")}
    <select name="topic" value={selected} disabled={!topics?.length} onChange={e=>select(e.target.value)}>
      <option value="">{t(!topics?'Loading topics…':topics.length?'Select a topic (optional)':'Topics unavailable')}</option>
      {topics?.map(item=><option key={item.code} value={item.code}>{t(item.label)}</option>)}
    </select></label>
    {topics?.length===0&&<button type="button" className="subtle" onClick={()=>{setTopics(undefined);reload(r=>r+1)}}>{t("Retry topics")}</button>}
    {selected==='others'&&<label className="wide"><RequiredLabel>{t("What would you like to learn about?")}</RequiredLabel>
      <input name="topicText" required maxLength={200} pattern=".*\S.*" placeholder={t("Type your topic")}/></label>}</>;
}
function Receipt({reference,done}:{reference:string;done:()=>void}){
  const {t}=useLocale();
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current!;el.showModal();return ()=>el.close()},[]);
  return <dialog ref={ref} className="nqt-receipt" aria-labelledby="nqt-confirm" onCancel={e=>{e.preventDefault();done()}}>
    <h2 id="nqt-confirm">{t("Quran request received")}</h2>
    {reference==='accepted'?<p>{t("Thank you. We received your submission. If this number already has a request, we keep the original. This pilot does not arrange deliveries.")}</p>:<p>{t("Request saved. Your reference is")} <strong>{reference}</strong>.</p>}
    <button type="button" onClick={done}>{t("OK")}</button>
  </dialog>;
}

export function QuranScreen({view,publicIntake=false}:{view:QuranView;publicIntake?:boolean}) {
  const {t}=useLocale();
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [result,setResult]=useState<Result>(), [friend,setFriend]=useState(false), [saved,setSaved]=useState(''), [query,setQuery]=useState('');
  const [showReceipt,show]=useState(false);
  const [updated,setUpdated]=useState(false);
  useEffect(()=>{if(updated){const t=setTimeout(()=>setUpdated(false),4000);return ()=>clearTimeout(t)}},[updated]);
  const pending=view==='quran-pending';
  const defaults={recipientName:'',reference:'',status:'ALL',sort:pending?'ASSIGNED':'SUBMITTED',page:0};
  const [filters,updateFilters]=useState(defaults);
  const active=useRef(defaults),sequence=useRef(0);
  async function load(next=active.current){
    const token=++sequence.current;
    active.current=next;
    updateFilters(next);setBusy(true);setError('');setResult(undefined);
    try{
      const response=await api<Result>('uam',view,view==='quran-summary'?{}:next);
      if(sequence.current===token)setResult(response);
    }catch(e){if(sequence.current===token)setError(explain(e))}
    finally{if(sequence.current===token)setBusy(false)}
  }
  useEffect(()=>{
    if(view==='quran-register')return;
    function openRef(){
      if(view!=='quran-requests')return false;
      const ref=sessionStorage.getItem('nqt-open-ref');if(!ref)return false;
      sessionStorage.removeItem('nqt-open-ref');setQuery('');void load({...defaults,reference:ref.trim()});return true;
    }
    if(!openRef()){setQuery('');void load(defaults)}
    window.addEventListener('nqt-open-ref',openRef);
    return ()=>window.removeEventListener('nqt-open-ref',openRef);
  },[view]);
  useEffect(()=>{
    if(view==='quran-register'||busy)return;
    let live=true;
    const refresh=()=>{
      const token=++sequence.current;
      void api<Result>('uam',view,view==='quran-summary'?{}:active.current)
        .then(data=>{if(live&&token===sequence.current)setResult(data)}).catch(()=>{});
    };
    window.addEventListener('nqt-refresh',refresh);
    return ()=>{live=false;window.removeEventListener('nqt-refresh',refresh)};
  },[view,busy]);
  return <section className={publicIntake?"nqt-quran nqt-public-intake":(view==="quran-requests"||view==="quran-pending")?"nqt-quran nqt-list-page":"nqt-quran"} aria-label={t("Quran Distribution")}><h1>{publicIntake?t('Request a Free Quran'):t(quranMenus.find(m=>m.id===view)?.title??"")}</h1>{publicIntake&&<p>{t("Free Quran (with Context Translation)")}</p>}
    {view==='quran-register' ? <>
      {showReceipt&&saved&&<Receipt reference={saved} done={()=>show(false)}/>}
      {saved ? <div className="nqt-quran-result" role="status"><h2>{t("Request received")}</h2>{publicIntake?<p>{t("Test request received. No delivery will be arranged.")}</p>:<><p>{t("Reference:")} <strong>{saved}</strong></p><p>{t("Awaiting assignment. No stock has been deducted.")}</p></>}<button onClick={()=>{setSaved('');setFriend(false);}}>{t("Register another request")}</button></div> :
      <form className="fields nqt-quran-form" onSubmit={async e=>{e.preventDefault();if(busy)return;const f=new FormData(e.currentTarget);
        if(!String(f.get('address')||'').trim()){setError('Enter your delivery address.');return}
        const raw=String(f.get('phone')??'').replace(/[\s()-]/g,'');
        const mobile=raw.startsWith('+')?raw:String(f.get('country'))+raw;
        if(!/^\+[1-9]\d{7,14}$/.test(mobile)){setError('Enter a mobile number with a country code, for example +91 9876543210.');return}
        setBusy(true);setError('');try{const response=await api<{reference?:string;accepted?:boolean}>('uam',publicIntake?'public-quran-register':view,{fullName:f.get('fullName'),phone:mobile,topic:f.get('topic')||undefined,topicText:f.get('topicText')||undefined,district:f.get('district'),state:f.get('state'),pin:f.get('pin'),translation:f.get('translation')==='Other'?String(f.get('customLanguage')||'').trim():f.get('translation'),gender:f.get('gender')||undefined,address:f.get('address')||undefined,forFriend:friend,requesterName:friend?f.get('requesterName'):undefined,requesterPhone:friend?f.get('requesterPhone'):undefined,consent:f.get('consent')==='on'});setSaved(publicIntake&&response.accepted?'accepted':response.reference??'');show(true);}catch(err){setError(explain(err));}finally{setBusy(false);}}}>
        <Translation/>
        <label className="wide"><RequiredLabel>{t("Recipient name")}</RequiredLabel><input name="fullName" placeholder={t("Enter recipient name")} required minLength={2} maxLength={160} autoComplete="off" /></label>
        <label className="wide"><RequiredLabel>{t("Mobile / WhatsApp")}</RequiredLabel><span className="nqt-phone" dir="ltr"><select name="country" aria-label={t("Country code")} defaultValue="+91">{['+91','+971','+973','+966','+968','+974','+965'].map(v=><option key={v}>{v}</option>)}</select><input name="phone" required type="tel" inputMode="tel" autoComplete="tel" placeholder={t("Mobile number")} maxLength={30}/></span></label>
        <label className="wide"><RequiredLabel>{t("Address")}</RequiredLabel><textarea name="address" required rows={3} maxLength={500} autoComplete="street-address" placeholder={t("House, street, town or locality")} style={{width:'100%',font:'inherit',padding:'0.7rem',border:'1px solid #a6b9b4',borderRadius:8,resize:'vertical',boxSizing:'border-box'}}/></label>
        <PostalFields/>
        <details className="wide nqt-optional"><summary>{t("Additional details (optional)")}</summary><div className="nqt-optional-fields"><LearningTopic/>

        <label>{t("Gender (optional)")}<select name="gender" defaultValue=""><option value="">{t("Not specified")}</option>{['Male','Female','Other','Prefer not to say'].map(g=><option key={g} value={g}>{t(g)}</option>)}</select></label>
        </div></details>
        <label className="check wide"><input type="checkbox" checked={friend} onChange={e=>setFriend(e.target.checked)}/> {t("For another person")}</label>
        {friend&&<><label><RequiredLabel>{t("Requester name")}</RequiredLabel><input name="requesterName" required minLength={2} maxLength={160}/></label><label><RequiredLabel>{t("Requester phone (+country code)")}</RequiredLabel><input name="requesterPhone" dir="ltr" required type="tel"/></label></>}
        <label className="check wide"><input name="consent" type="checkbox" required/> {t("Recipient agrees to use these details for Quran delivery and any optional learning request.")}</label>
        <button className="wide" disabled={busy}>{t(busy?'Submitting…':publicIntake?'Submit Request':'Submit Quran Request')}</button>
      </form>}
    </> : <>
      {view!=='quran-summary' && <form className="nqt-quran-search" onSubmit={e=>{e.preventDefault();void load({...filters,reference:'',recipientName:query.trim(),page:0});}}><label>{t("Recipient name")}<input type="search" maxLength={160} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t("Full or partial name")}/></label><button disabled={busy}>{t("Search")}</button></form>}
      {view!=='quran-summary'&&<div className="nqt-list-controls">
        <label>{t("Status")}<select value={filters.status} onChange={e=>void load({...filters,status:e.target.value,page:0})}>
          <option value="ALL">{t(pending?'All pending':'All statuses')}</option>
          {!pending&&<><option value="PENDING">{t("Pending (all open)")}</option><option value="SUBMITTED">{t("Submitted")}</option><option value="NO_STOCK">{t("No stock")}</option></>}
          <option value="ASSIGNED">{t("Assigned")}</option><option value="CONTACTED">{t("Contacted")}</option><option value="AWAITING_COLLECTION">{t("Awaiting collection")}</option>
          {!pending&&<><option value="POSTED">{t("Posted")}</option><option value="DELIVERED">{t("Delivered")}</option><option value="COLLECTED">{t("Collected")}</option><option value="CANCELLED">{t("Cancelled")}</option></>}
        </select></label>
        <label>{t("Sort by")}<select value={filters.sort} onChange={e=>void load({...filters,sort:e.target.value,page:0})}>
          {!pending&&<option value="SUBMITTED">{t("Submitted first")}</option>}
          <option value="ASSIGNED">{t("Assigned first")}</option><option value="NEWEST">{t("Newest first")}</option><option value="OLDEST">{t("Oldest first")}</option>
        </select></label>
      </div>}
      {view==='quran-summary'&&<button className="subtle" disabled={busy} onClick={()=>void load()}>{t("Refresh")}</button>}
      {busy&&<p role="status">{t("Loading…")}</p>}
      {result?.counts&&<div className="nqt-stats">{result.counts.map(c=><div className="nqt-stat" key={c.status}><strong>{c.total}</strong>{t(c.status.replaceAll('_',' '))}</div>)}{!result.counts.length&&<p>{t("No requests in your scope.")}</p>}</div>}
      {updated&&<p role="status">{t("Request saved.")}</p>}
      {result?.items&&<RequestTable onSaved={()=>{setUpdated(true);void load()}} items={result.items} truncated={result.truncated} offset={filters.page*100}/>
      }
      {result?.items&&(filters.page>0||result.truncated)&&<div className="nqt-page-actions">
        <button disabled={!filters.page} onClick={()=>void load({...filters,page:filters.page-1})}>{t("Previous")}</button>
        <span>{t("Page")} {filters.page+1}</span>
        <button disabled={!result.truncated} onClick={()=>void load({...filters,page:filters.page+1})}>{t("Next")}</button>
      </div>}
    </>}{error&&<p className="error" role="alert">{t(error)}</p>}</section>;
}
