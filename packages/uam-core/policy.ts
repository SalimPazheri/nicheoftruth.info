import { appScope, type Role, type State } from '../uam-contracts/index.ts';

export type Access = {
  state: State;
  role: Role | null;
  scope: string;
  approved: boolean;
  emailVerified: boolean;
  emailBound?: boolean;
  mobileVerified: boolean;
  permissions: readonly string[];
};

// Development-only opt-in, confined to the selected Neon branch and local server.
export function localOtpOptional() {
  if (process.env.UAM_LOCAL_OTP_MODE !== '1' || process.env.UAM_DEV_DISABLE_OTP !== '1' || process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV === 'production' || process.env.UAM_APP_ORIGIN !== 'http://localhost:5173') return false;
  return developmentBranch();
}

export function hostedPilot() {
  return process.env.VERCEL_ENV === 'production'
    && process.env.VERCEL === '1'
    && process.env.UAM_APP_ORIGIN === 'https://freequran.nicheoftruth.info'
    && /^[a-f0-9]{32}$/.test(process.env.NQT_PILOT_CODE ?? '')
    && developmentBranch();
}

function developmentBranch() {
  try {
    const db = new URL(process.env.DATABASE_URL ?? '');
    const auth = new URL(process.env.NEON_AUTH_BASE_URL ?? '');
    return db.pathname === '/neondb' && ['ep-mute-band-beklilbq.c-9.us-east-2.aws.neon.tech','ep-mute-band-beklilbq-pooler.c-9.us-east-2.aws.neon.tech'].includes(db.hostname) && auth.hostname === 'ep-mute-band-beklilbq.neonauth.c-9.us-east-2.aws.neon.tech';
  } catch { return false; }
}

export function privileged(role: Role | null) {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function active(access: Access) {
  return access.state === 'ACTIVE' && access.approved && access.emailBound !== false && ((access.emailVerified && (access.mobileVerified || (hostedPilot() && access.emailBound === true))) || localOtpOptional()) && !!access.role;
}

export function permits(access: Access, permission: string, scope: string) {
  return active(access) && (access.role === 'SUPER_ADMIN' || (
    (access.scope === appScope || access.scope === scope) && access.permissions.includes(permission)
  ));
}

export function canManage(actor: Access, permission: string, scope: string, targetRole: Role | null) {
  return permits(actor, permission, scope) && (
    actor.role === 'SUPER_ADMIN' || (actor.role === 'ADMIN' && !privileged(targetRole))
  );
}
