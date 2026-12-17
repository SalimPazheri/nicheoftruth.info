import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { appConfig } from '../integrations/niche-of-truth/config.ts';
import { email, registrationSchema } from '../packages/uam-contracts/index.ts';
import { action, appOrigin, endpoint, guard, HttpError, input, json } from '../packages/uam-neon/http.ts';

const cookieName = '__Host-uam-signup-preview';
const credentials = { email, password: z.string().min(12).max(128) };
export const signupPreviewPort = 5273;

export function signupPreview() {
  if (process.env.VERCEL || process.env.VERCEL_ENV || appOrigin() !== `http://localhost:${signupPreviewPort}`) {
    throw new Error('Signup preview requires the local UAM server.');
  }

  const accounts = new Map<string, { name: string; salt: Buffer; hash: Buffer; registered: boolean; session?: string }>();
  const sessions = new Map<string, string>();
  const cookie = (value: string) => new Headers({ 'Set-Cookie': `${cookieName}=${value}; HttpOnly; Secure; SameSite=Strict; Path=/${value ? '' : '; Max-Age=0'}` });
  const session = (request: Request) => request.headers.get('cookie')?.split(';').map(value => value.trim())
    .find(value => value.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1) ?? '';

  const auth = endpoint(async request => {
    guard(request, 'POST');
    switch (action(request)) {
      case 'sign-up': {
        const data = await input(request, z.strictObject({ ...credentials, name: z.string().trim().min(1).max(160) }));
        if (accounts.has(data.email)) throw new HttpError(409, 'auth_request_failed');
        if (accounts.size >= 25) throw new HttpError(429, 'try_again_later');
        const salt = randomBytes(16);
        accounts.set(data.email, { name: data.name, salt, hash: scryptSync(data.password, salt, 32), registered: false });
        return json({ ok: true, signupPreview: true });
      }
      case 'sign-in': {
        const data = await input(request, z.strictObject({ email, password: z.string().min(1).max(128) }));
        const account = accounts.get(data.email);
        if (!account || !timingSafeEqual(account.hash, scryptSync(data.password, account.salt, 32))) throw new HttpError(401, 'preview_sign_in_failed');
        if (account.session) sessions.delete(account.session);
        account.session = randomBytes(32).toString('base64url');
        sessions.set(account.session, data.email);
        return json({ ok: true }, 200, cookie(account.session));
      }
      case 'sign-out':
        sessions.delete(session(request));
        return json({ ok: true }, 200, cookie(''));
      case 'forgot-password':
      case 'reset-password':
        throw new HttpError(501, 'preview_password_reset_unavailable');
      default:
        throw new HttpError(403, 'forbidden');
    }
  });

  const uam = endpoint(async request => {
    const route = action(request);
    guard(request, route === 'status' ? 'GET' : 'POST');
    const account = accounts.get(sessions.get(session(request)) ?? '');
    if (route === 'status' && !account) return json({ authenticated: false, signupPreview: true });
    if (!account) throw new HttpError(401, 'sign_in_required');
    if (route === 'status') return json({ name: account.name, email: sessions.get(session(request)), registered: account.registered, state: account.registered ? 'PENDING' : undefined,
      emailVerified: false, emailBound: false, mobileVerified: false, active: false, permissions: [], stepUp: false, signupPreview: true });
    if (route !== 'register') throw new HttpError(403, 'forbidden');
    await input(request, registrationSchema(appConfig));
    account.registered = true;
    return json({ ok: true });
  });
  return { auth: { POST: auth }, uam: { GET: uam, POST: uam } };
}
