import {useLocale} from './locale.ts';
import {useEffect,useState,useRef} from 'react';
import {api} from './client.ts';
type Item={ref:string;stamp:string;district:string};
type Feed={items:Item[];owner:string;key?:string};
const call=(body:unknown)=>api<Feed>('uam','alerts',body);
const supported=()=> 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
export async function stopAlerts(){
 if(!supported())return;
 const reg=await navigator.serviceWorker.getRegistration();
 const s=await reg?.pushManager.getSubscription();
 if(s){
  await Promise.allSettled([call({op:'disable',endpoint:s.endpoint}),s.unsubscribe()]);
  for(const n of await reg!.getNotifications()) n.close();
 }
}
export function Alerts({open,show,toggle}:{open:()=>void;show:boolean;toggle:(value:boolean)=>void}){
  const {t:tr,locale}=useLocale();
 const [feed,set]=useState<Feed>(),[seen,mark]=useState<string[]>([]);
 const [enabled,on]=useState(false),[msg,say]=useState(''),[toast,pop]=useState(''),[busy,lock]=useState(false);
 const go=useRef(open);go.current=open;
 const soundKey='nqt-sound';
 const [sound,mute]=useState(localStorage.getItem(soundKey)==='on');
 const audio=useRef<AudioContext|null>(null);
 function beep(){
  const c=audio.current;if(!c||localStorage.getItem(soundKey)!=='on')return;
  const osc=c.createOscillator(),gain=c.createGain();osc.frequency.value=750;gain.gain.value=.06;osc.connect(gain).connect(c.destination);osc.start();osc.stop(c.currentTime+.15);
 }
 useEffect(()=>{
  let live=true,running=false,last:string|undefined,owner='',timer=0,renew=0;
  async function check(){
   if(!live||running||document.hidden)return;
   running=true;
   try{
    const f=await call({op:'list'});if(!live)return;
    if(owner && owner!==f.owner){location.reload();return}
    owner=f.owner;
    const id='nqt-seen-'+owner;
    const refs=f.items.map(i=>i.ref);
    const saved=localStorage.getItem(id);
    const read:string[]=saved?JSON.parse(saved):refs;
    if(!saved)localStorage.setItem(id,JSON.stringify(read));
    set(f);mark(read);
    if(last!==undefined && last!==(refs[0]||'')){
     window.dispatchEvent(new Event('nqt-refresh'));
     if(refs.length){pop(f.items[0].district);beep();clearTimeout(timer);timer=window.setTimeout(()=>pop(''),7000)}
    }
    last=refs[0]||'';
    if(supported()&&f.key&&Date.now()>renew){
     renew=Date.now()+3600000;
     const s=await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
     if(live&&s&&Notification.permission==='granted'&&localStorage.getItem('nqt-owner')===owner){
      await call({op:'enable',subscription:s.toJSON()});if(live)on(true);
     }
    }
   }catch(e){
    if(!live)return;
    if(e instanceof Error && ['forbidden','sign_in_required','verified_membership_required'].includes(e.message)){set(undefined);pop('');say('Access changed. Sign in again.')}
    else say('Could not sync notifications. Check your connection.');
   }finally{running=false}
  }
  function clicked(){go.current();void check()}
  function push(e:MessageEvent){if(e.data==='nqt-open')clicked();else if(e.data==='nqt-refresh')void check()}
  navigator.serviceWorker?.addEventListener('message',push);
  document.addEventListener('visibilitychange',check);
  if(location.hash==='#requests'){history.replaceState(null,'',location.pathname);clicked()}
  void check();const interval=setInterval(check,30000);
  return ()=>{live=false;clearInterval(interval);clearTimeout(timer);document.removeEventListener('visibilitychange',check);navigator.serviceWorker?.removeEventListener('message',push);void audio.current?.close();audio.current=null};
 },[]);
 async function change(){
  if(!feed?.key||!supported())return;
  lock(true);say('');
  try{
   if(enabled){localStorage.removeItem('nqt-owner');await stopAlerts();on(false);return}
   if(await Notification.requestPermission()!=='granted'){say('Allow notifications in your device settings.');return}
   const reg=await navigator.serviceWorker.ready;
   let s=await reg.pushManager.getSubscription();
   if(s&&localStorage.getItem('nqt-owner')!==feed.owner){await s.unsubscribe();s=null}
   s=s||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:feed.key});
   await call({op:'enable',subscription:s.toJSON()});localStorage.setItem('nqt-owner',feed.owner);on(true);
  }catch{say('Push could not be enabled. Check notification permissions and server setup.')}
  finally{lock(false)}
 }
 function read(refs:string[]){
  if(!feed)return;
  const all=feed.items.filter(i=>refs.includes(i.ref)||seen.includes(i.ref)).map(i=>i.ref);
  localStorage.setItem('nqt-seen-'+feed.owner,JSON.stringify(all));mark(all);
 }
 function visit(ref:string){
  read([ref]);toggle(false);pop('');sessionStorage.setItem('nqt-open-ref',ref);open();
  window.dispatchEvent(new Event('nqt-open-ref'));
 }
 const count=feed?.items.filter(i=>!seen.includes(i.ref)).length||0;
 return <><button className="subtle" aria-label={tr('Notifications, ')+count+tr(' unread')} aria-expanded={show} onClick={()=>toggle(!show)}><svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7M10 20q2 3 4 0"/></svg>{count||''}</button>
 {toast&&feed?.items[0]&&!show&&<button className="nqt-toast" role="status" onClick={()=>visit(feed.items[0].ref)}>{tr('New Quran request · ')}{toast}</button>}
 {show&&<section className="nqt-alerts" aria-label={tr("Request notifications")}>
 <div><strong>{tr("Notifications ·")} {count} {tr("unread")}</strong> <button className="subtle" onClick={()=>toggle(false)}>{tr("Close")}</button></div>
 {msg&&<p role="status">{tr(msg)}</p>}
 <p>{tr("Latest 30 requests · read status on this device")}</p>
 {supported()&&feed?.key?<button disabled={busy} onClick={()=>void change()}>{tr(enabled?'Turn off push':'Enable phone notifications')}</button>:<p>{tr(supported()?'Phone alerts need server setup.':'On iPhone, add this app to your Home Screen and open it there.')}</p>}
 <button className="subtle" onClick={()=>{localStorage.setItem(soundKey,sound?'off':'on');mute(!sound);if(!sound&&window.AudioContext){audio.current??=new AudioContext();void audio.current.resume();beep()}}}>{tr("In-app sound")} {tr(sound?'on':'off')}</button>
 <button className="subtle" disabled={!count} onClick={()=>read(feed?.items.map(i=>i.ref)||[])}>{tr("Mark all read")}</button>
 {feed?.items.length===0&&<p>{tr("No requests yet.")}</p>}
 {feed?.items.map(i=><button key={i.ref} className="subtle" onClick={()=>visit(i.ref)}>{seen.includes(i.ref)?'':'● '}{i.district} · {i.ref}<br/><small>{new Date(i.stamp).toLocaleString(locale)}</small></button>)}
 </section>}</>
}
