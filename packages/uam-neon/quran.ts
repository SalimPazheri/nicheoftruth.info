import { z } from 'zod';
import { phone } from '../uam-contracts/index.ts';
// Keep the same Kerala district spelling as UAM. Other is not a distribution district.
export const quranDistricts: string[] = ['Thiruvananthapuram','Kollam','Pathanamthitta','Alappuzha','Kottayam','Idukki','Ernakulam','Thrissur','Palakkad','Malappuram','Kozhikode','Wayanad','Kannur','Kasaragod'];
const contact = z.string().transform(s => s.replace(/[\s()-]/g, '')).pipe(phone);
export const quranRegistration = z.strictObject({
  topic: z.string().regex(/^[a-z0-9_-]{1,40}$/).optional(),
  topicText: z.string().trim().min(1).max(200).optional(),
  fullName: z.string().trim().min(2).max(160), phone: contact,
  district: z.string().refine(s => quranDistricts.includes(s)), area: z.string().trim().min(1).max(150),
  address: z.string().trim().max(500).optional(), gender: z.enum(['Male','Female','Other','Prefer not to say']).optional(),
  forFriend: z.boolean(), requesterName: z.string().trim().min(2).max(160).optional(), requesterPhone: contact.optional(), consent: z.literal(true),
}).refine(d => (d.topic === 'others') === !!d.topicText, 'Specify your topic only for Others').refine(d => !d.forFriend || (!!d.requesterName && !!d.requesterPhone), 'Requester details required');
export const deliveryRegistration = z.strictObject({
  topic: z.string().regex(/^[a-z0-9_-]{1,40}$/).optional(),
  topicText: z.string().trim().min(1).max(200).optional(),
  fullName: z.string().trim().min(2).max(160), phone: contact,
  district:z.string().trim().min(1).max(100), state:z.string().trim().min(1).max(100), pin:z.string().regex(/^[1-9][0-9]{5}$/), translation:z.string().trim().min(1).max(60).regex(/^[^\r\n]+$/).refine(v=>v.toLowerCase()!=='other'),
  address: z.string().trim().min(1).max(500), gender: z.enum(['Male','Female','Other','Prefer not to say']).optional(),
  forFriend: z.boolean(), requesterName: z.string().trim().min(2).max(160).optional(), requesterPhone: contact.optional(), consent: z.literal(true),
}).refine(d => (d.topic === 'others') === !!d.topicText, 'Specify your topic only for Others').refine(d => !d.forFriend || (!!d.requesterName && !!d.requesterPhone), 'Requester details required');
export const quranRead = z.strictObject({ reference: z.string().trim().max(100).optional() });
