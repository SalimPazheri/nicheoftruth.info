import { revokeAlerts } from './alerts.ts';
import { z } from 'zod';
import { code, email } from '../uam-contracts/index.ts';
import { action, appOrigin, endpoint, guard, HttpError, input, json, networkKey } from './http.ts';
import { allowRate, database, required } from './db.ts';

const sessionSchema = z.object({
  user: z.object({ id: z.string().min(1).max(256), email, name: z.string().trim().max(160).optional(), emailVerified: z.boolean() }),
  session: z.object({ expiresAt:z.string().optional(), id: z.string().min(1).max(256), userId: z.string().min(1).max(256) }),
});
const newPassword = z.string().min(12).max(128);
const upstreamSession = '__Secure-neon-auth.session_token';
const hostSession = '__Host-uam-neon-session';
const authRoutes = {
  'sign-in': { path: 'sign-in/email', schema: z.strictObject({ email, password: z.string().min(1).max(128) }) },
  'sign-up': { path: 'sign-up/email', schema: z.strictObject({ email, name: z.string().trim().min(1).max(160), password: z.string().min(8).max(128) }) },
  'sign-out': { path: 'sign-out', schema: z.strictObject({}) },
  'forgot-password': { path: 'request-password-reset', schema: z.strictObject({ email }) },
  'reset-password': { path: 'reset-password', schema: z.strictObject({ token: z.string().min(1).max(1024), newPassword }) },
  'resend-email': { path: 'send-verification-email', schema: z.strictObject({ email }) },
  'send-email-code': { path: 'email-otp/send-verification-otp', schema: z.strictObject({ email }) },
  'verify-email-code': { path: 'email-otp/verify-email', schema: z.strictObject({ email, otp: code }) },
} as const;

function authBase() {
  const url = new URL(required('NEON_AUTH_BASE_URL'));
  if (url.protocol !== 'https:' || url.search || url.hash || url.username || url.password) throw new Error('Invalid Auth upstream');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}

function incomingSession(request: Request) {
  const cookies = request.headers.get('cookie')?.split(';').map(value => value.trim())
    .filter(value => value.startsWith(`${hostSession}=`));
  return cookies?.length === 1 && cookies[0].length > hostSession.length + 1
    ? `${upstreamSession}${cookies[0].slice(hostSession.length)}` : undefined;
}

async function authCall(request: Request, path: string, body?: object, session = incomingSession(request)) {
  const headers = new Headers({ Accept: 'application/json', Origin: appOrigin() });
  if (session) headers.set('Cookie', session);
  if (body) headers.set('Content-Type', 'application/json');
  return fetch(new URL(path, authBase()), {
    method: body ? 'POST' : 'GET', headers, body: body && JSON.stringify(body),
    cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(6500),
  });
}

export async function identity(request: Request) {
  const session = incomingSession(request);
  if (!session) throw new HttpError(401, 'sign_in_required');
  const result = await authCall(request, 'get-session', undefined, session);
  if (result.status === 401) throw new HttpError(401, 'sign_in_required');
  if (!result.ok) throw new HttpError(503, 'auth_unavailable');
  const value: unknown = await result.json();
  if (!value) throw new HttpError(401, 'sign_in_required');
  const parsed = sessionSchema.safeParse(value);
  if (!parsed.success || parsed.data.user.id !== parsed.data.session.userId) throw new HttpError(503, 'auth_unavailable');
  return { ...parsed.data.user, issuer: authBase().href, sessionId: parsed.data.session.id, ...(parsed.data.session.expiresAt ? {expiresAt:parsed.data.session.expiresAt} : {}) };
}

export type Identity = Awaited<ReturnType<typeof identity>>;

export const authEndpoint = endpoint(async request => {
  guard(request, 'POST');
  const name = action(request);
  if (!name || !Object.hasOwn(authRoutes, name)) throw new HttpError(404, 'not_found');
  const route = authRoutes[name as keyof typeof authRoutes];
  const body = await input(request, route.schema as z.ZodType<Record<string, string>>);
  if (name !== 'sign-out') {
    const networkAllowed = await allowRate(database(), `auth:${name}:network:${networkKey(request)}`, 600, 40);
    const addressAllowed = !body.email || await allowRate(database(), `auth:${name}:email:${body.email}`, 600, 10);
    if (!networkAllowed || !addressAllowed) throw new HttpError(429, 'try_again_later');
  }
  if (name === 'sign-in' || name === 'sign-up' || name === 'resend-email') body.callbackURL = `${appOrigin()}/`;
  if (name === 'forgot-password') body.redirectTo = `${appOrigin()}/?reset=1`;
  if (name === 'send-email-code') body.type = 'email-verification';
  if(name==='sign-out') {
    try { await revokeAlerts((await identity(request)).sessionId); } catch { /* allow logout even after expiry */ }
  }
  const result = await authCall(request, route.path, body);
  if (result.status >= 500 || (result.status >= 300 && result.status < 400)) throw new HttpError(503, 'auth_unavailable');
  if (result.status === 429) throw new HttpError(429, 'try_again_later');
  if (result.status === 404 && (name === 'send-email-code' || name === 'verify-email-code')) throw new HttpError(503, 'email_code_unavailable');
  if (name === 'forgot-password' || name === 'resend-email') return json({ ok: true });
  if (name === 'verify-email-code' && !result.ok) throw new HttpError(400, 'invalid_code');
  if (!result.ok) throw new HttpError(name === 'sign-in' ? 401 : 400, name === 'sign-in' ? 'sign_in_failed' : 'auth_request_failed');
  const headers = new Headers();
  for (const cookie of result.headers.getSetCookie()) {
    if (!cookie.startsWith(`${upstreamSession}=`)) continue;
    if (!/;\s*HttpOnly(?:;|$)/i.test(cookie) || !/;\s*Secure(?:;|$)/i.test(cookie)) continue;
    const values = cookie.slice(upstreamSession.length).split(';');
    const attributes = values.slice(1).filter(value => /^\s*(?:max-age|expires)=/i.test(value));
    headers.append('Set-Cookie', [`${hostSession}${values[0]}`, 'Path=/', 'Secure', 'HttpOnly', 'SameSite=Lax', ...attributes].join('; '));
  }
  if (name === 'sign-in' && !headers.has('Set-Cookie')) throw new HttpError(503, 'auth_unavailable');
  if (name === 'sign-out') headers.set('Set-Cookie', `${hostSession}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`);
  return json({ ok: true }, 200, headers);
});
