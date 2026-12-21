import {RequestEditor} from './RequestEditor.tsx';
import {AddressLabel} from './AddressLabel.tsx';
import {Fragment,useState} from 'react';
import './request-table.css';

export type RequestItem = {
  can_edit?:boolean; id:string; public_reference:string; status:string; method:string; full_name:string;
  district:string; area:string; delivery_address?:string;postal_pin?:string;can_print?:boolean; translation_language?:string;
  phone:string|null; learning?:string|null;
};
const label=(value:string)=>value.toLowerCase().replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());
const phoneLink=(phone:string|null)=>phone
  ? <a href={'tel:'+phone.replace(/[^+0-9]/g,'')}>{phone}</a> : '—';

export function RequestTable({items,truncated,offset,onSaved}:{onSaved:()=>void;offset:number;items:RequestItem[];truncated?:boolean}){
  const [editing,edit]=useState<RequestItem>();
  const [open,setOpen]=useState<string|null>(null);
  if(!items.length)return <p>No matching requests in your scope.</p>;
  const contacts=items.some(r=>r.phone);
  return <div className="nqt-register-list">
    <div className="nqt-list-meta" aria-live="polite">
      {offset||truncated?`Requests ${offset+1}–${offset+items.length}`:`${items.length} ${items.length===1?'request':'requests'}`}
    </div>
    {editing&&<RequestEditor item={editing} close={()=>edit(undefined)} saved={()=>{edit(undefined);onSaved()}}/>}
    <table aria-label="Quran requests">
      <thead><tr>
        <th scope="col" className="nqt-serial" aria-label="Serial number">No.</th>
        <th scope="col">Recipient <span>/ Reference</span></th>
        <th scope="col" className="nqt-extra">District</th>
        {contacts&&<th scope="col" className="nqt-extra">Mobile</th>}
        <th scope="col" className="nqt-extra">Translation <span>/ Method</span></th>
        <th scope="col">Status</th><th scope="col" aria-label="Details"></th>
      </tr></thead>
      <tbody>{items.map((r,index)=>{
        const expanded=open===r.id;
        const location=r.delivery_address?[r.delivery_address,r.postal_pin].filter(Boolean).join(', '):r.area;
        return <Fragment key={r.id}>
          <tr className={expanded?'nqt-selected':''}>
            <td className="nqt-serial">{offset+index+1}</td>
            <th scope="row">{r.full_name}<small>{r.public_reference}</small>
              <small className="nqt-mobile-only">{r.district}</small></th>
            <td className="nqt-extra">{r.district}{location&&<small className="nqt-locality">{location}</small>}</td>
            {contacts&&<td className="nqt-extra">{phoneLink(r.phone)}</td>}
            <td className="nqt-extra">{r.translation_language||'—'}<small>{label(r.method)}</small></td>
            <td><span className="nqt-state" data-status={r.status}>{label(r.status)}</span>
              {r.can_edit&&<button type="button" className="nqt-edit-btn" aria-label={'Edit request for '+r.full_name} onClick={()=>edit(r)}>Edit</button>}</td>
            <td><button type="button" className="nqt-disclose" aria-expanded={expanded}
              aria-label={(expanded?'Hide':'Show')+' details for '+r.full_name}
              onClick={()=>setOpen(expanded?null:r.id)}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/></svg></button></td>
          </tr>
          {expanded&&[false,true].map(compact=><tr key={String(compact)} className={compact?'nqt-detail nqt-compact-detail':'nqt-detail nqt-wide-detail'}><td colSpan={compact?4:contacts?7:6}><dl>
            <div><dt>{r.delivery_address?'Address':'Location'}</dt><dd>{[location,r.district].filter(Boolean).join(', ')}</dd></div>
            {r.phone&&<div><dt>Mobile</dt><dd>{phoneLink(r.phone)}</dd></div>}
            <div><dt>Translation</dt><dd>{r.translation_language||'Not recorded'}</dd></div>
            <div><dt>Method</dt><dd>{label(r.method)}</dd></div>
            {r.learning&&<div><dt>Learning interest</dt><dd>{r.learning}</dd></div>}
          </dl>
          {r.can_print&&['STOCKIST','BY_POST'].includes(r.method)&&r.status!=='CANCELLED'&&<AddressLabel recipient={r}/>}
          </td></tr>)}
        </Fragment>;
      })}</tbody>
    </table>
  </div>;
}
