import { z } from 'zod';

export const roles = ['SUPER_ADMIN', 'ADMIN', 'EXECUTIVE', 'VOLUNTEER', 'WELL_WISHER'] as const;
export const ordinaryRoles = ['EXECUTIVE', 'VOLUNTEER', 'WELL_WISHER'] as const;
export const role = z.enum(roles);
export type Role = z.infer<typeof role>;
export const states = ['PENDING', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED', 'REJECTED'] as const;
export type State = typeof states[number];
export const email = z.email().max(254).transform(value => value.toLowerCase());
export const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);
export const uuid = z.uuid();
export const code = z.string().regex(/^\d{4,10}$/);
export const appScope = '*';

export const administrativePermissions = ['users.list', 'users.profile.read', 'users.approve', 'users.invite', 'users.lifecycle', 'users.assign'] as const;
export type Field = {
  label: string;
  type: 'text' | 'number' | 'tel' | 'textarea';
  required: boolean;
  validate: z.ZodType<string | number>;
};
export type AppConfig = {
  key: string;
  name: string;
  noticeVersion: string;
  notice: string;
  fields: Record<string, Field>;
  contactField: string;
  displayNameField: string;
  scopeField?: string;
  requestableRoles: readonly typeof ordinaryRoles[number][];
  permissions: readonly string[];
  scopes: readonly string[];
};

export function registrationSchema(config: AppConfig) {
  return z.strictObject({
    fields: z.strictObject(Object.fromEntries(Object.entries(config.fields).map(([key, field]) => [
      key, field.required ? field.validate : field.validate.optional(),
    ]))),
    requestedRole: z.enum(ordinaryRoles).refine(value => config.requestableRoles.includes(value)),
    noticeVersion: z.literal(config.noticeVersion), consent: z.literal(true),
    locale: z.enum(['en', 'hi', 'ml', 'ar']).default('en'),
  });
}
