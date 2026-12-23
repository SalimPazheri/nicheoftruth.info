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
export const quranRead = z.strictObject({
  recipientName:z.string().trim().max(160).optional(),
  reference:z.string().trim().max(100).optional(),
  status:z.enum(['ALL','PENDING','SUBMITTED','NO_STOCK','ASSIGNED','CONTACTED','AWAITING_COLLECTION','POSTED','DELIVERED','COLLECTED','CANCELLED']).optional(),
  sort:z.enum(['SUBMITTED','ASSIGNED','NEWEST','OLDEST']).optional(),
  page:z.number().int().min(0).max(100000).optional(),
});

// Fixed SQL with bound parameters. Apply status and ordering before the page limit.
export const requestWindow = `
  AND ($8::text='' OR strpos(lower(r.full_name),lower($8))>0)
  AND ($5::text='ALL' OR q.status::text=$5 OR
       ($5='PENDING' AND q.status IN ('SUBMITTED','NO_STOCK','ASSIGNED','CONTACTED','AWAITING_COLLECTION')))
  ORDER BY CASE WHEN $6::text IN ('SUBMITTED','ASSIGNED') AND q.status::text=$6 THEN 0 ELSE 1 END,
    CASE WHEN $6='OLDEST' THEN q.created_at END ASC, q.created_at DESC, q.id
  LIMIT 101 OFFSET $7::int`;

// STOCKIST remains the inventory source. A postal handover closes the reservation
// but is not proof that the addressee received the parcel.
export const postalNote='NQT: postal dispatch';
export const requestLedger=`(
 SELECT x.id,x.public_reference,x.created_at,x.recipient_id,
   CASE WHEN m.request_id IS NOT NULL THEN 'POSTED' ELSE x.status::text END AS status,
   CASE WHEN m.request_id IS NOT NULL THEN 'BY_POST' ELSE x.method::text END AS method
 FROM public.quran_requests x
 LEFT JOIN (SELECT DISTINCT request_id FROM public.inventory_movements
            WHERE kind='HANDOVER' AND note='${postalNote}') m ON m.request_id=x.id
) q`;
