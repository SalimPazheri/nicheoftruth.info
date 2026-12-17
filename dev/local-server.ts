import { spawn } from 'node:child_process';
import { createReadStream, existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const services = {
  access: { port: 5173, directory: 'apps/uam-web/dist' },
  website: { port: 4173, directory: 'dist/website' },
} as const;
type Service = keyof typeof services;
type Handler = (request: Request) => Promise<Response>;

const media: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
};

async function writeAsset(request: IncomingMessage, response: ServerResponse, directory: string, pathname: string) {
  if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405).end(); return; }
  const path = resolve(directory, '.' + (pathname === '/' ? '/index.html' : pathname));
  if (!path.startsWith(directory + sep) || !Object.hasOwn(media, extname(path))) { response.writeHead(404).end(); return; }
  const file = await stat(path).catch(() => undefined);
  if (!file?.isFile()) { response.writeHead(404).end(); return; }
  response.setHeader('Content-Type', media[extname(path)]);
  response.setHeader('Accept-Ranges', 'bytes');
  response.setHeader('Cache-Control', 'no-store');
  const range = request.headers.range;
  let start = 0;
  let end = file.size - 1;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match?.[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(Number(match[2]), end);
    } else if (match?.[2]) start = Math.max(0, file.size - Number(match[2]));
    if (!match || (!match[1] && !match[2]) || start > end) {
      response.writeHead(416, { 'Content-Range': `bytes */${file.size}` }).end();
      return;
    }
    response.setHeader('Content-Range', `bytes ${start}-${end}/${file.size}`);
    response.statusCode = 206;
  }
  response.setHeader('Content-Length', Math.max(0, end - start + 1));
  if (request.method === 'HEAD' || file.size === 0) { response.end(); return; }
  const stream = createReadStream(path, { start, end });
  stream.on('error', () => response.destroy());
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}

async function serve(service: Service, preview: boolean) {
  if (preview && service !== 'access') throw new Error('Signup preview serves only UAM.');
  const signup = preview ? await import('./signup-preview.ts') : undefined;
  const location = { ...services[service], port: signup?.signupPreviewPort ?? services[service].port };
  const origin = `http://localhost:${location.port}`;
  const directory = resolve(root, location.directory);
  const envFile = resolve(root, `.env.${service}.local`);
  if (!preview && existsSync(envFile)) process.loadEnvFile(envFile);
  process.env.UAM_APP_ORIGIN = origin;
  process.env.UAM_LOCAL_OTP_MODE = service === 'access' && !preview ? '1' : '0';

  const routes: Record<string, Partial<Record<'GET' | 'POST', Handler>>> = signup
    ? signup.signupPreview()
    : service === 'website'
    ? { public: await import('../api/public/[action].ts') }
    : {
      auth: await import('../apps/uam-web/api/auth/[action].ts'),
      uam: await import('../apps/uam-web/api/uam/[action].ts'),
      site: await import('../apps/uam-web/api/site/[action].ts'),
    };

  const server = createServer(async (request, response) => {
    if (request.headers.host !== new URL(origin).host) { response.writeHead(421).end(); return; }
    try {
      const path = new URL(request.url ?? '/', origin);
      if (path.origin !== origin) { response.writeHead(400).end(); return; }
      if (path.pathname.startsWith('/api/')) {
        const match = /^\/api\/([a-z]+)\/[a-z-]+$/.exec(path.pathname);
        const group = match && Object.hasOwn(routes, match[1]) ? routes[match[1]] : undefined;
        if (!group) { response.writeHead(404).end(); return; }
        const method = request.method;
        const handler = method === 'GET' || method === 'POST' ? group[method] : undefined;
        if (!handler) { response.writeHead(405).end(); return; }
        const headers = new Headers();
        for (const [key, value] of Object.entries(request.headers)) {
          if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
        }
        const options: RequestInit & { duplex?: 'half' } = { method, headers };
        if (method === 'POST') { options.body = Readable.toWeb(request) as ReadableStream<Uint8Array>; options.duplex = 'half'; }
        const result = await handler(new Request(path, options));
        for (const [key, value] of result.headers) if (key !== 'set-cookie') response.setHeader(key, value);
        if (result.headers.getSetCookie().length) response.setHeader('Set-Cookie', result.headers.getSetCookie());
        response.statusCode = result.status;
        response.end(result.body ? Buffer.from(await result.arrayBuffer()) : undefined);
        return;
      }
      await writeAsset(request, response, directory, path.pathname);
    } catch {
      if (response.headersSent) response.destroy();
      else response.writeHead(500).end();
    }
  });
  server.listen(location.port, 'localhost', () => console.log(`${service}: ${origin}`));
  function stop() { server.close(); server.closeAllConnections(); }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

const selected = process.argv[2];
const preview = process.argv.includes('--signup-preview');
if (process.env.VERCEL || process.env.VERCEL_ENV) throw new Error('The local server is available only outside Vercel.');
if (selected === 'access' || selected === 'website') {
  await serve(selected, preview);
} else if (selected === undefined) {
  const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(?:DATABASE_URL$|UAM_|NEON_|SMS_|EMAIL_|RATE_LIMIT_HMAC_KEY$|INVITE_TOKEN_HMAC_KEY$|VERCEL)/i.test(key)));
  const children = Object.keys(services).map(service => spawn(process.execPath, [fileURLToPath(import.meta.url), service], {
    cwd: root, env: environment, stdio: 'inherit',
  }));
  function stop() { for (const child of children) if (child.exitCode === null) child.kill(); }
  for (const child of children) child.once('exit', code => { process.exitCode = code ?? 0; stop(); });
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
} else throw new Error('Unknown local service.');
