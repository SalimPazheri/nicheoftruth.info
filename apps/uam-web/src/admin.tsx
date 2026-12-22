import { permissionGroups, defaultPermissions } from '../../../integrations/niche-of-truth/permission-catalog.ts';
import { useLocale } from "./locale.ts";
import { useEffect, useState, type FormEvent } from 'react';
import { appConfig, districts, guideIntentions, guideLanguages } from '../../../integrations/niche-of-truth/config.ts';
import { ordinaryRoles, roles, type Role, type State } from '../../../packages/uam-contracts/index.ts';
import { api, message } from './client.ts';

type Props = { section?: 'users' | 'roles' | 'audit'; pendingOnly?: boolean; view: string; role?: Role; permissions: string[] };
type Member = { id: string; name: string; scope: string; state: State; proposed_role: Role | null; assigned_role: Role | null; mobile_verified: boolean };
type Grid = { role: Role; permission: string };
type Event = { id: string; action: string; created_at: string; actor_id: string | null; target_id: string | null };
type Feedback = { created_at: string; name: string; phone: string; district: string; message: string };
type Guide = { id: string; name: string; phone: string; languages: string[]; intentions: string[]; is_active: boolean };

export function Admin(props: Props) {
  return props.view === 'site' ? <Site {...props} /> : <People {...props} />;
}

function useActions() {
  const { t } = useLocale();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState('');
  async function run(work: () => Promise<void>, confirmation = '') {
    setBusy(true); setError(''); setSuccess('');
    try { await work(); setSuccess(confirmation); }
    catch (fault) { setError(message(fault)); }
    finally { setBusy(false); }
  }
  function submit(work: (data: FormData) => Promise<void>, confirmation?: string) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void run(() => work(data), confirmation);
    };
  }
  return { busy, run, submit, status: <>{error && <p className="error" role="alert">{t(error)}</p>}{success && <p role="status">{t(success)}</p>}</> };
}

function People({ role, permissions, section, pendingOnly }: Props) {
  const { t, locale } = useLocale();
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(pendingOnly ? 'PENDING' : 'ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [members, setMembers] = useState<Member[]>([]);
  const [otpRequired, setOtpRequired] = useState(true);
  const [grid, setGrid] = useState<Grid[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [detail, setDetail] = useState<{ id: string; email: string; profile: Record<string, unknown> }>();
  const [selectedRole, setSelectedRole] = useState<Exclude<Role, 'SUPER_ADMIN'>>('ADMIN');
  const [draft, setDraft] = useState<string[] | null>(null);
  const selectedPermissions = draft ?? grid.filter(row => row.role === selectedRole).map(row => row.permission);
  const [expanded, setExpanded] = useState('User Management');
  const [invite, setInvite] = useState<{ id: string; key: string }>();
  const { busy, run, submit, status } = useActions();
  const superAdmin = role === 'SUPER_ADMIN';
  const can = (permission: string) => superAdmin || permissions.includes(permission);
  const pilotReview = location.hostname === 'freequran.nicheoftruth.info';
  const allowed: readonly Role[] = superAdmin ? ['ADMIN', ...ordinaryRoles] : role === 'ADMIN' ? ordinaryRoles : [];
  const category = (r:Role) => locale === 'en' ? ({ADMIN:'Admin',EXECUTIVE:'Executive',VOLUNTEER:'Volunteer',WELL_WISHER:'Well Wisher',SUPER_ADMIN:'Super Admin'})[r] : t(r);
  async function load() {
    if (can('users.list')) {
      const result = await api<{ members: Member[]; grid: Grid[]; otpRequired?: boolean }>('uam', 'admin');
      setMembers(result.members); setLoaded(true); setGrid(result.grid); setOtpRequired(result.otpRequired !== false);
    }
  }
  useEffect(() => { void run(load); }, []);

  return <>{status}
    {(!section || section === 'users') && can('users.list') && <section><h2>{t("Access requests and users")}</h2><button className="subtle" disabled={busy} onClick={() => void run(load)}>{t("Refresh list")}</button>
      <div className="nqt-filters"><input aria-label={t("Search users")} placeholder={t('Search name or scope')} value={search} onChange={e => setSearch(e.target.value)}/><select aria-label={t("Account status")} value={filter} onChange={e => setFilter(e.target.value)}>{['ALL','PENDING','ACTIVE','SUSPENDED','REJECTED','DEACTIVATED'].map(v => <option key={v} value={v}>{v === 'ALL' ? t('All statuses') : t(v)}</option>)}</select><select aria-label={t("Role")} value={roleFilter} onChange={e => setRoleFilter(e.target.value)}>{['ALL',...allowed].map(v => <option key={v} value={v}>{v === 'ALL' ? t('All categories') : category(v as Role)}</option>)}</select></div>
      <div className="rows nqt-people">{members.filter(m => (filter === 'ALL' || m.state === filter) && (roleFilter === 'ALL' || m.assigned_role === roleFilter) && `${m.name} ${m.scope}`.toLowerCase().includes(search.toLowerCase())).map(member => <article key={member.id}>
        <strong>{member.name || t("Member")}</strong><p>{t(member.state)} · {member.scope} · {member.assigned_role ? category(member.assigned_role) : t('Unassigned')}</p>
        {(!pilotReview || member.state === 'PENDING') && can('users.profile.read') && <button className="subtle" disabled={busy} onClick={() => {
          if (detail?.id === member.id) setDetail(undefined);
          else void run(async () => setDetail({ id: member.id, ...await api<{ email: string; profile: Record<string, unknown> }>('uam', 'member-detail', { id: member.id }) }));
        }}>{t(detail?.id === member.id ? 'Hide application details' : 'View application details')}</button>}
        {detail?.id === member.id && <div className="nqt-review"><div className="nqt-review-heading"><strong>Niche of Truth / Darul Aman Safe Home</strong><h3>{t('Access application')}</h3><p>{member.name} · {t(member.state)}</p></div><dl className="nqt-review-grid"><div><dt>{t('Email')}</dt><dd>{detail.email}</dd></div>{Object.entries(appConfig.fields).map(([key, field]) => <div key={key}><dt>{t(field.label)}</dt><dd>{String(detail.profile[key] ?? '—')}</dd></div>)}</dl><button type="button" className="subtle nqt-print" onClick={() => window.print()}>{t('Print / Save as PDF')}</button></div>}
        {member.state === 'PENDING' && otpRequired && !member.mobile_verified && <p className="muted">{t("Mobile verification pending")}</p>}
        {allowed.length > 0 && ((member.state === 'PENDING' && (!otpRequired || member.mobile_verified) && can('users.approve')) || (!pilotReview && member.state === 'ACTIVE' && member.assigned_role !== 'SUPER_ADMIN' && can('users.assign'))) &&
          <form className="fields grid" onSubmit={submit(async data => {
            await api('uam', 'member-change', { target: member.id, operation: member.state === 'PENDING' ? 'approve' : 'assign', role: data.get('role'), scope: data.get('scope') }); await load();
          }, 'Access updated.')}>
            <label> {t("User category")}<select name="role" required defaultValue={member.state === 'PENDING' ? '' : member.assigned_role || ''}><option value="" disabled>{t('Select category')}</option>{allowed.map(value => <option key={value} value={value}>{category(value)}</option>)}</select></label>
            <label>{t("Scope")}<select name="scope" required defaultValue={member.scope}><option value="">{t("Select scope")}</option>{appConfig.scopes.map(scope => <option key={scope} value={scope}>{scope === '*' ? t('Application-wide') : t(scope)}</option>)}</select></label>
            <button disabled={busy}>{t(member.state === 'PENDING' ? 'Approve access' : 'Save assignment')}</button>
          </form>}
        <div className="actions">{([
          ['reject', 'PENDING', 'users.approve'], ['reopen', 'REJECTED', 'users.approve'], ['suspend', 'ACTIVE', 'users.lifecycle'],
          ['deactivate', 'ACTIVE', 'users.lifecycle'], ['deactivate', 'SUSPENDED', 'users.lifecycle'], ['reactivate', 'SUSPENDED', 'users.lifecycle'],
          ['reopen', 'DEACTIVATED', 'users.approve'],
        ] as const).filter(([op, state, permission]) => (!pilotReview || op === 'reject') && state === member.state && member.assigned_role !== 'SUPER_ADMIN' && can(permission)).map(([operation]) => (
          <button key={operation} type="button" className="subtle" disabled={busy} onClick={() => {
            const label = t(operation[0].toUpperCase() + operation.slice(1));
            if (!window.confirm(`${label} · ${t('Confirm this account action?')}`)) return;
            void run(async () => { await api('uam', 'member-change', { target: member.id, operation, reason: 'reviewed' }); await load(); }, 'Account updated.');
          }}>{t(operation[0].toUpperCase() + operation.slice(1))}</button>
        ))}</div>
      </article>)}</div>
      {busy && <p role="status">{t('Loading users…')}</p>}{!busy && loaded && !members.length && <p className="muted">{t('No members to display.')}</p>}
    </section>}
    {(!section || section === 'users') && !pilotReview && can('users.invite') && <section><h2>{t("Invite a user")}</h2><form className="fields grid" onSubmit={submit(async data => {
      const fields = { email: data.get('email'), role: data.get('role'), scope: data.get('scope') };
      const key = JSON.stringify(fields);
      const id = invite?.key === key ? invite.id : crypto.randomUUID();
      setInvite({ id, key }); await api('uam', 'invite', { id, ...fields });
    }, 'Invitation sent. The recipient must verify both channels and receive approval.')}>
      <label>{t("Email address")}<input type="email" name="email" required /></label>
      <label>{t("Proposed role")}<select name="role">{allowed.filter(value => value !== 'SUPER_ADMIN').map(value => <option key={value} value={value}>{t(value)}</option>)}</select></label>
      <label>{t("Scope")}<select name="scope">{appConfig.scopes.map(scope => <option key={scope} value={scope}>{scope === '*' ? t('Application-wide') : t(scope)}</option>)}</select></label>
      <button disabled={busy}>{t("Send invitation")}</button>
    </form></section>}
    {superAdmin && (!section || section === 'roles') && <section className="nqt-permissions">
      <p className="muted">{t('Super Admin retains full access. Planned permissions become operational only after their modules are integrated.')}</p>
      <label>{t('Role')}<select disabled={busy || !loaded} value={selectedRole} onChange={event => {
        if (draft && !window.confirm(t('Discard unsaved permission changes?'))) return;
        setSelectedRole(event.target.value as Exclude<Role, 'SUPER_ADMIN'>); setDraft(null);
      }}>{roles.filter(value => value !== 'SUPER_ADMIN').map(value => <option key={value} value={value}>{t(value)}</option>)}</select></label>
      {!loaded ? <p role="status">{t("Loading permissions…")}</p> : <>
      <div className="actions"><button type="button" className="subtle" disabled={busy} onClick={() => setDraft([...defaultPermissions[selectedRole]])}>{t("Load agreed defaults")}</button><button type="button" className="subtle" disabled={busy || !draft} onClick={() => setDraft(null)}>{t("Discard changes")}</button></div>
      <p role="status">{selectedPermissions.length} {t("permissions selected")} {t(draft ? '· Unsaved changes' : '· Saved configuration')}</p>
      {permissionGroups.map(group => <div className="nqt-permission-group" key={group.name}>
        <button type="button" className="subtle nqt-group-toggle" aria-expanded={expanded === group.name} onClick={() => setExpanded(expanded === group.name ? '' : group.name)}><strong>{t(group.name)}</strong><small>{group.name === 'Quran Distribution' ? t('Pilot · ') : group.planned ? t('Planned · ') : ''}{group.items.filter(item => selectedPermissions.includes(item.key)).length}/{group.items.length} {expanded === group.name ? '−' : '+'}</small></button>
        {expanded === group.name && <div className="nqt-permission-items">{group.items.map(item => <label className="check" key={item.key}><input type="checkbox" disabled={busy} checked={selectedPermissions.includes(item.key)} onChange={event => setDraft(event.target.checked ? [...new Set([...selectedPermissions,item.key])] : selectedPermissions.filter(key => key !== item.key))}/>{t(item.label)}</label>)}</div>}
      </div>)}
      <div className="actions"><button disabled={busy || !draft} onClick={() => {
        if (!window.confirm(t('Save permissions for ') + t(selectedRole) + t('? This affects all users with this role.'))) return;
        void run(async () => { await api('uam','permissions',{role:selectedRole,permissions:selectedPermissions,expected:grid.filter(p=>p.role===selectedRole).map(p=>p.permission)}); await load(); setDraft(null); },'Permissions saved.');
      }}>{t('Save permissions')}</button></div>
      </>}
    </section>}{superAdmin && (!section || section === 'audit') && <section><h2>{t("Audit log")}</h2><button className="subtle" disabled={busy} onClick={() => void run(async () => {
        setEvents((await api<{ events: Event[] }>('uam', 'audit')).events);
      })}>{t("Load recent activity")}</button><div className="rows">{events.map(event => <article key={event.id}>
        <strong>{event.action}</strong><p>{new Date(event.created_at).toLocaleString(locale)}</p><p className="muted">{t("Actor")} {event.actor_id || t("operator")} · {t("Target")} {event.target_id || "—"}</p>
      </article>)}</div></section>}
  </>;
}

function Site({ role, permissions }: Props) {
  const { t, locale } = useLocale();
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [editing, setEditing] = useState<Guide>();
  const { busy, run, submit, status } = useActions();
  const can = (permission: string) => role === 'SUPER_ADMIN' || permissions.includes(permission);
  async function loadGuides() { setGuides((await api<{ rows: Guide[] }>('site', 'guides')).rows); }
  return <>{status}
    {can('feedback.read') && <section><h2>{t("Feedback entries")}</h2><form className="fields grid" onSubmit={submit(async data => {
      const filters = new URLSearchParams({ district: String(data.get('district') || ''), date: String(data.get('date') || '') });
      setFeedback((await api<{ rows: Feedback[] }>('site', `feedback?${filters}`)).rows);
    })}><label>{t("District")}<select name="district"><option value="">{t("All authorized districts")}</option>{districts.map(value => <option key={value} value={value}>{t(value)}</option>)}</select></label>
      <label>{t("Submitted date")}<input type="date" name="date" /></label><button disabled={busy}>{t("Load feedback")}</button></form>
      <div className="rows">{feedback.map((value, index) => <article key={`${value.created_at}:${index}`}>
        <strong>{value.name}</strong><p>{value.phone} · {value.district} · {new Date(value.created_at).toLocaleString(locale)}</p><p>{value.message}</p>
      </article>)}</div></section>}
    {(can('guides.read') || can('guides.manage')) && <section><h2>{t("WhatsApp guide numbers")}</h2>
      {can('guides.read') && <button className="subtle" disabled={busy} onClick={() => void run(loadGuides)}>{t("Load guides")}</button>}
      <div className="rows">{guides.map(guide => <article key={guide.id}><strong>{guide.name}</strong>
        <p>{guide.phone} · {t(guide.is_active ? 'Active' : 'Inactive')}</p><p>{guide.languages.join(', ')} · {guide.intentions.map(t).join(', ')}</p>
        {can('guides.manage') && <div className="actions"><button className="subtle" disabled={busy} onClick={() => setEditing(guide)}>{t("Edit")}</button>
          <button className="subtle" disabled={busy} onClick={() => {
            if (window.confirm(t('Remove this guide number?'))) void run(async () => { await api('site', 'guide-remove', { id: guide.id }); await loadGuides(); }, 'Guide removed.');
          }}>{t("Remove")}</button></div>}
      </article>)}</div>
      {can('guides.manage') && <form className="fields grid" key={editing?.id ?? 'new'} onSubmit={submit(async data => {
        await api('site', 'guide-save', { id: editing?.id, name: data.get('name'), phone: data.get('phone'), languages: data.getAll('languages'),
          intentions: data.getAll('intentions'), active: data.get('active') === 'on' }); setEditing(undefined); if (can('guides.read')) await loadGuides();
      }, 'Guide saved.')}><label>{t("Guide name")}<input name="name" defaultValue={editing?.name} required /></label><label>{t("WhatsApp number")}<input name="phone" type="tel" defaultValue={editing?.phone} placeholder="+91…" required /></label>
        <fieldset><legend>{t("Languages")}</legend>{guideLanguages.map(value => <label className="check" key={value}><input type="checkbox" name="languages" value={value} defaultChecked={editing?.languages.includes(value)} />{t(value)}</label>)}</fieldset>
        <fieldset><legend>{t("Intentions")}</legend>{guideIntentions.map(value => <label className="check" key={value}><input type="checkbox" name="intentions" value={value} defaultChecked={editing?.intentions.includes(value)} />{t(value)}</label>)}</fieldset>
        <label className="check"><input type="checkbox" name="active" defaultChecked={editing?.is_active ?? true} />{t("Active for routing")}</label>
        <div className="actions"><button disabled={busy}>{t("Save guide")}</button>{editing && <button type="button" className="subtle" onClick={() => setEditing(undefined)}>{t("Cancel edit")}</button>}</div>
      </form>}
    </section>}
  </>;
}
