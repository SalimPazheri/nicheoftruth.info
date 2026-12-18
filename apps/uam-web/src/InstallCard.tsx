import {useEffect,useState} from 'react';
import {useLocale} from './locale.ts';

type Prompt = Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
let offer:Prompt|undefined;
const key='nqt-install-seen-v1';
const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
const phone=apple||/Android|Mobile/.test(navigator.userAgent);
const standalone=()=>matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & {standalone?:boolean}).standalone;
const eligible=phone && location.pathname==='/' && !location.search && !location.hash;
if(eligible && !standalone())window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();offer=e as Prompt;
});
const copy={
 en:['Add Niche of Truth to your Home Screen','Open the homepage with one tap next time.','Add to Home Screen','Not now','In Safari, tap Share, then Add to Home Screen. If shown, turn on Open as Web App. Tap Add.','Open the ⋮ menu in Chrome. Choose Add to Home screen or Install app, then confirm.','Close'],
 ml:['നിച്ച് ഓഫ് ട്രൂത്ത് ഹോം സ്ക്രീനിൽ ചേർക്കാം','അടുത്ത തവണ ഒറ്റ ടാപ്പിൽ തുറക്കാം.','ഹോം സ്ക്രീനിൽ ചേർക്കുക','ഇപ്പോൾ വേണ്ട','Safari തുറന്ന് Share → Add to Home Screen തിരഞ്ഞെടുക്കുക. Open as Web App കണ്ടാൽ ഓണാക്കി Add അമർത്തുക.','Chrome-ൽ ⋮ അമർത്തി Add to Home screen അല്ലെങ്കിൽ Install app തിരഞ്ഞെടുത്ത് സ്ഥിരീകരിക്കുക.','അടയ്ക്കുക'],
 hi:['होम स्क्रीन पर Niche of Truth जोड़ें','अगली बार एक टैप में खोलें।','होम स्क्रीन पर जोड़ें','अभी नहीं','Safari में Share → Add to Home Screen चुनें। Open as Web App दिखे तो चालू करें। Add दबाएँ।','Chrome में ⋮ खोलें। Add to Home screen या Install app चुनें और पुष्टि करें।','बंद करें'],
 ar:['أضف Niche of Truth إلى الشاشة الرئيسية','افتح الصفحة الرئيسية بلمسة واحدة.','إضافة إلى الشاشة الرئيسية','ليس الآن','في Safari اختر مشاركة ثم إضافة إلى الشاشة الرئيسية. فعّل فتح كتطبيق ويب إن ظهر، ثم اضغط إضافة.','في Chrome افتح ⋮ واختر إضافة إلى الشاشة الرئيسية أو تثبيت التطبيق ثم أكّد.','إغلاق']
};
export function InstallCard(){
 const {locale}=useLocale();
 const [title,desc,add,later,ios,android,close]=copy[locale];
 const [mode,set]=useState(()=>{
   if(!eligible||standalone())return 'hidden';
   try{return localStorage.getItem(key)?'small':'open'}catch{return 'open'}
 });
 useEffect(()=>{
   if(mode==='open')try{localStorage.setItem(key,'1')}catch{}
   function installed(){offer=undefined;set('hidden')}
   window.addEventListener('appinstalled',installed);
   return ()=>window.removeEventListener('appinstalled',installed);
 },[mode]);
 async function install(){
   const event=offer;
   if(!event){set('help');return}
   offer=undefined;
   try{
     await event.prompt();
     const choice=await event.userChoice;
     set(prev=>prev==='hidden'||choice.outcome==='accepted'?'hidden':'small');
   }catch{set('help')}
 }
 if(mode==='hidden'||standalone())return null;
 if(mode==='small')return <button type="button" className="subtle nqt-add-link" onClick={install}>＋ {add}</button>;
 return <aside className="nqt-add" aria-label={title}>
 <img src="/icon-192.png" alt="" width="42" height="42"/>
 <div><strong>{title}</strong><p aria-live="polite">{mode==='help'?(apple?ios:android):desc}</p></div>
 <div className="nqt-add-actions">
 {mode==='open'&&<button type="button" onClick={install}>{add}</button>}
 <button type="button" className="subtle" onClick={()=>set('small')}>{mode==='help'?close:later}</button>
 </div></aside>;
}
