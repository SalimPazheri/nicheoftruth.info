import {useLocale} from './locale.ts';
import {AddressLabel} from './AddressLabel.tsx';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { api, message } from './client.ts';
import {PostalFields} from './PostalFields.tsx';
import {districtKey} from '../../../packages/uam-neon/postal.ts';
export type OperationView = 'S02'|'S03'|'S04'|'S05'|'S07'|'S12'|'Q05'|'Q06'|'Q07'|'Q08';
export const operationMenus: {id:OperationView;permission:string;title:string;icon:string}[] = [
  {id:'Q05',permission:'Q05',title:'Assign Request',icon:'↗'},
  {id:'Q06',permission:'Q06',title:'Assign Volunteer',icon:'♙'},
  {id:'Q07',permission:'Q07',title:'Confirm Quran Delivery',icon:'✓'},
  {id:'Q08',permission:'Q08',title:'Cancel / Reassign',icon:'↻'},
  {id:'S02',permission:'S02',title:'Stock Availability',icon:'▦'},
  {id:'S03',permission:'S03',title:'Create Stockist',icon:'＋'},
  {id:'S04',permission:'S04',title:'Prime Stockists',icon:'★'},
  {id:'S05',permission:'S05',title:'Receive Stock',icon:'↓'},
  {id:'S07',permission:'S07',title:'Transfer Stock',icon:'⇄'},
  {id:'S12',permission:'S12',title:'Stock Movement History',icon:'☷'},
];
type Stock={id:string;title:string;district:string;locality:string;active:boolean;is_prime:boolean;on_hand:number;reserved:number;stockist_type:string};
type Item={phone?:string|null;can_print?:boolean;postal_pin?:string;delivery_address?:string;nearest?:string[];translation_language?:string;id:string;public_reference:string;status:string;full_name:string;district:string;area:string;stockist_id:string|null;stockist_title:string|null;assigned_member_id:string|null};
type Volunteer={id:string;name:string;scope:string};
type Move={id:string;kind:string;quantity:number;created_at:string;note:string|null;title:string};
type EventStock={id:string;title:string;district:string;location:string;status:string;on_hand:number;reserved:number};
type Result={events?:EventStock[];totals?:{physical:number;reserved:number};stockists?:Stock[];items?:Item[];volunteers?:Volunteer[];movements?:Move[]};
const errors:Record<string,string>={stockist_changed:'Stockist changed. Refresh and verify the assignment.',insufficient_stock:'Not enough available physical stock. Replenish the stockist first.',reservation_mismatch:'The recorded reservation does not match the request. Ask an administrator to reconcile stock; nothing was changed.',identity_mapping_conflict:'Legacy staff identity does not match this account. Ask the Super Admin to review it.',recipient_already_received:'This recipient already has a confirmed handover.',request_not_assignable:'The request is no longer eligible. Refresh the list.',cross_district_confirmation:'Explicit cross-district approval is required.',same_stockist:'Choose a different destination stockist.',stockist_inactive:'This stockist is inactive.',operation_conflict:'Operation reference conflict. Refresh before retrying.',event_not_supported:'Street Dawa operations are not enabled yet.',stockist_not_found:'Stockist no longer exists. Refresh the list.',request_not_found:'Request no longer exists. Refresh the list.'};
const explain=(e:unknown)=>e instanceof Error&&errors[e.message]||message(e);
export function OperationsScreen({view}:{view:OperationView}){
  const {t:tr,locale}=useLocale();
 const [inventorySearch,setInventorySearch]=useState('');
 const inventoryMatch=(s:{title:string;district:string})=>`${s.title} ${s.district}`.toLowerCase().includes(inventorySearch.trim().toLowerCase());
  const [result,setResult]=useState<Result>(),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[requestId,setRequestId]=useState(''),[stockId,setStockId]=useState(''),[mode,setMode]=useState('cancel');
  const [postal,setPostal]=useState(false);
  const retry=useRef<{signature:string;id:string}|null>(null);
  async function load(){setBusy(true);setError('');try{setResult(await api<Result>('uam','quran-operations',{operation:'list',view}));}catch(e){setResult(undefined);setError(explain(e));}finally{setBusy(false);}}
  useEffect(()=>{void load();},[view]);
  const items=result?.items??[], stocks=result?.stockists??[], selected=items.find(r=>r.id===requestId), activeStocks=stocks.filter(s=>s.active);
  const rank=(id:string)=>{const k=selected?.nearest?.indexOf(id)??-1;return k<0?Infinity:k};
  const candidates=activeStocks.filter(s=>s.on_hand>s.reserved&&s.id!==selected?.stockist_id).sort((a,b)=>rank(a.id)-rank(b.id)||Number(b.district.trim().toLowerCase()===selected?.district.trim().toLowerCase())-Number(a.district.trim().toLowerCase()===selected?.district.trim().toLowerCase())||a.title.localeCompare(b.title));
  const isQ=view.startsWith('Q');
  function stockSelect(name:string,rows:Stock[],label:string,controlled=false){return <label>{tr(label)}<select name={name} required {...(controlled?{value:stockId,onChange:(e:ChangeEvent<HTMLSelectElement>)=>setStockId(e.target.value)}:{defaultValue:''})}><option value="">{tr("Select stockist")}</option>{rows.map(s=><option key={s.id} value={s.id}>{s.title} · {s.district} ({s.on_hand-s.reserved} {tr("available)")}{s.is_prime?' ★':''}</option>)}</select></label>;}
  return <section className="nqt-quran nqt-operations"><h1>{tr((operationMenus.find(m=>m.id===view)?.title)??"")}</h1>
    <button type="button" className="subtle" disabled={busy} onClick={()=>void load()}>{tr("Refresh")}</button>
    {busy&&<p role="status">{tr("Loading / processing…")}</p>}{notice&&<p role="status" className="nqt-quran-result">{tr(notice)}</p>}{error&&<p role="alert" className="error">{tr(error)}</p>}
    {result&&view==='S02'&&<><div className="nqt-stats nqt-stock-stats">{[['Physical',result.totals?.physical??0],['Reserved',result.totals?.reserved??0],['Available',(result.totals?.physical??0)-(result.totals?.reserved??0)]].map(([t,n])=><div className="nqt-stat" key={t}><strong>{n}</strong>{tr(String(t))}</div>)}</div><label>{tr("Search stockist or district")}<input value={inventorySearch} onChange={e=>setInventorySearch(e.target.value)} placeholder={tr("Search inventory")}/></label><h2>{tr("Permanent stockists")}</h2><div className="rows">{stocks.filter(inventoryMatch).map(s=><article key={s.id} className="nqt-quran-row"><strong>{s.title}{s.is_prime?' ★':''}</strong><p>{s.locality} · {s.district} · {tr(s.active?'Active':'Inactive')}</p><p>{tr("Physical:")} {s.on_hand} {tr("· Reserved:")} {s.reserved} {tr("· Available:")} {s.on_hand-s.reserved}</p></article>)}{!stocks.length&&<p>{tr("No stockists in your scope.")}</p>}</div><h2>{tr("Street Dawa — temporary stock")}</h2><div className="rows">{(result.events??[]).filter(inventoryMatch).map(e=><article key={e.id} className="nqt-quran-row"><strong>{e.title}</strong><p>{e.location} · {e.district} · {tr(e.status)}</p><p>{tr("Physical:")} {e.on_hand} {tr("· Reserved:")} {e.reserved} {tr("· Available:")} {e.on_hand-e.reserved}</p></article>)}{!result.events?.length&&<p>{tr("No events in your scope.")}</p>}</div><small>{tr("Totals cover all locations in your authorized scope, including inactive or closed locations with remaining stock. Up to 250 rows of each type are shown.")}</small></>}
    {result&&view==='S12'&&<div className="rows">{(result.movements??[]).map(m=><article key={m.id} className="nqt-quran-row"><strong>{m.title} · {tr(m.kind)} · {m.quantity>0?'+':''}{m.quantity}</strong><p>{new Date(m.created_at).toLocaleString(locale==='en'?'en-GB':locale,{timeZone:'Asia/Kolkata'})}</p><p>{m.note}</p></article>)}{!result.movements?.length&&<p>{tr("No stock movements.")}</p>}<small>{tr("Latest 100 movements.")}</small></div>}
    {result&&!['S02','S12'].includes(view)&&<form className="fields nqt-quran-form" onSubmit={async e=>{
      e.preventDefault();if(busy)return;const form=e.currentTarget,f=new FormData(form),v=(k:string)=>String(f.get(k)??'').trim();let body:Record<string,unknown>;
      if(view==='S03')body={operation:'create',title:v('title'),district:districtKey(v('state'),v('district')),state:v('state'),pin:v('pin'),locality:v('locality'),address:v('address')||undefined,contactName:v('contactName'),contactPhone:v('contactPhone').replace(/[\s()-]/g,''),stockistType:v('stockistType')};
      else if(view==='S04')body={operation:'prime',stockistId:v('stockistId'),prime:v('prime')==='true'};
      else if(view==='S05'||view==='S07')body={operation:view==='S05'?'receive':'transfer',stockistId:v('stockistId'),quantity:Number(v('quantity')),note:v('note'),...(view==='S07'?{destinationId:v('destinationId')}:{})};
      else if(view==='Q06')body={operation:'delegate',requestId,memberId:v('memberId')};
      else if(view==='Q07')body=postal?{operation:'post',requestId,stockistId:selected?.stockist_id,dispatchConfirmed:f.get('confirmed')==='on'}:{operation:'deliver',requestId,physicallyConfirmed:f.get('confirmed')==='on'};
      else if(view==='Q08'&&mode==='cancel')body={operation:'cancel',requestId};
      else body={operation:view==='Q05'?'assign':'reassign',requestId,stockistId:v('stockistId'),crossDistrict:f.get('crossDistrict')==='on'};
      const signature=JSON.stringify(body);if(retry.current&&retry.current.signature!==signature){setError('A previous submission has an uncertain outcome. Refresh and verify it before changing the form; retry the same values to avoid duplicate stock entries.');return;}if(!retry.current)retry.current={signature,id:crypto.randomUUID()};
      setBusy(true);setError('');setNotice('');try{await api('uam','quran-operations',{...body,opId:retry.current.id});retry.current=null;form.reset();setRequestId('');setStockId('');setPostal(false);setNotice(body.operation==='post'?'Posted. One copy deducted from the assigned stockist.':'Operation completed.');await load();}catch(err){setError(explain(err)+' If the outcome is uncertain, retry without changing the form.');if(err instanceof Error&&(Object.hasOwn(errors,err.message)||['forbidden','invalid_input','sign_in_required','step_up_required'].includes(err.message)))retry.current=null;}finally{setBusy(false);}
    }}>
      {view==='S03'&&<><label className="wide">{tr("Stockist name")}<input name="title" required maxLength={160}/></label><label>{tr("Type")}<select name="stockistType">{['STOCKIST','MASJID','LIBRARY','SHOP'].map(t=><option key={t} value={t}>{tr(t)}</option>)}</select></label><PostalFields/><label>{tr("Location")}<input name="locality" required maxLength={140}/></label><label>{tr("Contact person")}<input name="contactName" required maxLength={160}/></label><label>{tr("Mobile (+country code)")}<input name="contactPhone" type="tel" required placeholder="+91"/></label><label>{tr("Address (optional)")}<input name="address" maxLength={500}/></label></>}
      {view==='S04'&&<>{stockSelect('stockistId',activeStocks,'Stockist')}<label>{tr("Prime status")}<select name="prime"><option value="true">{tr("Make Prime")}</option><option value="false">{tr("Remove Prime status")}</option></select></label></>}
      {(view==='S05'||view==='S07')&&<>{stockSelect('stockistId',activeStocks,view==='S07'?'Source stockist':'Receiving stockist')}{view==='S07'&&stockSelect('destinationId',activeStocks,'Destination stockist')}<label>{tr("Quantity")}<input name="quantity" type="number" min={1} max={10000} step={1} required/></label><label className="wide">{tr("Receipt / transfer reference")}<input name="note" required maxLength={300}/></label><p className="wide">{tr("Record only actual physical stock")} {tr(view==='S05'?'received.':'transferred and received at the destination.')}</p></>}
      {isQ&&<><label className="wide">{tr("Request")}<select required value={requestId} onChange={e=>{setRequestId(e.target.value);setStockId('');setPostal(false);}}><option value="">{tr("Select request")}</option>{items.map(r=><option key={r.id} value={r.id}>{r.full_name} · {r.district} · {r.public_reference}</option>)}</select></label>{!items.length&&<p className="wide">{tr("No eligible regular-stockist requests in your scope.")}</p>}{selected&&<div className="wide nqt-quran-result"><strong>{selected.full_name}</strong><p>{selected.area} · {selected.district} · {tr(selected.status)}</p><p>{selected.stockist_title||tr('Awaiting stockist')}{selected.assigned_member_id?tr(' · Volunteer assigned'):''}</p></div>}
        {view==='Q08'&&<label className="wide">{tr("Action")}<select value={mode} onChange={e=>setMode(e.target.value)}><option value="cancel">{tr("Cancel and release reservation")}</option><option value="reassign">{tr("Reassign to another stockist")}</option></select></label>}
        {(view==='Q05'||(view==='Q08'&&mode==='reassign'))&&<>{selected&&<p className="wide">{selected.translation_language&&tr('Quran with ')+tr(selected.translation_language)+' · '}{candidates[0]&&(Number.isFinite(rank(candidates[0].id))?tr('Nearest by mapped PIN: '):tr('Suggested by district or name: '))}{candidates[0]?.title}</p>}{stockSelect('stockistId',candidates,'Choose stockist',true)}<label className="wide check"><input name="crossDistrict" type="checkbox"/> {tr("Explicitly approve cross-district assignment (application-wide access only)")}</label></>}
        {view==='Q06'&&<label className="wide">{tr("Volunteer")}<select name="memberId" required defaultValue=""><option value="">{tr("Select active volunteer")}</option>{(result.volunteers??[]).filter(v=>v.scope==='*'||v.scope.toLowerCase()===selected?.district.trim().toLowerCase()).map(v=><option key={v.id} value={v.id}>{v.name} · {tr(v.scope==='*'?'All districts':v.scope)}</option>)}</select></label>}
        {view==='Q07'&&<>
          <label className="wide">{tr("Delivery method")}
            <select value={postal?'post':'hand'} disabled={busy} onChange={e=>setPostal(e.target.value==='post')}>
              <option value="hand">{tr("Hand delivery")}</option><option value="post">{tr("By post")}</option>
            </select>
          </label>
          {postal&&selected&&<div className="wide">
            {selected.can_print&&<AddressLabel key={selected.id} recipient={selected}/>}
            <p>{tr("Confirm only after posting. This deducts one copy from")} {selected.stockist_title} {tr("and releases its reservation.")}</p>
          </div>}
          <label key={requestId+String(postal)+selected?.stockist_id} className="wide check">
            <input name="confirmed" type="checkbox" required disabled={!selected||busy}/>
            {tr(postal?'I handed this parcel to the postal service.':'I confirm that the recipient has physically received one Quran.')}
          </label>
        </>}
        {view==='Q08'&&mode==='cancel'&&<label className="wide check"><input type="checkbox" required/> {tr("Confirm cancellation of this request.")}</label>}
      </>}
      <button className="wide" disabled={busy||(isQ&&!selected)}>{tr((busy?'Processing…':view==='Q07'?(postal?'Confirm postal dispatch':'Confirm physical delivery'):view==='Q08'&&mode==='cancel'?'Cancel request':operationMenus.find(m=>m.id===view)?.title)??"")}</button>
    </form>}
  </section>;
}
