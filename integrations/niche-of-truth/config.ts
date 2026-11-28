import { z } from 'zod';
import { administrativePermissions, appScope, ordinaryRoles, phone, type AppConfig } from '../../packages/uam-contracts/index.ts';

const text = (limit: number) => z.string().trim().min(1).max(limit);
const registrationPhone = z.string().transform(value => value.replace(/[\s()-]/g, '')).pipe(phone);
export const districts = ['Thiruvananthapuram', 'Kollam', 'Pathanamthitta', 'Alappuzha', 'Kottayam', 'Idukki', 'Ernakulam', 'Thrissur', 'Palakkad', 'Malappuram', 'Kozhikode', 'Wayanad', 'Kannur', 'Kasaragod', 'Other'];
export const guideLanguages = ['en', 'hi', 'ml', 'ar'] as const;
export const guideIntentions = ['To learn', 'To embrace Islam', 'Need counseling', 'Need Quran copy', 'Other question'] as const;

export const appConfig: AppConfig = {
  key: 'niche-of-truth',
  name: 'Niche of Truth / Darul Aman Safe Home',
  noticeVersion: 'draft-v1',
  notice: 'We use your registration details to verify your contact information, review your request, and manage your access. Authorized reviewers can view details required for approval.',
  contactField: 'mobile',
  displayNameField: 'fullName',
  scopeField: 'district',
  requestableRoles: ordinaryRoles,
  scopes: [appScope, ...districts],
  permissions: [...administrativePermissions, 'feedback.read', 'guides.read', 'guides.manage'],
  fields: {
    fullName: { label: 'Full name', type: 'text', required: true, validate: text(160) },
    fatherName: { label: "Father's name", type: 'text', required: true, validate: text(160) },
    age: { label: 'Age', type: 'number', required: true, validate: z.number().int().min(0).max(130) },
    sex: { label: 'Sex', type: 'text', required: true, validate: text(80) },
    mobile: { label: 'Mobile number with country code', type: 'tel', required: true, validate: registrationPhone },
    whatsapp: { label: 'WhatsApp number with country code', type: 'tel', required: false, validate: registrationPhone },
    location: { label: 'Location', type: 'text', required: true, validate: text(160) },
    address: { label: 'Residential address', type: 'textarea', required: true, validate: text(500) },
    district: { label: 'District', type: 'text', required: true, validate: text(100) },
    state: { label: 'State', type: 'text', required: true, validate: text(100) },
    country: { label: 'Country', type: 'text', required: true, validate: text(100) },
  },
};
