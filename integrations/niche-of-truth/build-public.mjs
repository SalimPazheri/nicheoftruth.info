import { copyFile, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const target = resolve(root, 'dist');
await mkdir(target, { recursive: true });
const stage = await mkdtemp(join(target, 'public-'));
const local = process.argv.includes('--local');
const access = local ? 'http://localhost:5173' : process.env.UAM_PUBLIC_URL || (process.env.VERCEL ? '' : 'http://localhost:5173');
try {
  const url = new URL(access);
  if (url.href !== `${url.origin}/` || !['http:', 'https:'].includes(url.protocol) ||
    (url.protocol !== 'https:' && (process.env.VERCEL || url.hostname !== 'localhost'))) throw new Error('Invalid UAM_PUBLIC_URL');
  for (const name of ['index.html', 'feedback.html', 'script.js', 'styles.css',
    'assets/birth-1.mp4', 'assets/firstcry.mp3', 'assets/nicheoftruth-logo.png', 'assets/quran-malayalam-cover.jpg']) {
    if (name.startsWith('assets/')) await mkdir(join(stage, 'assets'), { recursive: true });
    await copyFile(join(root, name), join(stage, name));
  }
  await copyFile(join(root, 'integrations/niche-of-truth/responses-entry.html'), join(stage, 'responses.html'));
  await writeFile(join(stage, 'site-config.js'), `window.nicheAccessOrigin = ${JSON.stringify(url.origin)};\n`);
  await rm(join(target, 'website'), { recursive: true, force: true });
  await rename(stage, join(target, 'website'));
} catch (error) {
  await rm(stage, { recursive: true, force: true });
  throw error;
}
