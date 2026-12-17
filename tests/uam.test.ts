import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { z } from 'zod';
import { active, canManage, permits, type Access } from '../packages/uam-core/policy.ts';
import { registrationSchema, type AppConfig } from '../packages/uam-contracts/index.ts';
import { appConfig } from '../integrations/niche-of-truth/config.ts';
import { guard, input } from '../packages/uam-neon/http.ts';
import { identity } from '../packages/uam-neon/auth.ts';

const base: Access = { state: 'ACTIVE', role: 'VOLUNTEER', scope: 'Kozhikode', approved: true,
  emailVerified: true, mobileVerified: true, permissions: ['feedback.read'] };

test('all three checks and active state are required to access protected functions', () => {
  for (const approved of [false, true]) for (const emailVerified of [false, true]) for (const mobileVerified of [false, true]) {
    const row = { ...base, approved, emailVerified, mobileVerified };
    assert.equal(permits(row, 'feedback.read', 'Kozhikode'), approved && emailVerified && mobileVerified);
  }
  for (const state of ['PENDING','REJECTED','SUSPENDED','DEACTIVATED'] as const) assert.equal(active({ ...base, state }), false);
  assert.equal(permits(base, 'feedback.read', 'Kannur'), false);
});

test('ordinary approvals are scoped and privileged changes require Super Admin', () => {
  for (const role of ['EXECUTIVE','VOLUNTEER','WELL_WISHER','ADMIN','SUPER_ADMIN'] as const) {
    const actor = { ...base, role, permissions: ['users.approve'] };
    assert.equal(canManage(actor, 'users.approve', 'Kozhikode', 'WELL_WISHER'), role === 'ADMIN' || role === 'SUPER_ADMIN');
    assert.equal(canManage(actor, 'users.approve', 'Kannur', 'WELL_WISHER'), role === 'SUPER_ADMIN');
    assert.equal(canManage(actor, 'users.approve', 'Kozhikode', 'ADMIN'), role === 'SUPER_ADMIN');
  }
});

test('registration rejects privileged roles and unknown profile fields across configurations', () => {
  const anotherApp: AppConfig = { ...appConfig, key: 'example', name: 'Example', contactField: 'contact',
    fields: { contact: { label: 'Phone', type: 'tel', required: true, validate: z.string() } }, requestableRoles: ['VOLUNTEER'] };
  const schema = registrationSchema(anotherApp);
  const data = { fields: { contact: 'synthetic' }, requestedRole: 'VOLUNTEER', noticeVersion: appConfig.noticeVersion, consent: true };
  assert.equal(schema.safeParse(data).success, true);
  assert.equal(schema.parse(data).locale, 'en');
  assert.equal(schema.parse({ ...data, locale: 'ar' }).locale, 'ar');
  assert.equal(schema.safeParse({ ...data, locale: 'invalid' }).success, false);
  for (const requestedRole of ['ADMIN','SUPER_ADMIN','WELL_WISHER']) assert.equal(schema.safeParse({ ...data, requestedRole }).success, false);
  assert.equal(schema.safeParse({ ...data, fields: { ...data.fields, assignedRole: 'SUPER_ADMIN' } }).success, false);
  assert.equal(schema.safeParse({ ...data, consent: false }).success, false);
});

test('registration accepts formatted international phones and stores canonical numbers', () => {
  const field = appConfig.fields.mobile.validate;
  assert.equal(field.parse('+1 (202) 555-0123'), '+12025550123');
  assert.equal(appConfig.fields.whatsapp.validate.parse('+1 202 555 0124'), '+12025550124');
  assert.equal(field.safeParse('2025550123').success, false);
  assert.equal(field.safeParse('+1 202 CALL NOW').success, false);
});

test('same-origin writes require JSON and reject unexpected fields and oversized input', async () => {
  process.env.UAM_APP_ORIGIN = 'https://access.example.test';
  const request = (origin: string, body: string) => new Request('https://access.example.test/api/uam/register', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body,
  });
  assert.throws(() => guard(request('https://other.example.test', '{}'), 'POST'), /invalid_origin/);
  const valid = request('https://access.example.test', '{"ok":true}');
  guard(valid, 'POST');
  const schema = z.strictObject({ ok: z.literal(true) });
  assert.deepEqual(await input(valid, schema), { ok: true });
  await assert.rejects(input(request('https://access.example.test', '{"ok":true,"role":"ADMIN"}'), schema), /invalid_input/);
  await assert.rejects(input(request('https://access.example.test', ' '.repeat(16_385)), schema), /request_too_large/);
});

test('session identity comes from Neon and ignores untrusted provider cookie names', async () => {
  process.env.UAM_APP_ORIGIN = 'https://access.example.test';
  process.env.NEON_AUTH_BASE_URL = 'https://auth.example.test/auth';
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => { throw new Error('Anonymous requests must not call Neon'); };
    await assert.rejects(identity(new Request('https://access.example.test/api/uam/status', {
      headers: { cookie: '__Secure-neon-auth.session_token=untrusted-fixture' },
    })), /sign_in_required/);
    const request = new Request('https://access.example.test/api/uam/status', { headers: {
      cookie: '__Secure-neon-auth.session_token=untrusted-fixture; __Host-uam-neon-session=fixture',
    } });
    globalThis.fetch = async (url, options) => {
      assert.equal(String(url), 'https://auth.example.test/auth/get-session');
      assert.equal(new Headers(options?.headers).get('cookie'), '__Secure-neon-auth.session_token=fixture');
      return Response.json({ user: { id: 'fixture-user', email: 'fixture@example.test', emailVerified: true },
        session: { id: 'fixture-session', userId: 'fixture-user' } });
    };
    const actor = await identity(request);
    assert.equal(actor.id, 'fixture-user');
    assert.equal(actor.emailVerified, true);
    globalThis.fetch = async () => Response.json({ user: { id: 'fixture-user', email: 'fixture@example.test', emailVerified: true },
      session: { id: 'fixture-session', userId: 'different-user' } });
    await assert.rejects(identity(request), /auth_unavailable/);
  } finally { globalThis.fetch = original; }
});

test('Postgres migrations enforce insert idempotency and isolate the public function role', async () => {
  const db = new PGlite();
  try {
    for (const file of ['001-initial.sql','002-grants.sql']) await db.exec(await readFile(new URL(`../packages/uam-neon/${file}`, import.meta.url), 'utf8'));
    await db.query(`INSERT INTO niche.guide_numbers(name,phone,languages,intentions,is_active) VALUES
      ('Inactive','+12025550100',ARRAY['en'],ARRAY['To learn'],false), ('Fixture','+12025550101',ARRAY['en'],ARRAY['To learn'],true)`);
    await db.exec('SET ROLE niche_public_runtime');
    const args = ['dc23d47d-74ee-4a19-b895-f7bc4dd4fa16','Fixture','0000000000','Kozhikode','Test submission'];
    const submit = (values: string[]) => db.query<{ ok: boolean }>('SELECT niche.submit_feedback($1,$2,$3,$4,$5) AS ok', values).then(result => result.rows[0].ok);
    assert.equal(await submit(args), true);
    assert.equal(await submit(args), true);
    assert.equal(await submit([...args.slice(0, 4),'Different content']), false);
    assert.equal((await db.query<{ value: string }>("SELECT niche.resolve_guide('en','To learn') AS value")).rows[0].value, '+12025550101');
    assert.equal((await db.query<{ ok: boolean }>('SELECT niche.take_feedback_quota($1) AS ok', ['f'.repeat(43)])).rows[0].ok, true);
    await assert.rejects(db.query('SELECT name FROM niche.feedback_entries'), /permission denied/);
    await assert.rejects(db.query('DELETE FROM niche.guide_numbers'), /permission denied/);
    await assert.rejects(db.query('SELECT * FROM uam.members'), /permission denied/);
    await db.exec('RESET ROLE; SET ROLE uam_runtime');
    assert.equal((await db.query('SELECT id FROM niche.feedback_entries')).rows.length, 1);
    await assert.rejects(db.query('DELETE FROM uam.audit_events'), /permission denied/);
  } finally { await db.close(); }
});


test('V1.5 role defaults preserve explicit Quran permissions and scope', async () => {
  const { defaultPermissions, permissionKeys } = await import('../integrations/niche-of-truth/permission-catalog.ts');
  assert.equal(new Set(permissionKeys).size, permissionKeys.length);
  assert.ok(permissionKeys.length <= 100);
  assert.deepEqual(defaultPermissions.EXECUTIVE, ['Q01','Q02','Q03','Q07','Q08','Q09','Q11']);
  assert.deepEqual(defaultPermissions.VOLUNTEER, ['Q03','Q07']);
  assert.deepEqual(defaultPermissions.WELL_WISHER, []);
  for (const permission of ['users.list','users.approve','users.assign','S07']) assert.ok(defaultPermissions.ADMIN.includes(permission));
  const volunteer = {...base, permissions: defaultPermissions.VOLUNTEER};
  assert.equal(permits(volunteer,'Q07','Kozhikode'),true);
  assert.equal(permits(volunteer,'Q07','Kannur'),false);
  assert.equal(permits(volunteer,'Q08','Kozhikode'),false);
  assert.equal(canManage({...base,role:'ADMIN',permissions:defaultPermissions.ADMIN},'users.assign','Kozhikode','ADMIN'),false);
});

import { quranRegistration } from '../packages/uam-neon/quran.ts';
test('Quran registration validates consent, district and requester and rejects injected roles',()=>{
  const d={fullName:'Test Recipient',phone:'+91 9876543210',district:'Kozhikode',area:'Test locality',forFriend:false,consent:true};
  assert.equal(quranRegistration.parse(d).phone,'+919876543210');
  for(const v of [{...d,consent:false},{...d,district:'*'},{...d,forFriend:true},{...d,role:'SUPER_ADMIN'},{...d,stockist_id:'invalid'}]) assert.equal(quranRegistration.safeParse(v).success,false);
  assert.equal(quranRegistration.safeParse({...d,forFriend:true,requesterName:'Test Friend',requesterPhone:'+919876543211'}).success,true);
});
test('Q03 access is distinct from request viewing and delivery',()=>{
  const volunteer={...base,permissions:['Q03','Q07']};
  assert.equal(permits(volunteer,'Q03','Kozhikode'),true);
  assert.equal(permits(volunteer,'Q03','Kannur'),false);
  assert.equal(permits(volunteer,'Q02','Kozhikode'),false);
  assert.equal(permits(volunteer,'Q03','Kozhikode') && permits({...volunteer,state:'SUSPENDED'},'Q03','Kozhikode'),false);
});
