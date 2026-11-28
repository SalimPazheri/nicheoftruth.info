import { appScope, type Role, type State } from '../uam-contracts/index.ts';

export type Access = {
  state: State;
  role: Role | null;
  scope: string;
  approved: boolean;
  emailVerified: boolean;
  mobileVerified: boolean;
  permissions: readonly string[];
};

export function privileged(role: Role | null) {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function active(access: Access) {
  return access.state === 'ACTIVE' && access.approved && access.emailVerified && access.mobileVerified && !!access.role;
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
