import assert from 'node:assert/strict';
import { appConfig } from '../integrations/niche-of-truth/config.ts';
import { test } from 'node:test';
import { signupPreview, signupPreviewPort } from '../dev/signup-preview.ts';

test('localhost signup reaches pending with neither verification nor protected access', async () => {
  const origin = `http://localhost:${signupPreviewPort}`;
  process.env.UAM_APP_ORIGIN = origin;
  const { auth, uam } = signupPreview();
  const post = (route: string, body: unknown, cookie = '') => new Request(origin + route, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body),
  });
  const credentials = { email: 'fixture@example.invalid', password: 'Test-8ab' };
  const anonymous = await uam.GET(new Request(origin + '/api/uam/status'));
  assert.equal(anonymous.status, 200);
  assert.deepEqual(await anonymous.json(), { authenticated: false, signupPreview: true });
  const wrongLogin = await auth.POST(post('/api/auth/sign-in', { ...credentials, password: 'wrong' }));
  assert.equal(wrongLogin.status, 401);
  assert.equal((await wrongLogin.json()).error, 'preview_sign_in_failed');
  const reset = await auth.POST(post('/api/auth/forgot-password', { email: credentials.email }));
  assert.equal(reset.status, 501);
  assert.equal((await reset.json()).error, 'preview_password_reset_unavailable');
  assert.equal((await auth.POST(post('/api/auth/sign-up', { ...credentials, password: 'Test-7a', name: 'Fixture' }))).status, 400);
  assert.equal((await auth.POST(post('/api/auth/sign-up', { ...credentials, name: 'Fixture' }))).status, 200);
  const signedIn = await auth.POST(post('/api/auth/sign-in', credentials));
  assert.equal(signedIn.status, 200);
  const cookie = signedIn.headers.getSetCookie()[0].split(';')[0];
  const registration = { requestedRole: 'VOLUNTEER', consent: true, noticeVersion: appConfig.noticeVersion, fields: {
    fullName: 'Fixture', mobile: '+12025550123',
    location: 'Fixture', district: 'Kozhikode',
  } };
  assert.equal((await uam.POST(post('/api/uam/register', { ...registration, requestedRole: 'ADMIN' }, cookie))).status, 400);
  assert.equal((await uam.POST(post('/api/uam/register', registration, cookie))).status, 200);
  const request = new Request(origin + '/api/uam/status', { headers: { Cookie: cookie } });
  const status = await (await uam.GET(request)).json();
  assert.equal(status.state, 'PENDING');
  assert.equal(status.emailVerified, false);
  assert.equal(status.mobileVerified, false);
  assert.equal(status.active, false);
  assert.equal((await uam.POST(post('/api/uam/approve', {}, cookie))).status, 403);
  assert.deepEqual(await (await signupPreview().uam.GET(request)).json(), { authenticated: false, signupPreview: true });
  process.env.UAM_APP_ORIGIN = 'https://access.example.test';
  assert.throws(signupPreview, /local UAM server/);
});
