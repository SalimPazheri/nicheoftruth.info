import { type ReactNode, useEffect, useState } from 'react';
import type { Role } from '../../../packages/uam-contracts/index.ts';
import { permissionGroups } from '../../../integrations/niche-of-truth/permission-catalog.ts';
import { QuranScreen, quranMenus, type QuranView } from './quran.tsx';
import { OperationsScreen, operationMenus, type OperationView } from './quran-operations.tsx';
import { EventDistributionScreen, DistributionChoice, eventMenus } from './event-distribution.tsx';
import { StreetScreen, streetMenus, type StreetView } from './street-dawa.tsx';
import { TransferScreen } from './transfer.tsx';
import { Alerts } from './alerts.tsx';
import { Admin } from './admin.tsx';
import { api, message } from './client.ts';
import { useLocale } from './locale.ts';

export type DashboardView = 'home' | 'users' | 'pending' | 'roles' | 'audit' | 'site' | QuranView | OperationView | StreetView | 'D05' | 'D07' | 'D08' | 'D09' | 'group-quran' | 'group-stock' | 'group-street' | 'group-admin';
type Props = { brand: ReactNode; accountActions: ReactNode; role?: Role; permissions: string[]; privileged: boolean; canViewSite: boolean; view: DashboardView; setView: (view: DashboardView) => void; busy: boolean; refresh: () => void };
export function Dashboard({ brand, accountActions, role, permissions, privileged, canViewSite, view, setView, busy, refresh }: Props) {
  const { t } = useLocale();
  const superAdmin = role === 'SUPER_ADMIN';
  const can = (p: string) => superAdmin || permissions.includes(p);
  const canList = privileged && can('users.list');
  const users = privileged && ['users.list','users.invite'].some(can);
  const [counts, setCounts] = useState<{ total: number; pending: number }>();
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setCounts(undefined); setError('');
    if (view === 'home' && canList) {
      void api<{ members: { state: string }[] }>('uam','admin').then(result => {
        if (live) setCounts({ total: result.members.length, pending: result.members.filter(m => m.state === 'PENDING').length });
      }).catch(fault => { if (live) setError(message(fault)); });
    }
    return () => { live = false; };
  }, [view, canList]);
  const modules: { id: DashboardView; title: string; icon: string; allowed: boolean }[] = [
    {id:'users',title:'User Management',icon:'♙',allowed:users},
    {id:'roles',title:'Role permissions',icon:'✓',allowed:superAdmin},
    {id:'site',title:'Feedback and guides',icon:'✉',allowed:canViewSite},
    {id:'audit',title:'Audit log',icon:'☷',allowed:superAdmin},
  ];
  const selected = modules.find(m => m.id === (view === 'pending' ? 'users' : view) && m.allowed);
  const quran = quranMenus.find(m => m.id===view && can(m.permission));
  const operation = operationMenus.find(m=>m.id===view && can(m.permission));
  const eventDistribution = eventMenus.find(m=>m.id===view && can(m.permission));
  const street = streetMenus.find(m=>m.id===view && can(m.permission));
  const enabledQuran = [...quranMenus,...operationMenus.filter(m=>m.permission.startsWith('Q'))].filter(m=>can(m.permission));
  const enabledStock = operationMenus.filter(m=>m.permission.startsWith('S')&&can(m.permission));
  if(!can('S07')&&can('D06'))enabledStock.push({id:'S07',permission:'D06',title:'Transfer Stock',icon:'⇄'});
  const enabledStreet = [...streetMenus,...eventMenus].filter(m=>can(m.permission)&&m.id!=='D06');
  const groups = [
    {id:'group-quran' as const,title:'Quran Distribution',icon:'▤',items:enabledQuran},
    {id:'group-stock' as const,title:'Stock & Inventory',icon:'▦',items:enabledStock},
    {id:'group-street' as const,title:'Street Dawa',icon:'◎',items:enabledStreet},
    {id:'group-admin' as const,title:'Administration',icon:'⚙',items:modules.filter(m=>m.allowed)},
  ];
  const group = groups.find(g=>g.id===view || g.items.some(m=>m.id===view) || (view==='pending'&&g.id==='group-admin'));
  const onGroup = group?.id===view;
  const pendingGroups = permissionGroups.filter(g=>g.planned && !['Quran Distribution','Stock & Inventory','Street Dawa'].includes(g.name) && g.items.some(item=>can(item.key)));
  const pendingStreet = permissionGroups.find(g=>g.name==='Street Dawa')?.items.filter(i=>can(i.key)&&![...streetMenus,...eventMenus].some(m=>m.permission===i.key))??[];
  const [menuOpen,setMenuOpen]=useState(false);
  const [alertsOpen,setAlertsOpen]=useState(false);
  useEffect(()=>{setMenuOpen(false);setAlertsOpen(false);window.scrollTo(0,0);},[view]);
  const card=(m:{id:DashboardView;title:string;icon:string})=><button key={m.id} className="nqt-module" onClick={()=>setView(m.id)}><span className="nqt-module-icon" aria-hidden="true">{m.icon}</span><strong>{t(m.title)}</strong><span className="nqt-module-chevron" aria-hidden="true">›</span></button>;
  return <div className="nqt-dashboard nqt-grouped">
    <nav className="nqt-topbar" aria-label={t("Main navigation")}>
      <button aria-expanded={menuOpen} onClick={()=>{setAlertsOpen(false);setMenuOpen(v=>!v)}}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M3 6h18M3 12h18M3 18h18"/></svg><span>{t('Menu')}</span>
      </button>
      {brand}
      {can('Q02') && <Alerts show={alertsOpen} toggle={value=>{setMenuOpen(false);setAlertsOpen(value)}} open={()=>setView('quran-requests')}/>}
    </nav>
    {menuOpen&&<nav className="nqt-module-menu" aria-label={t("Modules")}>{groups.filter(g=>g.items.length || (g.id==='group-street'&&pendingStreet.length)).map(g=><button key={g.id} className="subtle" onClick={()=>{setMenuOpen(false);setView(g.id);}}>{t(g.title)}</button>)}<button className="subtle" disabled={busy} onClick={refresh}>{t('Check session')}</button>{accountActions}</nav>}
    {(view==='S07'||view==='D06')&&(can('S07')||can('D06')) ? <TransferScreen key={view} regular={can('S07')} event={can('D06')}/> : eventDistribution ? <EventDistributionScreen key={eventDistribution.id} view={eventDistribution.id}/> : street ? <StreetScreen key={street.id} view={street.id}/> : operation && (operation.id==='Q05'||operation.id==='Q07'||operation.id==='Q08') ? <DistributionChoice key={operation.id} view={operation.id}/> : operation ? <OperationsScreen key={operation.id} view={operation.id}/> : quran ? <QuranScreen key={quran.id} view={quran.id}/> : selected ? <><h1>{t(selected.title)}</h1><Admin key={view} pendingOnly={view === 'pending'} view={selected.id === 'site' ? 'site' : 'people'} section={selected.id === 'users' || selected.id === 'roles' || selected.id === 'audit' ? selected.id : undefined} role={role} permissions={permissions} /></> : onGroup&&group ? <><h1>{t(group.title)}</h1><div className="nqt-modules">{group.items.map(card)}</div>{group.id==='group-street'&&pendingStreet.length>0&&<p className="nqt-pending-note">{t("Not operational yet:")} {pendingStreet.map(i=>t(i.label)).join(' · ')}</p>}</> : <>
      <div className="nqt-welcome"><span>{t('Welcome back')}</span><h1>{t('Main Dashboard')}</h1><p>{role ? t(role) : t('Access approved')}</p></div>
      {canList && <div className="nqt-stats"><button className="nqt-stat" onClick={() => setView('users')}><strong>{counts?.total ?? '—'}</strong>{t('Total users')}</button><button className="nqt-stat" onClick={() => setView('pending')}><strong>{counts?.pending ?? '—'}</strong>{t('Pending requests')}</button></div>}
      {error && <p className="error" role="alert">{t(error)}</p>}
      <h2>{t('Application modules')}</h2>
      <div className="nqt-modules">{groups.filter(g=>g.items.length || (g.id==='group-street'&&pendingStreet.length)).map(card)}</div>
      {role==='VOLUNTEER'&&(enabledQuran.length>0||eventMenus.some(m=>can(m.permission)))&&<><h2>{t("Quick actions")}</h2><div className="nqt-modules">{[...enabledQuran,...eventMenus.filter(m=>can(m.permission))].map(card)}</div></>}{pendingGroups.length>0&&<details><summary>{t("Future modules (")}{pendingGroups.length})</summary><p>{pendingGroups.map(g=>t(g.name)).join(' · ')}</p></details>}
      {!groups.some(g=>g.items.length)&&!pendingGroups.length&&!pendingStreet.length&&<p>{t('Your account is active. Modules will appear when access is assigned.')}</p>}
    </>}
    <nav className="nqt-bottom" aria-label={t("Page navigation")}>
      {view!=='home'&&<button onClick={()=>setView(group&&!onGroup?group.id:'home')}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 12H4m7-7-7 7 7 7"/></svg>{t('Back')}
      </button>}
      <button aria-current={view==='home'?'page':undefined} onClick={()=>{setMenuOpen(false);setAlertsOpen(false);setView('home');window.scrollTo(0,0)}}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m3 10 9-8 9 8v11h-6v-7H9v7H3Z"/></svg>{t('Home')}
      </button>
    </nav>
  </div>;
}
