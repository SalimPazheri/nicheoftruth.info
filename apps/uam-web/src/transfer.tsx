import {useLocale} from './locale.ts';
import { useEffect,useRef,useState } from 'react';
import { api,message } from './client.ts';
type Stock={id:string;title:string;district:string;on_hand:number;reserved:number;active?:boolean};
type EventStock=Stock&{status:string;transfer_eligible:boolean};
type Locations={stockists:Stock[];events:EventStock[];regularIds:string[];eventSourceIds:string[]};
const available=(s:Stock)=>s.on_hand-s.reserved;
export function TransferScreen({regular,event}:{regular:boolean;event:boolean}){
  const {t:tr}=useLocale();
 const [data,setData]=useState<Locations>(),[source,setSource]=useState(''),[destination,setDestination]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState<{quantity:number;from:string;to:string}>();
 const retry=useRef<{signature:string;id:string}|null>(null);
 async function load(){setBusy(true);setError('');try{
  const [r,d]=await Promise.all([regular?api<{stockists:Stock[]}>('uam','quran-operations',{operation:'list',view:'S07'}):Promise.resolve({stockists:[] as Stock[]}),event?api<{stockists:Stock[];events:EventStock[]}>('uam','street-dawa',{operation:'list',view:'D06'}):Promise.resolve({stockists:[] as Stock[],events:[] as EventStock[]})]);
  const rs=r.stockists.filter(s=>s.active!==false),ds=d.stockists.filter(s=>s.active!==false);
  setData({stockists:[...new Map([...rs,...ds].map(s=>[s.id,s])).values()],events:d.events.filter(e=>e.transfer_eligible),regularIds:rs.map(s=>s.id),eventSourceIds:ds.map(s=>s.id)});
 }catch(e){setData(undefined);setError(message(e));}finally{setBusy(false);}}
 useEffect(()=>{void load();},[regular,event]);
 const src=data?.stockists.find(s=>s.id===source);
 const isEvent=destination.startsWith('event:');
 const destId=destination.split(':')[1]??'';
 const dest=(isEvent?data?.events:data?.stockists)?.find(s=>s.id===destId);
 const cross=!!src&&!!dest&&src.district.trim().toLowerCase()!==dest.district.trim().toLowerCase();
 const regularTargets=regular&&data?.regularIds.includes(source)?data.stockists.filter(s=>s.id!==source&&data.regularIds.includes(s.id)):[];
 const eventTargets=event&&data?.eventSourceIds.includes(source)?data.events:[];
 return <section className="nqt-quran"><h1>{tr("Transfer Stock")}</h1><button className="subtle" disabled={busy} onClick={()=>void load()}>{tr("Refresh")}</button>{notice&&<p role="status" className="nqt-quran-result">{notice.quantity} {tr('copies transferred from')} {notice.from} {tr('to')} {notice.to}.</p>}{error&&<p role="alert" className="error">{tr(error)}</p>}{busy&&<p role="status">{tr("Loading / processing…")}</p>}
 {data&&<form className="fields nqt-quran-form" onSubmit={async e=>{e.preventDefault();if(busy||!src||!dest)return;const form=e.currentTarget,f=new FormData(form),quantity=Number(f.get('quantity')),crossDistrict=f.get('crossDistrict')==='on';
 if(!Number.isInteger(quantity)||quantity<1||quantity>available(src)||quantity>10000||f.get('confirmed')!=='on'||(cross&&!crossDistrict)){setError('Check quantity, receipt and cross-district confirmation.');return;}
 const body=isEvent?{operation:'transfer',eventId:dest.id,stockistId:src.id,quantity,confirmed:true,crossDistrict}:{operation:'transfer',stockistId:src.id,destinationId:dest.id,quantity,note:String(f.get('note')??'').trim(),crossDistrict};
 const route=isEvent?'street-dawa':'quran-operations';const signature=JSON.stringify({route,body});if(retry.current&&retry.current.signature!==signature){setError('Previous transfer outcome is uncertain. Verify inventory and retry the same values.');return;}if(!retry.current)retry.current={signature,id:crypto.randomUUID()};
 setBusy(true);setError('');setNotice(undefined);try{await api('uam',route,{...body,opId:retry.current.id});retry.current=null;setNotice({quantity,from:src.title,to:dest.title});form.reset();setSource('');setDestination('');await load();}catch(err){const code=err instanceof Error?err.message:'';const known:Record<string,string>={forbidden:'Your role or district scope does not permit this transfer.',invalid_input:'Check the form details.',CROSS_DISTRICT_EVENT_TRANSFER:'Cross-district transfer requires application-wide authority.',cross_district_confirmation:'Cross-district transfer requires explicit approval.',insufficient_stock:'Insufficient stock.',INSUFFICIENT_STOCK:'Insufficient stock.',EVENT_NOT_ELIGIBLE:'Event is not eligible.',STOCKIST_NOT_ACTIVE:'Stockist is inactive.',stockist_not_found:'Stockist not found.',stockist_inactive:'Stockist is inactive.',same_stockist:'Choose a different destination.',operation_conflict:'Operation reference conflict.',identity_mapping_conflict:'Identity mapping requires administrator review.',EVENT_CAPACITY_EXCEEDED:'Event stock capacity exceeded.',sign_in_required:'Sign in again.'};if(Object.hasOwn(known,code))retry.current=null;setError(known[code]??(message(err)+' Verify the outcome before retrying.'));}finally{setBusy(false);}
 }}><label className="wide">{tr("Source stockist")}<select required value={source} onChange={e=>{setSource(e.target.value);setDestination('');}}><option value="">{tr("Select source")}</option>{data.stockists.filter(s=>available(s)>0).map(s=><option key={s.id} value={s.id}>{s.title} · {s.district} · {available(s)} {tr("available")}</option>)}</select></label>
 <label className="wide">{tr("Destination location")}<select required value={destination} onChange={e=>setDestination(e.target.value)}><option value="">{tr("Select destination")}</option>{regularTargets.length>0&&<optgroup label={tr("Permanent stockists")}>{regularTargets.map(s=><option key={s.id} value={'stock:'+s.id}>{s.title} · {s.district}</option>)}</optgroup>}{eventTargets.length>0&&<optgroup label={tr("Street Dawa events")}>{eventTargets.map(s=><option key={s.id} value={'event:'+s.id}>{s.title} · {s.district} · {tr(s.status)}</option>)}</optgroup>}</select></label>
 {source&&!regularTargets.length&&!eventTargets.length&&<p className="wide">{tr("No eligible destinations in your scope.")}</p>}{dest&&<p className="wide">{tr("Destination physical:")} {dest.on_hand} {tr("· Reserved:")} {dest.reserved} {tr("· Available:")} {available(dest)}</p>}
 <label>{tr("Quantity")}<input name="quantity" type="number" min={1} max={Math.min(10000,src?available(src):10000)} step={1} required/></label>{!isEvent&&<label className="wide">{tr("Receipt / transfer reference")}<input name="note" required maxLength={300}/></label>}
 {cross&&<label className="check wide"><input key={destination} type="checkbox" name="crossDistrict" required/> {tr("Approve cross-district transfer (application-wide authority only).")}</label>}
 <label className="check wide"><input type="checkbox" name="confirmed" required/> {tr("Stock has physically reached the destination.")}</label><button className="wide" disabled={busy||!src||!dest}>{tr((busy?'Processing…':'Transfer Stock'))}</button></form>}
 </section>;
}
