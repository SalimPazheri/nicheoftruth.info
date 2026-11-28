import { authEndpoint } from '../../../../packages/uam-neon/auth.ts';
import { appConfig } from '../../../../integrations/niche-of-truth/config.ts';
import { assertReady, endpoint } from '../../../../packages/uam-neon/http.ts';

export const POST = endpoint(async request => {
  assertReady(appConfig.noticeVersion);
  return authEndpoint(request);
});
