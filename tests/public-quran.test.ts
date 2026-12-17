import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uamEndpoint } from '../packages/uam-neon/members.ts';
import { appConfig } from '../integrations/niche-of-truth/config.ts';
import { quranRegistration } from '../packages/uam-neon/quran.ts';

test('public Quran intake accepts consent and rejects role or stock injection', () => {
  const valid = {fullName:'Synthetic Public Recipient',phone:'+919876543210',district:'Wayanad',area:'Test area',forFriend:false,consent:true};
  assert.equal(quranRegistration.safeParse(valid).success,true);
  for (const extra of [{consent:false},{role:'SUPER_ADMIN'},{stockistId:'x'},{status:'DELIVERED'},{district:'Other'},{forFriend:true}]) {
    assert.equal(quranRegistration.safeParse({...valid,...extra}).success,false);
  }
});

test('public Quran endpoint rejects cross-origin and remains disabled outside the local pilot', async () => {
  const previous = {...process.env};
  try {
    process.env.UAM_APP_ORIGIN='http://localhost:5173';
    delete process.env.VERCEL; delete process.env.VERCEL_ENV;
    process.env.UAM_DEV_DISABLE_OTP='0';
    const endpoint = uamEndpoint(appConfig);
    const request = (origin:string) => new Request('http://localhost:5173/api/uam/public-quran-register',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{}'});
    assert.equal((await endpoint(request('https://example.org'))).status,403);
    assert.equal((await endpoint(request('http://localhost:5173'))).status,503);
  } finally {
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env,previous);
  }
});
