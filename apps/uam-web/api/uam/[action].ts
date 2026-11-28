import { appConfig } from '../../../../integrations/niche-of-truth/config.ts';
import { uamEndpoint } from '../../../../packages/uam-neon/members.ts';

export const GET = uamEndpoint(appConfig);
export const POST = GET;
