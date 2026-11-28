import { useEffect, useState, type FormEvent } from 'react';
import { appConfig, districts, guideIntentions, guideLanguages } from '../../../integrations/niche-of-truth/config.ts';
import { ordinaryRoles, roles, type Role, type State } from '../../../packages/uam-contracts/index.ts';
import { api, message } from './client.ts';

type Props = { view: string; role?: Role; permissions: string[] };
type Member = { id: string; name: string; scope: string; state: State; requested_role: Role; proposed_role: Role | null; assigned_role: Role | null; mobile_verified: boolean };
type Grid = { role: Role; permission: string };
type Event = { id: string; action: string; created_at: string; actor_id: string | null; target_id: string | null };
type Feedback = { created_at: string; name: string; phone: string; district: string; message: string };
type Guide = { id: string; name: string; phone: string; languages: string[]; intentions: string[]; is_active: boolean };

export function Admin(props: Props) {
  return props.view === 'site' ? <Site {...props} /> : <People {...props} />;
}

function useActions() {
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
  return { busy, run, submit, status: <>{error && <p className="error" role="alert">{error}</p>}{success && <p role="status">{success}</p>}</> };
}

function People({ role, permissions }: Props) {
  const [members, setMembers] = useState<Member[]>([]);
  const [grid, setGrid] = useState<Grid[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [detail, setDetail] = useState<{ id: string; email: string; profile: Record<string, unknown> }>();
  const [selectedRole, setSelectedRole] = useState<Role>('ADMIN');
  const [invite, setInvite] = useState<{ id: string; key: string }>();
  const { busy, run, submit, status } = useActions();
  const superAdmin = role === 'SUPER_ADMIN';
  const can = (permission: string) => superAdmin || permissions.includes(permission);
  const allowed = superAdmin ? roles : ordinaryRoles;
  async function load() {
    if (can('users.list')) {
      const result = await api<{ members: Member[]; grid: Grid[] }>('uam', 'admin');
      setMembers(result.members); setGrid(result.grid);
    }
  }
  useEffect(() => { void run(load); }, []);

  return <>{status}
    {can('users.list') && <section><h2>Access requests and users</h2><button className="subtle" disabled={busy} onClick={() => void run(load)}>Refresh list</button>
      <div className="rows">{members.map(member => <article key={member.id}>
        <strong>{member.name || 'Member'}</strong><p>{member.state} · {member.scope} · {member.assigned_role || member.proposed_role || member.requested_role}</p>
        {can('users.profile.read') && <button className="subtle" disabled={busy} onClick={() => {
          if (detail?.id === member.id) setDetail(undefined);
          else void run(async () => setDetail({ id: member.id, ...await api<{ email: string; profile: Record<string, unknown> }>('uam', 'member-detail', { id: member.id }) }));
        }}>{detail?.id === member.id ? 'Hide application details' : 'View application details'}</button>}
        {detail?.id === member.id && <dl><dt>Email</dt><dd>{detail.email}</dd>{Object.entries(appConfig.fields).map(([key, field]) => (
          <div key={key}><dt>{field.label}</dt><dd>{String(detail.profile[key] ?? '—')}</dd></div>
        ))}</dl>}
        {member.state === 'PENDING' && !member.mobile_verified && <p className="muted">Mobile verification pending</p>}
        {((member.state === 'PENDING' && member.mobile_verified && can('users.approve')) || (member.state === 'ACTIVE' && can('users.assign'))) &&
          <form className="fields grid" onSubmit={submit(async data => {
            await api('uam', 'member-change', { target: member.id, operation: member.state === 'PENDING' ? 'approve' : 'assign', role: data.get('role'), scope: data.get('scope') }); await load();
          }, 'Access updated.')}>
            <label>Assigned role<select name="role" defaultValue={member.assigned_role || member.proposed_role || member.requested_role}>{allowed.map(value => <option key={value}>{value}</option>)}</select></label>
            <label>Scope<select name="scope" defaultValue={member.scope}><option value="">Select scope</option>{appConfig.scopes.map(scope => <option key={scope} value={scope}>{scope === '*' ? 'Application-wide' : scope}</option>)}</select></label>
            <button disabled={busy}>{member.state === 'PENDING' ? 'Approve access' : 'Save assignment'}</button>
          </form>}
        <div className="actions">{([
          ['reject', 'PENDING', 'users.approve'], ['reopen', 'REJECTED', 'users.approve'], ['suspend', 'ACTIVE', 'users.lifecycle'],
          ['deactivate', 'ACTIVE', 'users.lifecycle'], ['deactivate', 'SUSPENDED', 'users.lifecycle'], ['reactivate', 'SUSPENDED', 'users.lifecycle'],
          ['reopen', 'DEACTIVATED', 'users.approve'],
        ] as const).filter(([, state, permission]) => state === member.state && can(permission)).map(([operation]) => (
          <button key={operation} type="button" className="subtle" disabled={busy} onClick={() => {
            if (!window.confirm(`${operation[0].toUpperCase()}${operation.slice(1)} this account?`)) return;
            void run(async () => { await api('uam', 'member-change', { target: member.id, operation, reason: 'reviewed' }); await load(); }, 'Account updated.');
          }}>{operation[0].toUpperCase() + operation.slice(1)}</button>
        ))}</div>
      </article>)}</div>
      {!members.length && <p className="muted">No members to display.</p>}
    </section>}
    {can('users.invite') && <section><h2>Invite a user</h2><form className="fields grid" onSubmit={submit(async data => {
      const fields = { email: data.get('email'), role: data.get('role'), scope: data.get('scope') };
      const key = JSON.stringify(fields);
      const id = invite?.key === key ? invite.id : crypto.randomUUID();
      setInvite({ id, key }); await api('uam', 'invite', { id, ...fields });
    }, 'Invitation sent. The recipient must verify both channels and receive approval.')}>
      <label>Email address<input type="email" name="email" required /></label>
      <label>Proposed role<select name="role">{allowed.filter(value => value !== 'SUPER_ADMIN').map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Scope<select name="scope">{appConfig.scopes.map(scope => <option key={scope} value={scope}>{scope === '*' ? 'Application-wide' : scope}</option>)}</select></label>
      <button disabled={busy}>Send invitation</button>
    </form></section>}
    {superAdmin && <><section><h2>Role permissions</h2>
      <label>Role<select value={selectedRole} onChange={event => setSelectedRole(event.target.value as Role)}>{roles.filter(value => value !== 'SUPER_ADMIN').map(value => <option key={value}>{value}</option>)}</select></label>
      <form className="fields" key={`${selectedRole}:${grid.map(row => `${row.role}:${row.permission}`).join(',')}`} onSubmit={submit(async data => {
        await api('uam', 'permissions', { role: selectedRole, permissions: data.getAll('permission') }); await load();
      }, 'Permissions saved.')}>
        {appConfig.permissions.map(permission => <label className="check" key={permission}><input type="checkbox" name="permission" value={permission} defaultChecked={grid.some(row => row.role === selectedRole && row.permission === permission)} />{permission}</label>)}
        <button disabled={busy}>Save permissions</button>
      </form></section><section><h2>Audit log</h2><button className="subtle" disabled={busy} onClick={() => void run(async () => {
        setEvents((await api<{ events: Event[] }>('uam', 'audit')).events);
      })}>Load recent activity</button><div className="rows">{events.map(event => <article key={event.id}>
        <strong>{event.action}</strong><p>{new Date(event.created_at).toLocaleString()}</p><p className="muted">Actor {event.actor_id || 'operator'} · Target {event.target_id || '—'}</p>
      </article>)}</div></section></>}
  </>;
}

function Site({ role, permissions }: Props) {
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [guides, setGuides] = useState<Guide[]>([]);
  const [editing, setEditing] = useState<Guide>();
  const { busy, run, submit, status } = useActions();
  const can = (permission: string) => role === 'SUPER_ADMIN' || permissions.includes(permission);
  async function loadGuides() { setGuides((await api<{ rows: Guide[] }>('site', 'guides')).rows); }
  return <>{status}
    {can('feedback.read') && <section><h2>Feedback entries</h2><form className="fields grid" onSubmit={submit(async data => {
      const filters = new URLSearchParams({ district: String(data.get('district') || ''), date: String(data.get('date') || '') });
      setFeedback((await api<{ rows: Feedback[] }>('site', `feedback?${filters}`)).rows);
    })}><label>District<select name="district"><option value="">All authorized districts</option>{districts.map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Submitted date<input type="date" name="date" /></label><button disabled={busy}>Load feedback</button></form>
      <div className="rows">{feedback.map((value, index) => <article key={`${value.created_at}:${index}`}>
        <strong>{value.name}</strong><p>{value.phone} · {value.district} · {new Date(value.created_at).toLocaleString()}</p><p>{value.message}</p>
      </article>)}</div></section>}
    {(can('guides.read') || can('guides.manage')) && <section><h2>WhatsApp guide numbers</h2>
      {can('guides.read') && <button className="subtle" disabled={busy} onClick={() => void run(loadGuides)}>Load guides</button>}
      <div className="rows">{guides.map(guide => <article key={guide.id}><strong>{guide.name}</strong>
        <p>{guide.phone} · {guide.is_active ? 'Active' : 'Inactive'}</p><p>{guide.languages.join(', ')} · {guide.intentions.join(', ')}</p>
        {can('guides.manage') && <div className="actions"><button className="subtle" disabled={busy} onClick={() => setEditing(guide)}>Edit</button>
          <button className="subtle" disabled={busy} onClick={() => {
            if (window.confirm('Remove this guide number?')) void run(async () => { await api('site', 'guide-remove', { id: guide.id }); await loadGuides(); }, 'Guide removed.');
          }}>Remove</button></div>}
      </article>)}</div>
      {can('guides.manage') && <form className="fields grid" key={editing?.id ?? 'new'} onSubmit={submit(async data => {
        await api('site', 'guide-save', { id: editing?.id, name: data.get('name'), phone: data.get('phone'), languages: data.getAll('languages'),
          intentions: data.getAll('intentions'), active: data.get('active') === 'on' }); setEditing(undefined); if (can('guides.read')) await loadGuides();
      }, 'Guide saved.')}><label>Guide name<input name="name" defaultValue={editing?.name} required /></label><label>WhatsApp number<input name="phone" type="tel" defaultValue={editing?.phone} placeholder="+91…" required /></label>
        <fieldset><legend>Languages</legend>{guideLanguages.map(value => <label className="check" key={value}><input type="checkbox" name="languages" value={value} defaultChecked={editing?.languages.includes(value)} />{value}</label>)}</fieldset>
        <fieldset><legend>Intentions</legend>{guideIntentions.map(value => <label className="check" key={value}><input type="checkbox" name="intentions" value={value} defaultChecked={editing?.intentions.includes(value)} />{value}</label>)}</fieldset>
        <label className="check"><input type="checkbox" name="active" defaultChecked={editing?.is_active ?? true} />Active for routing</label>
        <div className="actions"><button disabled={busy}>Save guide</button>{editing && <button type="button" className="subtle" onClick={() => setEditing(undefined)}>Cancel edit</button>}</div>
      </form>}
    </section>}
  </>;
}
