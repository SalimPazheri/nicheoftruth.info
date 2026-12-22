import {useLocale} from './locale.ts';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import './address-label.css';

type Recipient={phone?:string|null;full_name:string;district:string;postal_pin?:string;delivery_address?:string;area:string};
export function AddressLabel({recipient:r}:{recipient:Recipient}){
  const {t:tr}=useLocale();
 const [open,setOpen]=useState(false);
 return <>
   <button type="button" className="nqt-print-address" onClick={()=>setOpen(true)}>{tr("Print address sticker")}</button>
   {open&&createPortal(<Preview recipient={r} close={()=>setOpen(false)}/>,document.body)}
 </>;
}
function Preview({recipient:r,close}:{recipient:Recipient;close:()=>void}){
  const {t:tr}=useLocale();
 const dialog=useRef<HTMLDialogElement>(null);
 const sheet=useRef<HTMLDivElement>(null);
 const saved=r.delivery_address?.trim()||'';
 const area=r.area?.trim()||'';
 const locality=area!==r.district&&!/^PIN\s+\d{6}/i.test(area)?area:'';
 const [address,setAddress]=useState(saved||locality);
 const [pin,setPin]=useState(r.postal_pin||'');
 const [error,setError]=useState('');
 const split=r.district.lastIndexOf(', ');
 const district=split<0?r.district:r.district.slice(0,split);
 const [state,setState]=useState(split<0?'Kerala':r.district.slice(split+2));
 const [name,setName]=useState(r.full_name);
 const [mobile,setMobile]=useState(r.phone||'');
 const number=mobile.replace(/[ ()-]/g,'');
 const valid=!!name.trim()&&!!address.trim()&&!!state.trim()&&/^[1-9]\d{5}$/.test(pin)&&/^\+?\d{7,15}$/.test(number);
 const fullAddress=[address.trim(),address.toLowerCase().includes(district.toLowerCase())?'':district].filter(Boolean).join(', ');
 const label=<><div>{tr("To")}</div><strong>{name.trim()}</strong>
   <div>{fullAddress}</div><div>{state.trim()}, {pin}</div>
   <div>{tr("Mobile:")} {mobile.trim()}</div></>;
 useEffect(()=>{
   const d=dialog.current!;
   d.showModal();
   return ()=>d.close();
 },[]);
 function print(){
   if(!valid)return;
   const el=sheet.current!;
   for(let size=14;size>=9;size--){
     el.style.fontSize=size+'pt';
     if(el.scrollHeight<=el.clientHeight&&el.scrollWidth<=el.clientWidth){
       setError('');window.print();return;
     }
   }
   setError('The address exceeds one sticker. Shorten the lines and try again.');
 }
 return <>
   <dialog className="nqt-label-dialog" aria-labelledby="label-heading" ref={dialog} onCancel={close}>
    <form onSubmit={e=>{e.preventDefault();e.stopPropagation();print()}}>
     <h2 id="label-heading">{tr("Postal address sticker")}</h2>
     <p>{tr("100 × 75 mm · Print at actual size. Edits apply only to this sticker.")}</p>
     <section className="nqt-sticker-preview" aria-label={tr("Sticker preview")}>{label}</section>
     <label>{tr("Recipient name")}<input required maxLength={160} value={name} onChange={e=>setName(e.target.value)}/></label>
     {!saved&&<p role="status">{tr(locality?'Only the locality is available. Complete the street address before printing.':'The saved street address is unavailable. Check the address before printing.')}</p>}
     <label>{tr("Full postal address")}<textarea required rows={4} maxLength={500} value={address}
       placeholder={tr("House, street, post office and locality")} onChange={e=>setAddress(e.target.value)}/></label>
     <div className="nqt-state-pin">
     <label>{tr("State")}<input required maxLength={100} value={state} onChange={e=>setState(e.target.value)}/></label>
     <label>{tr("PIN code")}<input required inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} value={pin} onChange={e=>setPin(e.target.value)}/></label>
     </div>
     <label>{tr("Mobile")}<input required type="tel" maxLength={24} value={mobile} onChange={e=>setMobile(e.target.value)}/></label>
     {error&&<p role="alert">{tr(error)}</p>}
     <div><button type="button" className="subtle" onClick={close}>{tr("Close")}</button>
      <button disabled={!valid}>{tr("Print sticker")}</button></div>
    </form>
   </dialog>
   <div className="nqt-post-sheet" ref={sheet} aria-hidden="true">
    {label}
   </div>
 </>
}
