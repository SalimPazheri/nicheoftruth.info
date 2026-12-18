import { hostedPilot } from '../uam-core/policy.ts';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { required } from './db.ts';

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function appOrigin() {
  const url = new URL(required('UAM_APP_ORIGIN'));
  if (url.origin !== url.href.slice(0, -1) || !['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid app origin');
  if (url.protocol !== 'https:' && (process.env.VERCEL || !['localhost', '127.0.0.1'].includes(url.hostname))) throw new Error('HTTPS required');
  return url.origin;
}

export function guard(request: Request, method: 'GET' | 'POST') {
  if (request.method !== method) throw new HttpError(405, 'method_not_allowed');
  if (method === 'GET') return;
  if (request.headers.get('origin') !== appOrigin()) throw new HttpError(403, 'invalid_origin');
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new HttpError(415, 'expected_json');
}

export async function input<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'invalid_input');
  let size = 0;
  const chunks: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 16_384) {
      await reader.cancel();
      throw new HttpError(413, 'request_too_large');
    }
    chunks.push(value);
  }
  let json: unknown;
  try { json = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError(400, 'invalid_input'); }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new HttpError(400, 'invalid_input');
  return parsed.data;
}

export function json(data: unknown, status = 200, headers = new Headers()) {
  headers.set('Cache-Control', 'private, no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return Response.json(data, { status, headers });
}

export function endpoint(handler: (request: Request, trace: string) => Promise<Response>) {
  return async (request: Request) => {
    const trace = randomUUID();
    try {
      if (process.env.VERCEL || process.env.VERCEL_ENV || process.env.NQT_PILOT_CODE) {
        if (!hostedPilot() || new URL(request.url).origin !== appOrigin())
          throw new HttpError(503,'pilot_configuration_required');

        const code = request.headers.get('x-nqt-pilot') ?? '';

        if (!/^[a-f0-9]{32}$/.test(code) ||
            !timingSafeEqual(Buffer.from(code),Buffer.from(required('NQT_PILOT_CODE'))))
          throw new HttpError(403,'pilot_code_required');

        const path = new URL(request.url).pathname;

        if (!new RegExp('^/api/(auth/(sign-in|sign-out)|uam/(status|public-quran-register|quran-(operations|register|summary|requests|pending)|event-distribution|street-dawa))$').test(path))
          throw new HttpError(403,'pilot_restricted');
      }
      return await handler(request, trace);
    }
    catch (error) {
      if (error instanceof HttpError) return json({ error: error.code, trace }, error.status);
      console.error('uam_request_failed', { trace });
      return json({ error: 'service_unavailable', trace }, 503);
    }
  };
}

export function action(request: Request) {
  return new URL(request.url).pathname.split('/').filter(Boolean).at(-1);
}

export function networkKey(request: Request) {
  return request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim().slice(0, 100) || 'local';
}

export function assertReady(noticeVersion: string) {
  if (process.env.VERCEL_ENV === 'production' && noticeVersion.startsWith('draft')) throw new HttpError(503, 'app_unavailable');
}
