import { z } from "zod";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { Pool } from "pg";
import webpush from "web-push";
import { waitUntil } from "@vercel/functions";
const permissionKeys = [
	{
		"name": "User Management",
		"planned": false,
		"items": [
			{
				"key": "users.list",
				"label": "View registered users"
			},
			{
				"key": "users.profile.read",
				"label": "View user profiles"
			},
			{
				"key": "users.approve",
				"label": "Approve / reject access requests"
			},
			{
				"key": "users.invite",
				"label": "Invite users"
			},
			{
				"key": "users.lifecycle",
				"label": "Suspend / reactivate users"
			},
			{
				"key": "users.assign",
				"label": "Assign roles and scope"
			}
		]
	},
	{
		"name": "Feedback & Guides",
		"planned": false,
		"items": [
			{
				"key": "feedback.read",
				"label": "View feedback"
			},
			{
				"key": "guides.read",
				"label": "View guides"
			},
			{
				"key": "guides.manage",
				"label": "Manage guides"
			}
		]
	},
	{
		"name": "Quran Distribution",
		"planned": true,
		"items": [
			{
				"key": "Q01",
				"label": "Dashboard"
			},
			{
				"key": "Q02",
				"label": "View requests"
			},
			{
				"key": "Q03",
				"label": "Register requests"
			},
			{
				"key": "Q04",
				"label": "Edit requests"
			},
			{
				"key": "Q05",
				"label": "Assign to stockists"
			},
			{
				"key": "Q06",
				"label": "Assign to volunteers"
			},
			{
				"key": "Q07",
				"label": "Confirm delivery"
			},
			{
				"key": "Q08",
				"label": "Cancel / reassign"
			},
			{
				"key": "Q09",
				"label": "Pending deliveries"
			},
			{
				"key": "Q10",
				"label": "Completed deliveries"
			},
			{
				"key": "Q11",
				"label": "Contact recipients"
			},
			{
				"key": "Q12",
				"label": "Distribution reports"
			}
		]
	},
	{
		"name": "Stock & Inventory",
		"planned": true,
		"items": [
			{
				"key": "S01",
				"label": "Dashboard"
			},
			{
				"key": "S02",
				"label": "View stock"
			},
			{
				"key": "S03",
				"label": "Manage stockists"
			},
			{
				"key": "S04",
				"label": "Appoint prime stockists"
			},
			{
				"key": "S05",
				"label": "Receive stock"
			},
			{
				"key": "S06",
				"label": "Allocate stock"
			},
			{
				"key": "S07",
				"label": "Transfer stock"
			},
			{
				"key": "S08",
				"label": "Request replenishment"
			},
			{
				"key": "S09",
				"label": "Approve replenishment"
			},
			{
				"key": "S10",
				"label": "Confirm stock receipt"
			},
			{
				"key": "S11",
				"label": "Stock adjustment"
			},
			{
				"key": "S12",
				"label": "Movement history"
			},
			{
				"key": "S13",
				"label": "Stock reports"
			}
		]
	},
	{
		"name": "Street Dawa",
		"planned": true,
		"items": [
			{
				"key": "D01",
				"label": "Dashboard"
			},
			{
				"key": "D02",
				"label": "Create events"
			},
			{
				"key": "D03",
				"label": "Edit events"
			},
			{
				"key": "D04",
				"label": "Activate / close events"
			},
			{
				"key": "D05",
				"label": "Assign volunteers"
			},
			{
				"key": "D06",
				"label": "Allocate stock"
			},
			{
				"key": "D07",
				"label": "Request additional stock"
			},
			{
				"key": "D08",
				"label": "Register recipients"
			},
			{
				"key": "D09",
				"label": "Confirm distribution"
			},
			{
				"key": "D10",
				"label": "Return unused stock"
			},
			{
				"key": "D11",
				"label": "Event reports"
			}
		]
	},
	{
		"name": "Darul Aman",
		"planned": true,
		"items": [
			{
				"key": "H01",
				"label": "Dashboard"
			},
			{
				"key": "H02",
				"label": "Register beneficiaries"
			},
			{
				"key": "H03",
				"label": "Manage beneficiaries"
			},
			{
				"key": "H04",
				"label": "Admission requests"
			},
			{
				"key": "H05",
				"label": "Admission approval"
			},
			{
				"key": "H06",
				"label": "Daily activities"
			},
			{
				"key": "H07",
				"label": "Visitor management"
			},
			{
				"key": "H08",
				"label": "Staff management"
			},
			{
				"key": "H09",
				"label": "Volunteer assignment"
			},
			{
				"key": "H10",
				"label": "Requirements and supplies"
			},
			{
				"key": "H11",
				"label": "Maintenance"
			},
			{
				"key": "H12",
				"label": "Reports"
			}
		]
	},
	{
		"name": "Activities & Events",
		"planned": true,
		"items": [
			{
				"key": "A01",
				"label": "View activities"
			},
			{
				"key": "A02",
				"label": "Create activities"
			},
			{
				"key": "A03",
				"label": "Edit activities"
			},
			{
				"key": "A04",
				"label": "Assign volunteers"
			},
			{
				"key": "A05",
				"label": "Register participants"
			},
			{
				"key": "A06",
				"label": "Record attendance"
			},
			{
				"key": "A07",
				"label": "Submit reports"
			},
			{
				"key": "A08",
				"label": "Activity history"
			}
		]
	},
	{
		"name": "Donations & Sponsorships",
		"planned": true,
		"items": [
			{
				"key": "F01",
				"label": "Dashboard"
			},
			{
				"key": "F02",
				"label": "View projects"
			},
			{
				"key": "F03",
				"label": "Create projects"
			},
			{
				"key": "F04",
				"label": "Register donations"
			},
			{
				"key": "F05",
				"label": "Verify donations"
			},
			{
				"key": "F06",
				"label": "Issue acknowledgements"
			},
			{
				"key": "F07",
				"label": "Own contributions"
			},
			{
				"key": "F08",
				"label": "Financial reports"
			}
		]
	},
	{
		"name": "Reports & Administration",
		"planned": true,
		"items": [
			{
				"key": "R01",
				"label": "Consolidated dashboard"
			},
			{
				"key": "R02",
				"label": "User reports"
			},
			{
				"key": "R03",
				"label": "Distribution reports"
			},
			{
				"key": "R04",
				"label": "Inventory reports"
			},
			{
				"key": "R05",
				"label": "Activity reports"
			},
			{
				"key": "R06",
				"label": "Export Excel / PDF"
			},
			{
				"key": "R07",
				"label": "Operational audit logs"
			},
			{
				"key": "R10",
				"label": "Master data"
			}
		]
	}
].flatMap((group) => group.items.map((item) => item.key));
[...permissionKeys];
// packages/uam-contracts/index.ts
const roles = [
	"SUPER_ADMIN",
	"ADMIN",
	"EXECUTIVE",
	"VOLUNTEER",
	"WELL_WISHER"
];
const ordinaryRoles = [
	"EXECUTIVE",
	"VOLUNTEER",
	"WELL_WISHER"
];
const role = z.enum(roles);
const email = z.email().max(254).transform((value) => value.toLowerCase());
const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);
const uuid = z.uuid();
const code = z.string().regex(/^\d{4,10}$/);
function registrationSchema(config) {
	return z.strictObject({
		fields: z.strictObject(Object.fromEntries(Object.entries(config.fields).map(([key, field]) => [key, field.required ? field.validate : field.validate.optional()]))),
		requestedRole: z.enum(ordinaryRoles).refine((value) => config.requestableRoles.includes(value)),
		noticeVersion: z.literal(config.noticeVersion),
		consent: z.literal(true),
		locale: z.enum([
			"en",
			"hi",
			"ml",
			"ar"
		]).default("en")
	});
}
// integrations/niche-of-truth/config.ts
const text$2 = (limit) => z.string().trim().min(1).max(limit);
const registrationPhone = z.string().transform((value) => value.replace(/[\s()-]/g, "")).pipe(phone);
const districts = [
	"Thiruvananthapuram",
	"Kollam",
	"Pathanamthitta",
	"Alappuzha",
	"Kottayam",
	"Idukki",
	"Ernakulam",
	"Thrissur",
	"Palakkad",
	"Malappuram",
	"Kozhikode",
	"Wayanad",
	"Kannur",
	"Kasaragod",
	"Other"
];
const appConfig = {
	key: "niche-of-truth",
	name: "Niche of Truth / Darul Aman Safe Home",
	noticeVersion: "nqt-pilot-v1",
	notice: "Restricted pilot. Use fictional recipient data only. Authorized staff can review requests, deliveries and activity logs. We use your registration details to verify your contact information, review your request, and manage your access. Authorized reviewers can view details required for approval.",
	contactField: "mobile",
	displayNameField: "fullName",
	scopeField: "district",
	requestableRoles: ordinaryRoles,
	scopes: ["*", ...districts],
	permissions: permissionKeys,
	fields: {
		fullName: {
			label: "Full name",
			type: "text",
			required: true,
			validate: text$2(160)
		},
		mobile: {
			label: "Mobile number with country code",
			type: "tel",
			required: true,
			validate: registrationPhone
		},
		whatsapp: {
			label: "WhatsApp number with country code",
			type: "tel",
			required: false,
			validate: registrationPhone
		},
		location: {
			label: "Location",
			type: "text",
			required: true,
			validate: text$2(160)
		},
		district: {
			label: "District",
			type: "text",
			required: true,
			validate: z.enum(districts)
		}
	}
};
// packages/uam-core/policy.ts
function localOtpOptional() {
	if (process.env.UAM_LOCAL_OTP_MODE !== "1" || process.env.UAM_DEV_DISABLE_OTP !== "1" || process.env.VERCEL || process.env.VERCEL_ENV || process.env.NODE_ENV === "production" || process.env.UAM_APP_ORIGIN !== "http://localhost:5173") return false;
	return developmentBranch();
}
function hostedPilot() {
	return process.env.VERCEL_ENV === "production" && process.env.VERCEL === "1" && process.env.UAM_APP_ORIGIN === "https://freequran.nicheoftruth.info" && developmentBranch();
}
function developmentBranch() {
	try {
		const db = new URL(process.env.DATABASE_URL ?? "");
		const auth = new URL(process.env.NEON_AUTH_BASE_URL ?? "");
		return db.pathname === "/neondb" && ["ep-mute-band-beklilbq.c-9.us-east-2.aws.neon.tech", "ep-mute-band-beklilbq-pooler.c-9.us-east-2.aws.neon.tech"].includes(db.hostname) && auth.hostname === "ep-mute-band-beklilbq.neonauth.c-9.us-east-2.aws.neon.tech";
	} catch {
		return false;
	}
}
function privileged(role) {
	return role === "SUPER_ADMIN" || role === "ADMIN";
}
function active(access) {
	return access.state === "ACTIVE" && access.approved && access.emailBound !== false && (access.emailVerified && (access.mobileVerified || hostedPilot() && access.emailBound === true) || localOtpOptional()) && !!access.role;
}
function permits(access, permission, scope) {
	return active(access) && (access.role === "SUPER_ADMIN" || (access.scope === "*" || access.scope === scope) && access.permissions.includes(permission));
}
function canManage(actor, permission, scope, targetRole) {
	return permits(actor, permission, scope) && (actor.role === "SUPER_ADMIN" || actor.role === "ADMIN" && !privileged(targetRole));
}
// packages/uam-neon/quran.ts
const quranDistricts = [
	"Thiruvananthapuram",
	"Kollam",
	"Pathanamthitta",
	"Alappuzha",
	"Kottayam",
	"Idukki",
	"Ernakulam",
	"Thrissur",
	"Palakkad",
	"Malappuram",
	"Kozhikode",
	"Wayanad",
	"Kannur",
	"Kasaragod"
];
const contact = z.string().transform((s) => s.replace(/[\s()-]/g, "")).pipe(phone);
const quranRegistration = z.strictObject({
	topic: z.string().regex(/^[a-z0-9_-]{1,40}$/).optional(),
	topicText: z.string().trim().min(1).max(200).optional(),
	fullName: z.string().trim().min(2).max(160),
	phone: contact,
	district: z.string().refine((s) => quranDistricts.includes(s)),
	area: z.string().trim().min(1).max(150),
	address: z.string().trim().max(500).optional(),
	gender: z.enum([
		"Male",
		"Female",
		"Other",
		"Prefer not to say"
	]).optional(),
	forFriend: z.boolean(),
	requesterName: z.string().trim().min(2).max(160).optional(),
	requesterPhone: contact.optional(),
	consent: z.literal(true)
}).refine((d) => d.topic === "others" === !!d.topicText, "Specify your topic only for Others").refine((d) => !d.forFriend || !!d.requesterName && !!d.requesterPhone, "Requester details required");
const deliveryRegistration = z.strictObject({
	topic: z.string().regex(/^[a-z0-9_-]{1,40}$/).optional(),
	topicText: z.string().trim().min(1).max(200).optional(),
	fullName: z.string().trim().min(2).max(160),
	phone: contact,
	district: z.string().trim().min(1).max(100),
	state: z.string().trim().min(1).max(100),
	pin: z.string().regex(/^[1-9][0-9]{5}$/),
	translation: z.string().trim().min(1).max(60).regex(/^[^\r\n]+$/).refine((v) => v.toLowerCase() !== "other"),
	address: z.string().trim().min(1).max(500),
	gender: z.enum([
		"Male",
		"Female",
		"Other",
		"Prefer not to say"
	]).optional(),
	forFriend: z.boolean(),
	requesterName: z.string().trim().min(2).max(160).optional(),
	requesterPhone: contact.optional(),
	consent: z.literal(true)
}).refine((d) => d.topic === "others" === !!d.topicText, "Specify your topic only for Others").refine((d) => !d.forFriend || !!d.requesterName && !!d.requesterPhone, "Requester details required");
const quranRead = z.strictObject({
	recipientName: z.string().trim().max(160).optional(),
	reference: z.string().trim().max(100).optional(),
	status: z.enum([
		"ALL",
		"PENDING",
		"SUBMITTED",
		"NO_STOCK",
		"ASSIGNED",
		"CONTACTED",
		"AWAITING_COLLECTION",
		"POSTED",
		"DELIVERED",
		"COLLECTED",
		"CANCELLED"
	]).optional(),
	sort: z.enum([
		"SUBMITTED",
		"ASSIGNED",
		"NEWEST",
		"OLDEST"
	]).optional(),
	page: z.number().int().min(0).max(1e5).optional()
});
const requestWindow = `
  AND ($8::text='' OR strpos(lower(r.full_name),lower($8))>0)
  AND ($5::text='ALL' OR q.status::text=$5 OR
       ($5='PENDING' AND q.status IN ('SUBMITTED','NO_STOCK','ASSIGNED','CONTACTED','AWAITING_COLLECTION')))
  ORDER BY CASE WHEN $6::text IN ('SUBMITTED','ASSIGNED') AND q.status::text=$6 THEN 0 ELSE 1 END,
    CASE WHEN $6='OLDEST' THEN q.created_at END ASC, q.created_at DESC, q.id
  LIMIT 101 OFFSET $7::int`;
const postalNote = "NQT: postal dispatch";
const requestLedger = `(
 SELECT x.id,x.public_reference,x.created_at,x.recipient_id,
   CASE WHEN m.request_id IS NOT NULL THEN 'POSTED' ELSE x.status::text END AS status,
   CASE WHEN m.request_id IS NOT NULL THEN 'BY_POST' ELSE x.method::text END AS method
 FROM public.quran_requests x
 LEFT JOIN (SELECT DISTINCT request_id FROM public.inventory_movements
            WHERE kind='HANDOVER' AND note='${postalNote}') m ON m.request_id=x.id
) q`;
// packages/uam-neon/regions.ts
const regions = {
	"Andaman and Nicobar Islands": [
		"Nicobars",
		"North and Middle Andaman",
		"South Andamans"
	],
	"Andhra Pradesh": [
		"Alluri Sitharama Raju",
		"Anakapalli",
		"Anantapur",
		"Annamayya",
		"Bapatla",
		"Chittoor",
		"East Godavari",
		"Eluru",
		"Guntur",
		"Kakinada",
		"Konaseema",
		"Krishna",
		"Kurnool",
		"Nandyal",
		"Ntr",
		"Palnadu",
		"Parvathipuram Manyam",
		"Prakasam",
		"Spsr Nellore",
		"Sri Sathya Sai",
		"Srikakulam",
		"Tirupati",
		"Visakhapatanam",
		"Vizianagaram",
		"West Godavari",
		"Y.S.R."
	],
	"Arunachal Pradesh": [
		"Anjaw",
		"Changlang",
		"Dibang Valley",
		"East Kameng",
		"East Siang",
		"Kamle",
		"Kra Daadi",
		"Kurung Kumey",
		"Leparada",
		"Lohit",
		"Longding",
		"Lower Dibang Valley",
		"Lower Siang",
		"Lower Subansiri",
		"Namsai",
		"Pakke Kessang",
		"Papum Pare",
		"Shi Yomi",
		"Siang",
		"Tawang",
		"Tirap",
		"Upper Siang",
		"Upper Subansiri",
		"West Kameng",
		"West Siang"
	],
	"Assam": [
		"Bajali",
		"Baksa",
		"Barpeta",
		"Biswanath",
		"Bongaigaon",
		"Cachar",
		"Charaideo",
		"Chirang",
		"Darrang",
		"Dhemaji",
		"Dhubri",
		"Dibrugarh",
		"Dima Hasao",
		"Goalpara",
		"Golaghat",
		"Hailakandi",
		"Hojai",
		"Jorhat",
		"Kamrup",
		"Kamrup Metro",
		"Karbi Anglong",
		"Karimganj",
		"Kokrajhar",
		"Lakhimpur",
		"Majuli",
		"Marigaon",
		"Nagaon",
		"Nalbari",
		"Sivasagar",
		"Sonitpur",
		"South Salmara Mancachar",
		"Tinsukia",
		"Udalguri",
		"West Karbi Anglong"
	],
	"Bihar": [
		"Araria",
		"Arwal",
		"Aurangabad",
		"Banka",
		"Begusarai",
		"Bhagalpur",
		"Bhojpur",
		"Buxar",
		"Darbhanga",
		"Gaya",
		"Gopalganj",
		"Jamui",
		"Jehanabad",
		"Kaimur (Bhabua)",
		"Katihar",
		"Khagaria",
		"Kishanganj",
		"Lakhisarai",
		"Madhepura",
		"Madhubani",
		"Munger",
		"Muzaffarpur",
		"Nalanda",
		"Nawada",
		"Pashchim Champaran",
		"Patna",
		"Purbi Champaran",
		"Purnia",
		"Rohtas",
		"Saharsa",
		"Samastipur",
		"Saran",
		"Sheikhpura",
		"Sheohar",
		"Sitamarhi",
		"Siwan",
		"Supaul",
		"Vaishali"
	],
	"Chandigarh": ["Chandigarh"],
	"Chhattisgarh": [
		"Balod",
		"Baloda Bazar",
		"Balrampur",
		"Bastar",
		"Bemetara",
		"Bijapur",
		"Bilaspur",
		"Dantewada",
		"Dhamtari",
		"Durg",
		"Gariyaband",
		"Gaurella Pendra Marwahi",
		"Janjgir-Champa",
		"Jashpur",
		"Kabirdham",
		"Kanker",
		"Kondagaon",
		"Korba",
		"Korea",
		"Mahasamund",
		"Mungeli",
		"Narayanpur",
		"Raigarh",
		"Raipur",
		"Rajnandgaon",
		"Sukma",
		"Surajpur",
		"Surguja"
	],
	"Dadra and Nagar Haveli and Daman and Diu": [
		"Dadra and Nagar Haveli",
		"Daman",
		"Diu"
	],
	"Delhi": [
		"Central",
		"East",
		"New Delhi",
		"North",
		"North East",
		"North West",
		"Shahdara",
		"South",
		"South East",
		"South West",
		"West"
	],
	"Goa": ["North Goa", "South Goa"],
	"Gujarat": [
		"Ahmadabad",
		"Amreli",
		"Anand",
		"Arvalli",
		"Banas Kantha",
		"Bharuch",
		"Bhavnagar",
		"Botad",
		"Chhotaudepur",
		"Dang",
		"Devbhumi Dwarka",
		"Dohad",
		"Gandhinagar",
		"Gir Somnath",
		"Jamnagar",
		"Junagadh",
		"Kachchh",
		"Kheda",
		"Mahesana",
		"Mahisagar",
		"Morbi",
		"Narmada",
		"Navsari",
		"Panch Mahals",
		"Patan",
		"Porbandar",
		"Rajkot",
		"Sabar Kantha",
		"Surat",
		"Surendranagar",
		"Tapi",
		"Vadodara",
		"Valsad"
	],
	"Haryana": [
		"Ambala",
		"Bhiwani",
		"Charki Dadri",
		"Faridabad",
		"Fatehabad",
		"Gurugram",
		"Hisar",
		"Jhajjar",
		"Jind",
		"Kaithal",
		"Karnal",
		"Kurukshetra",
		"Mahendragarh",
		"Nuh",
		"Palwal",
		"Panchkula",
		"Panipat",
		"Rewari",
		"Rohtak",
		"Sirsa",
		"Sonipat",
		"Yamunanagar"
	],
	"Himachal Pradesh": [
		"Bilaspur",
		"Chamba",
		"Hamirpur",
		"Kangra",
		"Kinnaur",
		"Kullu",
		"Lahul and Spiti",
		"Mandi",
		"Shimla",
		"Sirmaur",
		"Solan",
		"Una"
	],
	"Jammu and Kashmir": [
		"Anantnag",
		"Bandipora",
		"Baramulla",
		"Budgam",
		"Doda",
		"Ganderbal",
		"Jammu",
		"Kathua",
		"Kishtwar",
		"Kulgam",
		"Kupwara",
		"Poonch",
		"Pulwama",
		"Rajouri",
		"Ramban",
		"Reasi",
		"Samba",
		"Shopian",
		"Srinagar",
		"Udhampur"
	],
	"Jharkhand": [
		"Bokaro",
		"Chatra",
		"Deoghar",
		"Dhanbad",
		"Dumka",
		"East Singhbum",
		"Garhwa",
		"Giridih",
		"Godda",
		"Gumla",
		"Hazaribagh",
		"Jamtara",
		"Khunti",
		"Koderma",
		"Latehar",
		"Lohardaga",
		"Pakur",
		"Palamu",
		"Ramgarh",
		"Ranchi",
		"Sahebganj",
		"Saraikela Kharsawan",
		"Simdega",
		"West Singhbhum"
	],
	"Karnataka": [
		"Bagalkot",
		"Ballari",
		"Belagavi",
		"Bengaluru Rural",
		"Bengaluru Urban",
		"Bidar",
		"Chamarajanagara",
		"Chikkaballapura",
		"Chikkamagaluru",
		"Chitradurga",
		"Dakshina Kannada",
		"Davangere",
		"Dharwad",
		"Gadag",
		"Hassan",
		"Haveri",
		"Kalaburagi",
		"Kodagu",
		"Kolar",
		"Koppal",
		"Mandya",
		"Mysuru",
		"Raichur",
		"Ramanagara",
		"Shivamogga",
		"Tumakuru",
		"Udupi",
		"Uttara Kannada",
		"Vijayapura",
		"Vijaynagar",
		"Yadgir"
	],
	"Kerala": [
		"Alappuzha",
		"Ernakulam",
		"Idukki",
		"Kannur",
		"Kasaragod",
		"Kollam",
		"Kottayam",
		"Kozhikode",
		"Malappuram",
		"Palakkad",
		"Pathanamthitta",
		"Thiruvananthapuram",
		"Thrissur",
		"Wayanad"
	],
	"Ladakh": ["Kargil", "Leh Ladakh"],
	"Lakshadweep": ["Lakshadweep District"],
	"Madhya Pradesh": [
		"Agar Malwa",
		"Alirajpur",
		"Anuppur",
		"Ashoknagar",
		"Balaghat",
		"Barwani",
		"Betul",
		"Bhind",
		"Bhopal",
		"Burhanpur",
		"Chhatarpur",
		"Chhindwara",
		"Damoh",
		"Datia",
		"Dewas",
		"Dhar",
		"Dindori",
		"East Nimar",
		"Guna",
		"Gwalior",
		"Harda",
		"Hoshangabad",
		"Indore",
		"Jabalpur",
		"Jhabua",
		"Katni",
		"Khargone",
		"Mandla",
		"Mandsaur",
		"Morena",
		"Narsinghpur",
		"Neemuch",
		"Niwari",
		"Panna",
		"Raisen",
		"Rajgarh",
		"Ratlam",
		"Rewa",
		"Sagar",
		"Satna",
		"Sehore",
		"Seoni",
		"Shahdol",
		"Shajapur",
		"Sheopur",
		"Shivpuri",
		"Sidhi",
		"Singrauli",
		"Tikamgarh",
		"Ujjain",
		"Umaria",
		"Vidisha"
	],
	"Maharashtra": [
		"Ahmednagar",
		"Akola",
		"Amravati",
		"Aurangabad",
		"Beed",
		"Bhandara",
		"Buldhana",
		"Chandrapur",
		"Dhule",
		"Gadchiroli",
		"Gondia",
		"Hingoli",
		"Jalgaon",
		"Jalna",
		"Kolhapur",
		"Latur",
		"Mumbai",
		"Mumbai Suburban",
		"Nagpur",
		"Nanded",
		"Nandurbar",
		"Nashik",
		"Osmanabad",
		"Palghar",
		"Parbhani",
		"Pune",
		"Raigad",
		"Ratnagiri",
		"Sangli",
		"Satara",
		"Sindhudurg",
		"Solapur",
		"Thane",
		"Wardha",
		"Washim",
		"Yavatmal"
	],
	"Manipur": [
		"Bishnupur",
		"Chandel",
		"Churachandpur",
		"Imphal East",
		"Imphal West",
		"Jiribam",
		"Kakching",
		"Kamjong",
		"Kangpokpi",
		"Noney",
		"Pherzawl",
		"Senapati",
		"Tamenglong",
		"Tengnoupal",
		"Thoubal",
		"Ukhrul"
	],
	"Meghalaya": [
		"East Garo Hills",
		"East Jaintia Hills",
		"East Khasi Hills",
		"North Garo Hills",
		"Ri Bhoi",
		"South Garo Hills",
		"South West Garo Hills",
		"South West Khasi Hills",
		"West Garo Hills",
		"West Jaintia Hills",
		"West Khasi Hills"
	],
	"Mizoram": [
		"Aizawl",
		"Champhai",
		"Hnahthial",
		"Khawzawl",
		"Kolasib",
		"Lawngtlai",
		"Lunglei",
		"Mamit",
		"Saiha",
		"Saitual",
		"Serchhip"
	],
	"Nagaland": [
		"Dimapur",
		"Kiphire",
		"Kohima",
		"Longleng",
		"Mokokchung",
		"Mon",
		"Noklak",
		"Peren",
		"Phek",
		"Tuensang",
		"Wokha",
		"Zunheboto"
	],
	"Odisha": [
		"Anugul",
		"Balangir",
		"Baleshwar",
		"Bargarh",
		"Bhadrak",
		"Boudh",
		"Cuttack",
		"Deogarh",
		"Dhenkanal",
		"Gajapati",
		"Ganjam",
		"Jagatsinghapur",
		"Jajapur",
		"Jharsuguda",
		"Kalahandi",
		"Kandhamal",
		"Kendrapara",
		"Kendujhar",
		"Khordha",
		"Koraput",
		"Malkangiri",
		"Mayurbhanj",
		"Nabarangpur",
		"Nayagarh",
		"Nuapada",
		"Puri",
		"Rayagada",
		"Sambalpur",
		"Sonepur",
		"Sundargarh"
	],
	"Puducherry": [
		"Karaikal",
		"Mahe",
		"Pondicherry",
		"Yanam"
	],
	"Punjab": [
		"Amritsar",
		"Barnala",
		"Bathinda",
		"Faridkot",
		"Fatehgarh Sahib",
		"Fazilka",
		"Firozepur",
		"Gurdaspur",
		"Hoshiarpur",
		"Jalandhar",
		"Kapurthala",
		"Ludhiana",
		"Malerkotla",
		"Mansa",
		"Moga",
		"Pathankot",
		"Patiala",
		"Rupnagar",
		"S.A.S Nagar",
		"Sangrur",
		"Shahid Bhagat Singh Nagar",
		"Sri Muktsar Sahib",
		"Tarn Taran"
	],
	"Rajasthan": [
		"Ajmer",
		"Alwar",
		"Banswara",
		"Baran",
		"Barmer",
		"Bharatpur",
		"Bhilwara",
		"Bikaner",
		"Bundi",
		"Chittorgarh",
		"Churu",
		"Dausa",
		"Dholpur",
		"Dungarpur",
		"Ganganagar",
		"Hanumangarh",
		"Jaipur",
		"Jaisalmer",
		"Jalore",
		"Jhalawar",
		"Jhunjhunu",
		"Jodhpur",
		"Karauli",
		"Kota",
		"Nagaur",
		"Pali",
		"Pratapgarh",
		"Rajsamand",
		"Sawai Madhopur",
		"Sikar",
		"Sirohi",
		"Tonk",
		"Udaipur"
	],
	"Sikkim": [
		"East District",
		"North District",
		"Pakyong",
		"Soreng",
		"South District",
		"West District"
	],
	"Tamil Nadu": [
		"Ariyalur",
		"Chengalpattu",
		"Chennai",
		"Coimbatore",
		"Cuddalore",
		"Dharmapuri",
		"Dindigul",
		"Erode",
		"Kallakurichi",
		"Kanchipuram",
		"Kanniyakumari",
		"Karur",
		"Krishnagiri",
		"Madurai",
		"Mayiladuthurai",
		"Nagapattinam",
		"Namakkal",
		"Perambalur",
		"Pudukkottai",
		"Ramanathapuram",
		"Ranipet",
		"Salem",
		"Sivaganga",
		"Tenkasi",
		"Thanjavur",
		"The Nilgiris",
		"Theni",
		"Thiruvallur",
		"Thiruvarur",
		"Tiruchirappalli",
		"Tirunelveli",
		"Tirupathur",
		"Tiruppur",
		"Tiruvannamalai",
		"Tuticorin",
		"Vellore",
		"Villupuram",
		"Virudhunagar"
	],
	"Telangana": [
		"Adilabad",
		"Bhadradri Kothagudem",
		"Hanumakonda",
		"Hyderabad",
		"Jagitial",
		"Jangoan",
		"Jayashankar Bhupalapally",
		"Jogulamba Gadwal",
		"Kamareddy",
		"Karimnagar",
		"Khammam",
		"Kumuram Bheem Asifabad",
		"Mahabubabad",
		"Mahabubnagar",
		"Mancherial",
		"Medak",
		"Medchal Malkajgiri",
		"Mulugu",
		"Nagarkurnool",
		"Nalgonda",
		"Narayanpet",
		"Nirmal",
		"Nizamabad",
		"Peddapalli",
		"Rajanna Sircilla",
		"Ranga Reddy",
		"Sangareddy",
		"Siddipet",
		"Suryapet",
		"Vikarabad",
		"Wanaparthy",
		"Warangal",
		"Yadadri Bhuvanagiri"
	],
	"Tripura": [
		"Dhalai",
		"Gomati",
		"Khowai",
		"North Tripura",
		"Sepahijala",
		"South Tripura",
		"Unakoti",
		"West Tripura"
	],
	"Uttar Pradesh": [
		"Agra",
		"Aligarh",
		"Ambedkar Nagar",
		"Amethi",
		"Amroha",
		"Auraiya",
		"Ayodhya",
		"Azamgarh",
		"Baghpat",
		"Bahraich",
		"Ballia",
		"Balrampur",
		"Banda",
		"Barabanki",
		"Bareilly",
		"Basti",
		"Bhadohi",
		"Bijnor",
		"Budaun",
		"Bulandshahr",
		"Chandauli",
		"Chitrakoot",
		"Deoria",
		"Etah",
		"Etawah",
		"Farrukhabad",
		"Fatehpur",
		"Firozabad",
		"Gautam Buddha Nagar",
		"Ghaziabad",
		"Ghazipur",
		"Gonda",
		"Gorakhpur",
		"Hamirpur",
		"Hapur",
		"Hardoi",
		"Hathras",
		"Jalaun",
		"Jaunpur",
		"Jhansi",
		"Kannauj",
		"Kanpur Dehat",
		"Kanpur Nagar",
		"Kasganj",
		"Kaushambi",
		"Kheri",
		"Kushi Nagar",
		"Lalitpur",
		"Lucknow",
		"Maharajganj",
		"Mahoba",
		"Mainpuri",
		"Mathura",
		"Mau",
		"Meerut",
		"Mirzapur",
		"Moradabad",
		"Muzaffarnagar",
		"Pilibhit",
		"Pratapgarh",
		"Prayagraj",
		"Rae Bareli",
		"Rampur",
		"Saharanpur",
		"Sambhal",
		"Sant Kabeer Nagar",
		"Shahjahanpur",
		"Shamli",
		"Shravasti",
		"Siddharth Nagar",
		"Sitapur",
		"Sonbhadra",
		"Sultanpur",
		"Unnao",
		"Varanasi"
	],
	"Uttarakhand": [
		"Almora",
		"Bageshwar",
		"Chamoli",
		"Champawat",
		"Dehradun",
		"Haridwar",
		"Nainital",
		"Pauri Garhwal",
		"Pithoragarh",
		"Rudra Prayag",
		"Tehri Garhwal",
		"Udam Singh Nagar",
		"Uttar Kashi"
	],
	"West Bengal": [
		"24 Paraganas North",
		"24 Paraganas South",
		"Alipurduar",
		"Bankura",
		"Birbhum",
		"Coochbehar",
		"Darjeeling",
		"Dinajpur Dakshin",
		"Dinajpur Uttar",
		"Hooghly",
		"Howrah",
		"Jalpaiguri",
		"Jhargram",
		"Kalimpong",
		"Kolkata",
		"Maldah",
		"Medinipur East",
		"Medinipur West",
		"Murshidabad",
		"Nadia",
		"Paschim Bardhaman",
		"Purba Bardhaman",
		"Purulia"
	]
};
// packages/uam-neon/postal.ts
function districtKey(state, district) {
	return state === "Kerala" ? district : district + ", " + state;
}
const postalDistricts = new Set(Object.entries(regions).flatMap(([state, list]) => list.map((d) => districtKey(state, d))));
function distance(a, b) {
	if (a.postal_pin && a.postal_pin === b.postal_pin) return 0;
	if (a.lat == null || a.lon == null || b.lat == null || b.lon == null) return 1e400;
	const rad = Math.PI / 180;
	const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
	return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
// packages/uam-neon/postal-directory.ts
const postalRows = JSON.parse(gunzipSync(Buffer.from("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", "base64")).toString());
const directory = /* @__PURE__ */ new Map();
for (const row of postalRows) {
	const entries = directory.get(row[0]) ?? [];
	entries.push(row);
	directory.set(row[0], entries);
}
function lookupPin(pin, key, state) {
	if (!postalDistricts.has(key)) return;
	const row = directory.get(pin)?.find(([, s, d]) => s ? districtKey(s, d) === key && (!state || state === s) : !state || regions[state]?.some((d) => districtKey(state, d) === key));
	if (row) return {
		postal_pin: pin,
		lat: row[3],
		lon: row[4]
	};
}
function parseDelivery(area) {
	const match = /^PIN ([1-9]\d{5}) · Quran with (.+)$/u.exec(area);
	return match ? {
		pin: match[1],
		language: match[2]
	} : void 0;
}
function rankStockists(pin, key, stocks, addresses) {
	const origin = lookupPin(pin, key);
	if (!origin) return [];
	const ranks = [];
	for (const s of stocks) {
		if (!s.active || s.on_hand <= s.reserved) continue;
		const code = /\b([1-9]\d{5})\s*$/.exec(s.locality)?.[1] ?? /\b([1-9]\d{5})\b/.exec(addresses.get(s.id) ?? "")?.[1];
		const place = code && lookupPin(code, s.district);
		if (!place) continue;
		const km = distance(origin, place);
		if (Number.isFinite(km)) ranks.push({
			id: s.id,
			km
		});
	}
	return ranks.sort((a, b) => a.km - b.km).map((x) => x.id);
}
// packages/uam-neon/db.ts
let pool;
function required(name) {
	const value = process.env[name];
	if (!value) throw new Error(`Missing configuration: ${name}`);
	return value;
}
function database() {
	return pool ??= new Pool({
		connectionString: required("DATABASE_URL"),
		max: 4,
		connectionTimeoutMillis: 5e3,
		statement_timeout: 5e3
	});
}
async function transaction(work) {
	const client = await database().connect();
	try {
		await client.query("BEGIN");
		const result = await work(client);
		await client.query("COMMIT");
		return result;
	} catch (error) {
		await client.query("ROLLBACK");
		throw error;
	} finally {
		client.release();
	}
}
async function one(db, sql, parameters) {
	return (await db.query(sql, parameters)).rows[0];
}
function digest(secret, value) {
	const key = required(secret);
	if (Buffer.byteLength(key) < 32) throw new Error(`Configuration key is too short: ${secret}`);
	return createHmac("sha256", key).update(value).digest("base64url");
}
async function allowRate(db, key, seconds, maximum) {
	return !!await one(db, `INSERT INTO uam.rate_limits AS limits (bucket, window_start, hits)
    VALUES ($1, to_timestamp(floor(extract(epoch FROM now()) / $2) * $2), 1)
    ON CONFLICT (bucket, window_start) DO UPDATE SET hits = limits.hits + 1 WHERE limits.hits < $3 RETURNING hits`, [
		digest("RATE_LIMIT_HMAC_KEY", key),
		seconds,
		maximum
	]);
}
// packages/uam-neon/http.ts
var HttpError = class extends Error {
	status;
	code;
	constructor(status, code) {
		super(code);
		this.status = status;
		this.code = code;
	}
};
function appOrigin() {
	const url = new URL(required("UAM_APP_ORIGIN"));
	if (url.origin !== url.href.slice(0, -1) || !["https:", "http:"].includes(url.protocol)) throw new Error("Invalid app origin");
	if (url.protocol !== "https:" && (process.env.VERCEL || !["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error("HTTPS required");
	return url.origin;
}
function guard(request, method) {
	if (request.method !== method) throw new HttpError(405, "method_not_allowed");
	if (method === "GET") return;
	if (request.headers.get("origin") !== appOrigin()) throw new HttpError(403, "invalid_origin");
	if (request.headers.get("content-type")?.split(";")[0] !== "application/json") throw new HttpError(415, "expected_json");
}
async function input(request, schema) {
	const reader = request.body?.getReader();
	if (!reader) throw new HttpError(400, "invalid_input");
	let size = 0;
	const chunks = [];
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > 16384) {
			await reader.cancel();
			throw new HttpError(413, "request_too_large");
		}
		chunks.push(value);
	}
	let json;
	try {
		json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
	} catch {
		throw new HttpError(400, "invalid_input");
	}
	const parsed = schema.safeParse(json);
	if (!parsed.success) throw new HttpError(400, "invalid_input");
	return parsed.data;
}
function json(data, status = 200, headers = new Headers()) {
	headers.set("Cache-Control", "private, no-store");
	headers.set("X-Content-Type-Options", "nosniff");
	return Response.json(data, {
		status,
		headers
	});
}
function endpoint$1(handler) {
	return async (request) => {
		const trace = randomUUID();
		try {
			if (process.env.VERCEL || process.env.VERCEL_ENV) {
				if (!hostedPilot() || new URL(request.url).origin !== appOrigin()) throw new HttpError(503, "pilot_configuration_required");
				const path = new URL(request.url).pathname;
				if (!(/* @__PURE__ */ new RegExp("^/api/(auth/(sign-in|sign-out|sign-up|forgot-password|reset-password|resend-email|send-email-code|verify-email-code)|uam/(learning-topics|alerts|status|register|admin|permissions|member-detail|member-change|public-quran-register|quran-(edit|operations|register|summary|requests|pending)|event-distribution|street-dawa))$")).test(path)) throw new HttpError(403, "pilot_restricted");
			}
			return await handler(request, trace);
		} catch (error) {
			if (error instanceof HttpError) return json({
				error: error.code,
				trace
			}, error.status);
			console.error("uam_request_failed", { trace });
			return json({
				error: "service_unavailable",
				trace
			}, 503);
		}
	};
}
function action(request) {
	return new URL(request.url).pathname.split("/").filter(Boolean).at(-1);
}
function networkKey(request) {
	return request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim().slice(0, 100) || "local";
}
function assertReady(noticeVersion) {
	if (process.env.VERCEL_ENV === "production" && noticeVersion.startsWith("draft")) throw new HttpError(503, "app_unavailable");
}
// packages/uam-neon/request-edit.ts
const fields = deliveryRegistration.shape;
const editValues = z.strictObject({
	fullName: fields.fullName,
	phone: fields.phone,
	address: fields.address,
	state: fields.state,
	district: fields.district,
	pin: fields.pin,
	translation: fields.translation,
	topic: fields.topic,
	topicText: fields.topicText,
	forFriend: fields.forFriend,
	requesterName: fields.requesterName,
	requesterPhone: fields.requesterPhone
}).refine((v) => v.topic === "others" === !!v.topicText).refine((v) => v.forFriend ? !!v.requesterName && !!v.requesterPhone : !v.requesterName && !v.requesterPhone);
const editInput = z.discriminatedUnion("action", [z.strictObject({
	action: z.literal("read"),
	id: z.uuid()
}), z.strictObject({
	action: z.literal("save"),
	id: z.uuid(),
	revision: z.string().length(64),
	values: editValues
})]);
function canEdit(row, scope) {
	return [
		"SUPER_ADMIN",
		"ADMIN",
		"EXECUTIVE"
	].includes(row.role ?? "") && [
		"Q02",
		"Q04",
		"Q11"
	].every((p) => permits(row, p, scope));
}
function editable(status) {
	return [
		"SUBMITTED",
		"NO_STOCK",
		"ASSIGNED",
		"CONTACTED",
		"AWAITING_COLLECTION"
	].includes(status);
}
async function editRequest(tx, row, data, trace) {
	if (!canEdit(row, row.scope)) throw new HttpError(403, "forbidden");
	if (!(await one(tx, "SELECT to_regclass('uam.quran_edit_history') IS NOT NULL AS ready", []))?.ready) throw new HttpError(503, "edit_setup_required");
	const r = await one(tx, `SELECT q.recipient_id,q.status::text,q.method::text,q.stockist_id,q.event_id,
   r.full_name,r.phone,r.district,r.area,r.address,q.for_friend,q.requester_name,q.requester_phone,t.topic,t.custom_text
   FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id
   LEFT JOIN uam.request_topics t ON t.request_id=q.id::text WHERE q.id=$1 FOR UPDATE OF q,r`, [data.id]);
	if (!r || !canEdit(row, r.district)) throw new HttpError(403, "forbidden");
	if (!editable(r.status) || await one(tx, "SELECT 1 FROM public.handovers WHERE request_id=$1", [data.id])) throw new HttpError(409, "edit_locked");
	const revision = createHash("sha256").update(JSON.stringify([data.id, r])).digest("hex");
	const info = parseDelivery(r.area);
	const split = r.district.lastIndexOf(", ");
	if (data.action === "read") return {
		revision,
		topics: (await tx.query("SELECT code,label FROM uam.learning_topics WHERE enabled OR code=$1 ORDER BY position,code", [r.topic])).rows,
		values: {
			fullName: r.full_name,
			phone: r.phone,
			address: r.address || (!info ? r.area : ""),
			state: split < 0 ? "Kerala" : r.district.slice(split + 2),
			district: split < 0 ? r.district : r.district.slice(0, split),
			pin: info?.pin ?? "",
			translation: info?.language ?? "Malayalam",
			topic: r.topic ?? "",
			topicText: r.custom_text ?? "",
			forFriend: r.for_friend,
			requesterName: r.requester_name,
			requesterPhone: r.requester_phone
		},
		legacy: !info
	};
	if (revision !== data.revision) throw new HttpError(409, "edit_stale");
	const v = data.values, district = districtKey(v.state, v.district);
	if (!canEdit(row, district)) throw new HttpError(403, "forbidden");
	if (!lookupPin(v.pin, district, v.state)) throw new HttpError(400, "invalid_pin");
	if (await one(tx, "SELECT 1 FROM public.quran_requests WHERE recipient_id=$1 AND id<>$2", [r.recipient_id, data.id])) throw new HttpError(409, "shared_recipient");
	if (await one(tx, `SELECT 1 FROM public.recipients r JOIN public.quran_requests q ON q.recipient_id=r.id
    WHERE q.id<>$1 AND q.status<>'CANCELLED' AND (r.normalized_phone=$2 OR regexp_replace(r.phone,'[^0-9]','','g')=$2) LIMIT 1`, [data.id, v.phone.slice(1)])) throw new HttpError(409, "quran_duplicate");
	const revised = {
		...r,
		full_name: v.fullName,
		phone: v.phone,
		district,
		address: v.address,
		area: `PIN ${v.pin} · Quran with ${v.translation}`,
		requester_name: v.forFriend ? v.requesterName : v.fullName,
		requester_phone: v.forFriend ? v.requesterPhone : v.phone,
		for_friend: v.forFriend,
		topic: v.topic ?? null,
		custom_text: v.topicText ?? null
	};
	const changed = Object.keys(r).filter((k) => r[k] !== revised[k]);
	if (!changed.length) return { changed };
	if (r.topic !== revised.topic || r.custom_text !== revised.custom_text) {
		if (!v.topic) await tx.query("DELETE FROM uam.request_topics WHERE request_id=$1", [data.id]);
		else if (!(await tx.query(`INSERT INTO uam.request_topics(request_id,topic,custom_text)
    SELECT $1,code,$3 FROM uam.learning_topics WHERE code=$2 AND enabled
    ON CONFLICT(request_id) DO UPDATE SET topic=excluded.topic,custom_text=excluded.custom_text`, [
			data.id,
			v.topic,
			v.topicText ?? null
		])).rowCount) throw new HttpError(400, "invalid_topic");
	}
	await tx.query(`UPDATE public.recipients SET full_name=$2,phone=$3,normalized_phone=$4,district=$5,area=$6,address=$7 WHERE id=$1`, [
		r.recipient_id,
		v.fullName,
		v.phone,
		v.phone.slice(1),
		district,
		revised.area,
		v.address
	]);
	await tx.query("UPDATE public.quran_requests SET requester_name=$2,requester_phone=$3,for_friend=$4 WHERE id=$1", [
		data.id,
		revised.requester_name,
		revised.requester_phone,
		v.forFriend
	]);
	await tx.query("INSERT INTO uam.quran_edit_history(trace_id,request_id,actor_id,previous_values,revised_values) VALUES($1,$2,$3,$4,$5)", [
		trace,
		data.id,
		row.id,
		JSON.stringify(r),
		JSON.stringify(revised)
	]);
	return { changed };
}
// packages/uam-delivery/providers.ts
function twilioVerify(service, key, secret) {
	if (!/^VA[\da-f]{32}$/i.test(service)) throw new Error("Invalid SMS service");
	const authorization = `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`;
	async function send(path, values) {
		return fetch(`https://verify.twilio.com/v2/Services/${service}/${path}`, {
			method: "POST",
			headers: { Authorization: authorization },
			body: new URLSearchParams(values),
			signal: AbortSignal.timeout(6500),
			redirect: "error"
		});
	}
	return {
		async startVerification(destination) {
			const result = await send("Verifications", {
				To: destination,
				Channel: "sms"
			});
			if (!result.ok) throw new Error("SMS delivery failed");
			const value = await result.json();
			if (value.status !== "pending" || value.to !== destination || !/^VE[\da-f]{32}$/i.test(value.sid)) throw new Error("Invalid SMS result");
			return value.sid;
		},
		async checkVerification(reference, destination, code) {
			const result = await send("VerificationCheck", {
				VerificationSid: reference,
				Code: code
			});
			if (result.status === 404) return false;
			if (!result.ok) throw new Error("SMS check failed");
			const value = await result.json();
			return value.status === "approved" && value.sid === reference && value.to === destination;
		}
	};
}
function resendEmail(key, sender) {
	return { async sendInvitation({ to, origin, token, id }) {
		const link = new URL("/", origin);
		link.hash = `invite=${token}`;
		if (!(await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${key}`,
				"Content-Type": "application/json",
				"Idempotency-Key": `access-invitation/${id}`
			},
			body: JSON.stringify({
				from: sender,
				to: [to],
				subject: "Invitation to request application access",
				text: `You have been invited to request access. Open ${link.href} and complete verification. The invitation expires after 24 hours.`
			}),
			redirect: "error",
			signal: AbortSignal.timeout(6500)
		})).ok) throw new Error("Invitation delivery failed");
	} };
}
// packages/uam-neon/alerts.ts
const endpoint = z.string().max(1900).refine((s) => {
	try {
		const u = new URL(s);
		return u.protocol === "https:" && !u.username && !u.password && !u.port && !u.hash && [
			"fcm.googleapis.com",
			"updates.push.services.mozilla.com",
			"web.push.apple.com"
		].includes(u.hostname) && u.pathname.length > 1 && u.href === s;
	} catch {
		return false;
	}
});
const subscription = z.object({
	endpoint,
	keys: z.object({
		p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/),
		auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/)
	})
});
const command = z.discriminatedUnion("op", [
	z.strictObject({ op: z.literal("list") }),
	z.strictObject({
		op: z.literal("enable"),
		subscription
	}),
	z.strictObject({
		op: z.literal("disable"),
		endpoint
	})
]);
const hash = (s) => createHash("sha256").update(s).digest("hex");
function key() {
	return hostedPilot() && process.env.NQT_PUSH_PRIVATE ? process.env.NQT_PUSH_PUBLIC : void 0;
}
async function alerts(request, app, member, session, expires) {
	const data = await input(request, command);
	const db = database();
	const scope = member.role === "SUPER_ADMIN" ? "*" : member.scope;
	if (data.op === "list") {
		const { rows } = await db.query(`SELECT q.public_reference AS ref, q.created_at AS stamp,r.district
   FROM public.quran_requests q JOIN public.recipients r ON q.recipient_id=r.id
   WHERE q.method='STOCKIST' AND ($1='*' OR lower(trim(r.district))=lower($1))
   ORDER BY q.created_at DESC,q.id DESC LIMIT 30`, [scope]);
		return json({
			items: rows,
			owner: hash(app + member.id),
			key: key()
		});
	}
	if (data.op === "disable") await db.query("DELETE FROM uam.nqt_push WHERE app=$1 AND member=$2 AND endpoint=$3", [
		app,
		member.id,
		data.endpoint
	]);
	else {
		if (!key() || !expires || !(Date.parse(expires) > Date.now())) throw new HttpError(503, "push_unavailable");
		const s = data.subscription;
		await db.query(`INSERT INTO uam.nqt_push(endpoint,app,member,sid,version,keys,expires)
   VALUES($1,$2,$3,$4,$5,$6,least($7::timestamptz,now()+interval '7 days'))
   ON CONFLICT(endpoint) DO UPDATE SET app=excluded.app,member=excluded.member,sid=excluded.sid,
   version=excluded.version,keys=excluded.keys,expires=excluded.expires`, [
			s.endpoint,
			app,
			member.id,
			hash(session),
			member.security_version,
			JSON.stringify(s.keys),
			expires
		]);
	}
	return json({ ok: true });
}
async function dispatch(app, district, publicKey) {
	const db = database();
	await db.query("DELETE FROM uam.nqt_push WHERE expires<=now()");
	const { rows } = await db.query(`SELECT p.endpoint,p.keys,p.sid FROM uam.nqt_push p
 JOIN uam.members m ON m.app_key=p.app AND m.id::text=p.member
 WHERE p.app=$1 AND p.expires>now() AND p.version=m.security_version
 AND m.state='ACTIVE' AND m.approved_at IS NOT NULL
 AND (m.assigned_role='SUPER_ADMIN' OR ((m.scope='*' OR lower(m.scope)=lower($2)) AND EXISTS
 (SELECT 1 FROM uam.role_permissions rp WHERE rp.app_key=m.app_key AND rp.role=m.assigned_role AND rp.permission='Q02')))`, [app, district]);
	const send = async (row) => {
		const parsed = subscription.safeParse(row);
		if (!parsed.success) return;
		try {
			await webpush.sendNotification(parsed.data, JSON.stringify({ kind: "new-request" }), {
				TTL: 300,
				timeout: 4e3,
				urgency: "high",
				vapidDetails: {
					subject: "https://freequran.nicheoftruth.info",
					publicKey,
					privateKey: process.env.NQT_PUSH_PRIVATE
				}
			});
		} catch (e) {
			const status = e.statusCode;
			if (status === 404 || status === 410) await db.query("DELETE FROM uam.nqt_push WHERE endpoint=$1 AND sid=$2", [row.endpoint, row.sid]);
			else console.warn("nqt_push_failed", status);
		}
	};
	for (let i = 0; i < rows.length; i += 12) await Promise.allSettled(rows.slice(i, i + 12).map(send));
}
function afterRequest(app, district) {
	const publicKey = key();
	if (publicKey) try {
		waitUntil(dispatch(app, district, publicKey).catch(() => console.warn("nqt_dispatch_failed")));
	} catch {
		console.warn("nqt_dispatch_unavailable");
	}
}
// packages/uam-neon/auth.ts
const sessionSchema = z.object({
	user: z.object({
		id: z.string().min(1).max(256),
		email,
		name: z.string().trim().max(160).optional(),
		emailVerified: z.boolean()
	}),
	session: z.object({
		expiresAt: z.string().optional(),
		id: z.string().min(1).max(256),
		userId: z.string().min(1).max(256)
	})
});
const newPassword = z.string().min(12).max(128);
const upstreamSession = "__Secure-neon-auth.session_token";
const hostSession = "__Host-uam-neon-session";
z.strictObject({
	email,
	password: z.string().min(1).max(128)
}), z.strictObject({
	email,
	name: z.string().trim().min(1).max(160),
	password: z.string().min(8).max(128)
}), z.strictObject({}), z.strictObject({ email }), z.strictObject({
	token: z.string().min(1).max(1024),
	newPassword
}), z.strictObject({ email }), z.strictObject({ email }), z.strictObject({
	email,
	otp: code
});
function authBase() {
	const url = new URL(required("NEON_AUTH_BASE_URL"));
	if (url.protocol !== "https:" || url.search || url.hash || url.username || url.password) throw new Error("Invalid Auth upstream");
	if (!url.pathname.endsWith("/")) url.pathname += "/";
	return url;
}
function incomingSession(request) {
	const cookies = request.headers.get("cookie")?.split(";").map((value) => value.trim()).filter((value) => value.startsWith(`${hostSession}=`));
	return cookies?.length === 1 && cookies[0].length > 24 ? `${upstreamSession}${cookies[0].slice(23)}` : void 0;
}
async function authCall(request, path, body, session = incomingSession(request)) {
	const headers = new Headers({
		Accept: "application/json",
		Origin: appOrigin()
	});
	if (session) headers.set("Cookie", session);
	if (body) headers.set("Content-Type", "application/json");
	return fetch(new URL(path, authBase()), {
		method: body ? "POST" : "GET",
		headers,
		body: body && JSON.stringify(body),
		cache: "no-store",
		redirect: "manual",
		signal: AbortSignal.timeout(6500)
	});
}
async function identity(request) {
	const session = incomingSession(request);
	if (!session) throw new HttpError(401, "sign_in_required");
	const result = await authCall(request, "get-session", void 0, session);
	if (result.status === 401) throw new HttpError(401, "sign_in_required");
	if (!result.ok) throw new HttpError(503, "auth_unavailable");
	const value = await result.json();
	if (!value) throw new HttpError(401, "sign_in_required");
	const parsed = sessionSchema.safeParse(value);
	if (!parsed.success || parsed.data.user.id !== parsed.data.session.userId) throw new HttpError(503, "auth_unavailable");
	return {
		...parsed.data.user,
		issuer: authBase().href,
		sessionId: parsed.data.session.id,
		...parsed.data.session.expiresAt ? { expiresAt: parsed.data.session.expiresAt } : {}
	};
}
// packages/uam-neon/quran-operations.ts
const text$1 = (n) => z.string().trim().min(1).max(n);
const district = z.string().refine((s) => postalDistricts.has(s));
const qty = z.number().int().min(1).max(1e4);
const opId = uuid;
const operations = z.discriminatedUnion("operation", [
	z.strictObject({
		operation: z.literal("list"),
		view: z.enum([
			"S02",
			"S03",
			"S04",
			"S05",
			"S07",
			"S12",
			"Q05",
			"Q06",
			"Q07",
			"Q08"
		])
	}),
	z.strictObject({
		operation: z.literal("create"),
		opId,
		title: text$1(160),
		district,
		state: text$1(100),
		pin: z.string().regex(/^[1-9][0-9]{5}$/),
		locality: text$1(140),
		contactName: text$1(160),
		contactPhone: phone,
		stockistType: z.enum([
			"MASJID",
			"LIBRARY",
			"SHOP",
			"STOCKIST"
		]),
		address: z.string().trim().max(500).optional()
	}),
	z.strictObject({
		operation: z.literal("prime"),
		opId,
		stockistId: uuid,
		prime: z.boolean()
	}),
	z.strictObject({
		operation: z.literal("receive"),
		opId,
		stockistId: uuid,
		quantity: qty,
		note: text$1(300)
	}),
	z.strictObject({
		operation: z.literal("transfer"),
		opId,
		stockistId: uuid,
		destinationId: uuid,
		quantity: qty,
		note: text$1(300),
		crossDistrict: z.boolean().optional()
	}),
	z.strictObject({
		operation: z.literal("assign"),
		opId,
		requestId: uuid,
		stockistId: uuid,
		crossDistrict: z.boolean()
	}),
	z.strictObject({
		operation: z.literal("reassign"),
		opId,
		requestId: uuid,
		stockistId: uuid,
		crossDistrict: z.boolean()
	}),
	z.strictObject({
		operation: z.literal("cancel"),
		opId,
		requestId: uuid
	}),
	z.strictObject({
		operation: z.literal("delegate"),
		opId,
		requestId: uuid,
		memberId: uuid
	}),
	z.strictObject({
		operation: z.literal("post"),
		opId,
		requestId: uuid,
		stockistId: uuid,
		dispatchConfirmed: z.literal(true)
	}),
	z.strictObject({
		operation: z.literal("deliver"),
		opId,
		requestId: uuid,
		physicallyConfirmed: z.literal(true)
	})
]);
const operationPermission = (d) => d.operation === "list" ? d.view : {
	create: "S03",
	prime: "S04",
	receive: "S05",
	transfer: "S07",
	assign: "Q05",
	reassign: "Q08",
	cancel: "Q08",
	delegate: "Q06",
	deliver: "Q07",
	post: "Q07"
}[d.operation];
function inScope(row, permission, value) {
	const canonical = quranDistricts.find((d) => d.toLowerCase() === value.trim().toLowerCase());
	return canonical ? permits(row, permission, canonical) : postalDistricts.has(value) && permits(row, permission, value);
}
function deny$2() {
	throw new HttpError(403, "forbidden");
}
function conflict$2(code) {
	throw new HttpError(409, code);
}
function assertScope(row, p, d) {
	if (!inScope(row, p, d)) deny$2();
}
const stockCols = "id,title,district,locality,active,is_prime,on_hand,reserved,stockist_type";
async function stockOperations(tx, app, row, identity, data, trace) {
	const p = operationPermission(data);
	if (!permits(row, p, row.scope) || row.role !== "SUPER_ADMIN" && row.scope !== "*" && !quranDistricts.includes(row.scope)) deny$2();
	const scope = row.role === "SUPER_ADMIN" ? "*" : row.scope;
	if (data.operation === "list") {
		const view = data.view;
		if (view === "S02") {
			const stockists = (await tx.query(`SELECT ${stockCols} FROM public.stockists WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`, [scope])).rows;
			const events = (await tx.query(`SELECT id,title,district,location,status::text,on_hand,reserved FROM public.street_dawa_events WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`, [scope])).rows;
			const totals = await one(tx, `SELECT COALESCE(sum(on_hand),0)::text AS physical, COALESCE(sum(reserved),0)::text AS reserved FROM (SELECT on_hand,reserved FROM public.stockists WHERE ($1='*' OR lower(trim(district))=lower($1)) UNION ALL SELECT on_hand,reserved FROM public.street_dawa_events WHERE ($1='*' OR lower(trim(district))=lower($1))) inventory`, [scope]);
			return {
				stockists,
				events,
				totals: {
					physical: Number(totals?.physical ?? 0),
					reserved: Number(totals?.reserved ?? 0)
				}
			};
		}
		if (view === "S12") return { movements: (await tx.query(`SELECT m.id,m.kind::text AS kind,m.quantity,m.created_at,m.note,COALESCE(s.title,e.title) AS title FROM public.inventory_movements m LEFT JOIN public.stockists s ON s.id=m.stockist_id LEFT JOIN public.street_dawa_events e ON e.id=m.event_id WHERE ($1='*' OR lower(trim(COALESCE(s.district,e.district)))=lower($1)) ORDER BY m.created_at DESC,m.id LIMIT 100`, [scope])).rows };
		const stockists = view === "Q06" || view === "Q07" ? [] : (await tx.query(`SELECT ${stockCols} FROM public.stockists WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title`, [scope])).rows;
		if (view.startsWith("S")) return { stockists };
		const print = view === "Q07" && permits(row, "Q11", row.scope);
		const address = print && (await tx.query("SELECT has_column_privilege('public.recipients','address','SELECT') AS ok")).rows[0]?.ok;
		const items = (await tx.query(`SELECT ${address ? "r.address" : "NULL::text"} AS delivery_address,${print ? "r.phone" : "NULL::text"} AS phone,q.id,q.public_reference,q.status::text AS status,r.full_name,r.district,r.area,q.stockist_id,s.title AS stockist_title, a.member_id AS assigned_member_id
      FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id LEFT JOIN public.stockists s ON s.id=q.stockist_id
      LEFT JOIN public.nqt_uam_delivery_assignments a ON a.request_id=q.id AND a.app_key=$2
      WHERE q.method='STOCKIST' AND ($1='*' OR (lower(trim(r.district))=lower($1) AND (s.id IS NULL OR lower(trim(s.district))=lower($1))))
      AND (CASE WHEN $3='Q05' THEN q.status IN ('SUBMITTED','NO_STOCK') AND q.stockist_id IS NULL ELSE q.status IN ('ASSIGNED','CONTACTED') AND q.stockist_id IS NOT NULL END)
      AND (NOT $4::boolean OR a.member_id=$5) ORDER BY q.created_at DESC,q.id LIMIT 100`, [
			scope,
			app,
			view,
			view === "Q07" && row.role === "VOLUNTEER",
			row.id
		])).rows;
		const volunteers = view === "Q06" ? (await tx.query(`SELECT m.id,COALESCE(m.profile->>'fullName','Volunteer') AS name,m.scope FROM uam.members m WHERE m.app_key=$1 AND m.state='ACTIVE' AND m.approved_at IS NOT NULL AND m.assigned_role='VOLUNTEER' AND ($2='*' OR m.scope=$2) AND EXISTS(SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission='Q07') ORDER BY name LIMIT 200`, [app, scope])).rows : [];
		const assigning = view === "Q05" || view === "Q08";
		const addresses = /* @__PURE__ */ new Map();
		if (assigning && stockists.length && (await tx.query("SELECT has_column_privilege('public.stockists','address','SELECT') AS ok")).rows[0]?.ok) {
			const result = await tx.query("SELECT id,address FROM public.stockists WHERE id=ANY($1::uuid[])", [stockists.map((s) => s.id)]);
			for (const s of result.rows) addresses.set(s.id, s.address);
		}
		for (const item of items) {
			const info = parseDelivery(item.area);
			if (print) {
				item.can_print = true;
				item.postal_pin = info?.pin;
			}
			if (!info) continue;
			item.area = item.district;
			item.translation_language = info.language;
			if (assigning) item.nearest = rankStockists(info.pin, item.district, stockists, addresses);
		}
		return {
			stockists,
			items,
			volunteers
		};
	}
	const prior = await one(tx, "SELECT app_key,actor_id,payload_hash FROM public.nqt_uam_stock_operations WHERE operation_id=$1", [data.opId]);
	const payloadHash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
	if (prior) {
		if (prior.app_key !== app || prior.actor_id !== row.id || prior.payload_hash !== payloadHash) conflict$2("operation_conflict");
		return {
			ok: true,
			replayed: true
		};
	}
	let staff = await one(tx, "SELECT id,email FROM public.staff_users WHERE auth_subject=$1", [identity.id]);
	if (staff && staff.email.toLowerCase() !== identity.email.toLowerCase()) conflict$2("identity_mapping_conflict");
	if (!staff) {
		if (await one(tx, "SELECT 1 FROM public.staff_users WHERE lower(email)=lower($1)", [identity.email])) conflict$2("identity_mapping_conflict");
		staff = await one(tx, `INSERT INTO public.staff_users(auth_subject,display_name,email,role,active) VALUES($1,$2,$3,'EVENT_VOLUNTEER',false) RETURNING id,email`, [
			identity.id,
			identity.name || identity.email,
			identity.email
		]);
	}
	if (!staff) conflict$2("identity_mapping_conflict");
	const actor = staff.id;
	async function stock(id) {
		const s = await one(tx, `SELECT ${stockCols} FROM public.stockists WHERE id=$1 FOR UPDATE`, [id]);
		if (!s) conflict$2("stockist_not_found");
		assertScope(row, p, s.district);
		return s;
	}
	async function move(s, k, n, req, note) {
		await tx.query(`INSERT INTO public.inventory_movements(stockist_id,request_id,kind,quantity,performed_by,note) VALUES($1,$2,$3,$4,$5,$6)`, [
			s,
			req,
			k,
			n,
			actor,
			note
		]);
	}
	async function reserve(s, r) {
		if (!s.active || s.on_hand - s.reserved < 1) conflict$2("insufficient_stock");
		await tx.query("UPDATE public.stockists SET reserved=reserved+1 WHERE id=$1", [s.id]);
		await move(s.id, "RESERVE", 1, r.id, "Quran assignment");
	}
	async function reservation(s, r) {
		if ((await one(tx, `SELECT COALESCE(sum(quantity),0)::int AS net FROM public.inventory_movements WHERE stockist_id=$1 AND request_id=$2 AND kind IN ('RESERVE','RELEASE')`, [s.id, r.id]))?.net !== 1 || s.reserved < 1) conflict$2("reservation_mismatch");
	}
	async function release(s, r) {
		await reservation(s, r);
		await tx.query("UPDATE public.stockists SET reserved=reserved-1 WHERE id=$1", [s.id]);
		await move(s.id, "RELEASE", -1, r.id, "Quran reservation released");
	}
	let target;
	if (data.operation === "create") {
		assertScope(row, p, data.district);
		if (!lookupPin(data.pin, data.district, data.state)) throw new HttpError(400, "invalid_pin");
		const s = await one(tx, `INSERT INTO public.stockists(title,district,locality,address,contact_name,contact_phone,stockist_type,is_prime,active,on_hand,reserved) VALUES($1,$2,$3,$4,$5,$6,$7,false,true,0,0) RETURNING id`, [
			data.title,
			data.district,
			data.locality + " · " + data.pin,
			data.address ?? null,
			data.contactName,
			data.contactPhone,
			data.stockistType
		]);
		if (!s) conflict$2("stockist_not_found");
		target = s.id;
	} else if (data.operation === "prime" || data.operation === "receive" || data.operation === "transfer") {
		if (data.operation === "transfer" && data.stockistId === data.destinationId) conflict$2("same_stockist");
		const s = await stock(data.stockistId);
		target = s.id;
		if (data.operation === "prime") await tx.query("UPDATE public.stockists SET is_prime=$2 WHERE id=$1", [s.id, data.prime]);
		else if (data.operation === "receive") {
			if (!s.active) conflict$2("stockist_inactive");
			await tx.query("UPDATE public.stockists SET on_hand=on_hand+$2 WHERE id=$1", [s.id, data.quantity]);
			await move(s.id, "ISSUE", data.quantity, null, data.note);
		} else {
			const d = await stock(data.destinationId);
			if (s.district.trim().toLowerCase() !== d.district.trim().toLowerCase() && (scope !== "*" || !data.crossDistrict)) conflict$2("cross_district_confirmation");
			if (!s.active || !d.active || s.on_hand - s.reserved < data.quantity) conflict$2("insufficient_stock");
			await tx.query("UPDATE public.stockists SET on_hand=on_hand-$2 WHERE id=$1", [s.id, data.quantity]);
			await tx.query("UPDATE public.stockists SET on_hand=on_hand+$2 WHERE id=$1", [d.id, data.quantity]);
			await move(s.id, "TRANSFER_OUT", -data.quantity, null, `To ${d.id}: ${data.note}`);
			await move(d.id, "TRANSFER_IN", data.quantity, null, `From ${s.id}: ${data.note}`);
		}
	} else {
		const r = await one(tx, `SELECT q.id,q.recipient_id,q.stockist_id,q.status::text AS status,q.method::text AS method,r.district FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id WHERE q.id=$1 FOR UPDATE OF q`, [data.requestId]);
		if (!r) conflict$2("request_not_found");
		assertScope(row, p, r.district);
		target = r.id;
		if (r.method !== "STOCKIST") conflict$2("event_not_supported");
		if (data.operation === "assign" || data.operation === "reassign") {
			const dest = await stock(data.stockistId);
			if (dest.district.trim().toLowerCase() !== r.district.trim().toLowerCase() && !data.crossDistrict) conflict$2("cross_district_confirmation");
			if (data.operation === "assign") {
				if (r.stockist_id || !["SUBMITTED", "NO_STOCK"].includes(r.status)) conflict$2("request_not_assignable");
			} else {
				if (!r.stockist_id || !["ASSIGNED", "CONTACTED"].includes(r.status)) conflict$2("request_not_assignable");
				if (r.stockist_id === dest.id) conflict$2("same_stockist");
				await release(await stock(r.stockist_id), r);
			}
			await reserve(dest, r);
			await tx.query(`UPDATE public.quran_requests SET stockist_id=$2,status='ASSIGNED' WHERE id=$1`, [r.id, dest.id]);
			await tx.query("DELETE FROM public.nqt_uam_delivery_assignments WHERE request_id=$1", [r.id]);
		} else {
			if (!r.stockist_id || !["ASSIGNED", "CONTACTED"].includes(r.status)) conflict$2("request_not_assignable");
			const s = await stock(r.stockist_id);
			if (data.operation === "delegate") {
				const v = await one(tx, `SELECT scope FROM uam.members m WHERE app_key=$1 AND id=$2 AND state='ACTIVE' AND approved_at IS NOT NULL AND assigned_role='VOLUNTEER' AND EXISTS(SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission='Q07')`, [app, data.memberId]);
				if (!v || !(v.scope === "*" || v.scope.toLowerCase() === r.district.trim().toLowerCase() && v.scope.toLowerCase() === s.district.trim().toLowerCase()) || scope !== "*" && v.scope !== scope) deny$2();
				await tx.query(`INSERT INTO public.nqt_uam_delivery_assignments(request_id,app_key,member_id) VALUES($1,$2,$3) ON CONFLICT(request_id) DO UPDATE SET app_key=EXCLUDED.app_key,member_id=EXCLUDED.member_id`, [
					r.id,
					app,
					data.memberId
				]);
			} else if (data.operation === "cancel") {
				await release(s, r);
				await tx.query(`UPDATE public.quran_requests SET status='CANCELLED' WHERE id=$1`, [r.id]);
				await tx.query("DELETE FROM public.nqt_uam_delivery_assignments WHERE request_id=$1", [r.id]);
			} else {
				if (row.role === "VOLUNTEER" && !await one(tx, "SELECT 1 FROM public.nqt_uam_delivery_assignments WHERE request_id=$1 AND app_key=$2 AND member_id=$3", [
					r.id,
					app,
					row.id
				])) deny$2();
				const postal = data.operation === "post";
				if (postal && data.stockistId !== s.id) conflict$2("stockist_changed");
				await reservation(s, r);
				if (s.on_hand < 1) conflict$2("insufficient_stock");
				if (await one(tx, "SELECT 1 FROM public.handovers WHERE recipient_id=$1 OR request_id=$2", [r.recipient_id, r.id])) conflict$2("recipient_already_received");
				await tx.query(`INSERT INTO public.handovers(request_id,recipient_id,method,confirmed_by,notes) VALUES($1,$2,'STOCKIST',$3,$4)`, [
					r.id,
					r.recipient_id,
					actor,
					postal ? "Parcel handed to postal service" : "Physical delivery confirmed in UAM"
				]);
				await tx.query("UPDATE public.stockists SET on_hand=on_hand-1,reserved=reserved-1 WHERE id=$1", [s.id]);
				await move(s.id, "HANDOVER", -1, r.id, postal ? postalNote : "Physical handover");
				await tx.query(`UPDATE public.quran_requests SET status='DELIVERED',completed_at=now() WHERE id=$1`, [r.id]);
				await tx.query("DELETE FROM public.nqt_uam_delivery_assignments WHERE request_id=$1", [r.id]);
			}
		}
	}
	await tx.query(`INSERT INTO public.nqt_uam_stock_operations(operation_id,app_key,actor_id,payload_hash) VALUES($1,$2,$3,$4)`, [
		data.opId,
		app,
		row.id,
		payloadHash
	]);
	await tx.query(`INSERT INTO uam.audit_events(app_key,trace_id,actor_id,action,details) VALUES($1,$2,$3,$4,$5::jsonb)`, [
		app,
		trace,
		row.id,
		"quran_" + data.operation,
		JSON.stringify({
			operation_id: data.opId,
			target_id: target
		})
	]);
	return { ok: true };
}
const eventInput = z.discriminatedUnion("operation", [
	z.strictObject({
		operation: z.literal("list"),
		view: z.enum([
			"D05",
			"D07",
			"D08",
			"D09",
			"Q05",
			"Q07",
			"Q08"
		])
	}),
	z.strictObject({
		operation: z.literal("volunteer"),
		opId: uuid,
		eventId: uuid,
		memberId: uuid,
		assigned: z.boolean()
	}),
	z.strictObject({
		operation: z.literal("volunteer-batch"),
		opId: uuid,
		eventId: uuid,
		memberIds: z.array(uuid).min(1).max(100).refine((ids) => new Set(ids).size === ids.length),
		assigned: z.boolean()
	}),
	z.strictObject({
		operation: z.literal("replenish-request"),
		opId: uuid,
		eventId: uuid,
		quantity: z.number().int().min(1).max(1e4)
	}),
	z.strictObject({
		operation: z.literal("replenish-fulfill"),
		opId: uuid,
		replenishmentId: uuid,
		stockistId: uuid,
		crossDistrict: z.boolean(),
		confirmed: z.literal(true)
	}),
	z.strictObject({
		operation: z.literal("replenish-cancel"),
		opId: uuid,
		replenishmentId: uuid,
		confirmed: z.literal(true)
	}),
	z.strictObject({
		operation: z.literal("register"),
		opId: uuid,
		eventId: uuid,
		registration: quranRegistration
	}),
	z.strictObject({
		operation: z.literal("assign"),
		opId: uuid,
		eventId: uuid,
		requestId: uuid,
		crossDistrict: z.boolean()
	}),
	z.strictObject({
		operation: z.literal("deliver"),
		opId: uuid,
		view: z.enum(["D09", "Q07"]),
		requestId: uuid,
		confirmed: z.literal(true)
	}),
	z.strictObject({
		operation: z.literal("cancel"),
		opId: uuid,
		requestId: uuid,
		confirmed: z.literal(true)
	}),
	z.strictObject({
		operation: z.literal("reassign"),
		opId: uuid,
		eventId: uuid,
		requestId: uuid,
		crossDistrict: z.boolean()
	})
]);
const eventPermission = (d) => d.operation === "list" || d.operation === "deliver" ? d.view : {
	volunteer: "D05",
	"volunteer-batch": "D05",
	"replenish-request": "D07",
	"replenish-fulfill": "D06",
	"replenish-cancel": "D06",
	register: "D08",
	assign: "Q05",
	cancel: "Q08",
	reassign: "Q08"
}[d.operation];
function deny$1() {
	throw new HttpError(403, "forbidden");
}
function conflict$1(code) {
	throw new HttpError(409, code);
}
function eventReservation(net, reserved) {
	if (![0, 1].includes(net) || reserved < net) conflict$1("EVENT_RESERVATION_MISMATCH");
	return net;
}
async function eventDistribution(tx, app, row, identity, data, trace) {
	const p = eventPermission(data), scope = row.role === "SUPER_ADMIN" ? "*" : row.scope;
	if (!permits(row, p, row.scope) || scope !== "*" && !quranDistricts.includes(scope)) deny$1();
	const check = (district) => {
		if (!inScope(row, p, district)) deny$1();
	};
	const volunteer = row.role === "VOLUNTEER";
	const eventScope = volunteer ? "*" : scope;
	if (p === "D05" && !["SUPER_ADMIN", "ADMIN"].includes(row.role ?? "")) deny$1();
	if (volunteer && ["Q05", "Q08"].includes(p)) deny$1();
	if (data.operation === "list") {
		const events = (await tx.query(`SELECT e.id,e.title,e.district,e.status::text,e.on_hand,e.reserved FROM public.street_dawa_events e
    WHERE ($1='*' OR lower(trim(e.district))=lower($1))
    AND (CASE WHEN $2='D05' THEN e.status IN ('PLANNED','ACTIVE','CLOSED') WHEN $2='D07' THEN e.status IN ('PLANNED','ACTIVE','CLOSED') WHEN $2 IN ('D08','Q05','Q08') THEN e.status='ACTIVE' ELSE e.status IN ('ACTIVE','CLOSED') END)
    AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM public.nqt_uam_event_volunteers v WHERE v.event_id=e.id AND v.app_key=$4 AND v.member_id=$5)) ORDER BY e.title,e.id LIMIT 200`, [
			eventScope,
			data.view,
			volunteer,
			app,
			row.id
		])).rows;
		const volunteers = data.view === "D05" ? (await tx.query(`SELECT m.id,COALESCE(m.profile->>'fullName','Volunteer') AS name,m.scope FROM uam.members m WHERE m.app_key=$1 AND m.state='ACTIVE' AND m.approved_at IS NOT NULL AND m.assigned_role='VOLUNTEER' AND EXISTS (SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission IN ('D07','D08','D09','Q07')) ORDER BY name,m.id LIMIT 200`, [app])).rows : [];
		const assignments = data.view === "D05" ? (await tx.query(`SELECT v.event_id,v.member_id,COALESCE(m.profile->>'fullName','Volunteer') AS name,m.scope FROM public.nqt_uam_event_volunteers v JOIN uam.members m ON m.app_key=v.app_key AND m.id=v.member_id JOIN public.street_dawa_events e ON e.id=v.event_id WHERE v.app_key=$1 AND ($2='*' OR lower(trim(e.district))=lower($2)) ORDER BY name LIMIT 500`, [app, scope])).rows : [];
		const items = [
			"Q05",
			"Q08",
			"Q07",
			"D09"
		].includes(data.view) ? (await tx.query(`SELECT q.id,q.public_reference,q.status::text,r.full_name,r.district,CASE WHEN r.area ~ '^PIN [1-9][0-9]{5} · Quran with ' THEN r.district ELSE r.area END AS area,q.event_id,e.title AS event_title FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id LEFT JOIN public.street_dawa_events e ON e.id=q.event_id WHERE ($1='*' OR (lower(trim(r.district))=lower($1) AND (e.id IS NULL OR lower(trim(e.district))=lower($1))))
    AND (CASE WHEN $2='Q05' THEN q.method='STOCKIST' AND q.stockist_id IS NULL AND q.event_id IS NULL AND q.status IN ('SUBMITTED','NO_STOCK') ELSE q.method='STREET_DAWA' AND q.status IN ('ASSIGNED','CONTACTED') AND e.status IN ('ACTIVE','CLOSED') END)
    AND (NOT $3::boolean OR EXISTS (SELECT 1 FROM public.nqt_uam_event_volunteers v WHERE v.event_id=q.event_id AND v.app_key=$4 AND v.member_id=$5)) ORDER BY q.created_at DESC,q.id LIMIT 100`, [
			eventScope,
			data.view,
			volunteer,
			app,
			row.id
		])).rows : [];
		const replenish = data.view === "D07" ? (await tx.query(`SELECT x.id,x.event_id,x.quantity,x.status,e.title AS event_title,e.district, x.stockist_id FROM public.nqt_uam_event_replenishment x JOIN public.street_dawa_events e ON e.id=x.event_id WHERE x.app_key=$1 AND ($2='*' OR lower(trim(e.district))=lower($2)) AND (NOT $3::boolean OR EXISTS(SELECT 1 FROM public.nqt_uam_event_volunteers v WHERE v.event_id=e.id AND v.app_key=$1 AND v.member_id=$4)) ORDER BY x.created_at DESC LIMIT 100`, [
			app,
			eventScope,
			volunteer,
			row.id
		])).rows : [];
		const canFulfill = data.view === "D07" && !volunteer && permits(row, "D06", row.scope);
		return {
			events,
			volunteers,
			assignments,
			items,
			replenish,
			canFulfill,
			stockists: canFulfill ? (await tx.query(`SELECT id,title,district,on_hand,reserved FROM public.stockists WHERE active AND on_hand>reserved AND ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`, [scope])).rows : []
		};
	}
	const hash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
	const prior = await one(tx, "SELECT app_key,actor_id,payload_hash FROM public.nqt_uam_stock_operations WHERE operation_id=$1", [data.opId]);
	if (prior) {
		if (prior.app_key !== app || prior.actor_id !== row.id || prior.payload_hash !== hash) conflict$1("operation_conflict");
		return {
			ok: true,
			replayed: true
		};
	}
	await tx.query("SELECT pg_advisory_xact_lock(621543,651)");
	async function event(id) {
		const e = await one(tx, "SELECT id,district,status::text,on_hand,reserved FROM public.street_dawa_events WHERE id=$1 FOR UPDATE", [id]);
		if (!e) conflict$1("EVENT_NOT_FOUND");
		if (volunteer) await membership(e.id);
		else check(e.district);
		return e;
	}
	async function membership(id) {
		if (volunteer && !await one(tx, "SELECT 1 FROM public.nqt_uam_event_volunteers WHERE event_id=$1 AND app_key=$2 AND member_id=$3", [
			id,
			app,
			row.id
		])) deny$1();
	}
	async function request(id) {
		const r = await one(tx, "SELECT q.id,q.recipient_id,q.status::text,q.method::text,q.event_id,q.stockist_id,r.district FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id WHERE q.id=$1 FOR UPDATE OF q", [id]);
		if (!r) conflict$1("REQUEST_NOT_FOUND");
		if (volunteer) {
			if (r.method !== "STREET_DAWA" || !r.event_id) deny$1();
			await membership(r.event_id);
		} else check(r.district);
		return r;
	}
	let staff = await one(tx, "SELECT id,email FROM public.staff_users WHERE auth_subject=$1", [identity.id]);
	if (staff && staff.email.toLowerCase() !== identity.email.toLowerCase()) conflict$1("identity_mapping_conflict");
	if (!staff) {
		if (await one(tx, "SELECT 1 FROM public.staff_users WHERE lower(email)=lower($1)", [identity.email])) conflict$1("identity_mapping_conflict");
		staff = await one(tx, `INSERT INTO public.staff_users(auth_subject,display_name,email,role,active) VALUES($1,$2,$3,'EVENT_VOLUNTEER',false) RETURNING id,email`, [
			identity.id,
			identity.name || identity.email,
			identity.email
		]);
	}
	if (!staff) conflict$1("identity_mapping_conflict");
	const actor = staff.id;
	async function move(e, r, k, n, note) {
		await tx.query("INSERT INTO public.inventory_movements(event_id,request_id,kind,quantity,performed_by,note) VALUES($1,$2,$3,$4,$5,$6)", [
			e,
			r,
			k,
			n,
			actor,
			note
		]);
	}
	async function net(e, r) {
		return eventReservation((await one(tx, `SELECT COALESCE(sum(quantity),0)::int AS net FROM public.inventory_movements WHERE event_id=$1 AND request_id=$2 AND kind IN ('RESERVE','RELEASE')`, [e.id, r.id]))?.net ?? 0, e.reserved);
	}
	async function reserve(e, r) {
		if (await net(e, r) !== 0) conflict$1("EVENT_RESERVATION_MISMATCH");
		if (e.on_hand - e.reserved < 1) return false;
		await tx.query("UPDATE public.street_dawa_events SET reserved=reserved+1 WHERE id=$1", [e.id]);
		await move(e.id, r.id, "RESERVE", 1, "Event assignment reservation");
		return true;
	}
	async function release(e, r) {
		if (await net(e, r)) {
			await tx.query("UPDATE public.street_dawa_events SET reserved=reserved-1 WHERE id=$1", [e.id]);
			await move(e.id, r.id, "RELEASE", -1, "Event reservation released");
		}
	}
	function cross(e, r, approved) {
		if (e.district.trim().toLowerCase() !== r.district.trim().toLowerCase() && (scope !== "*" || !approved)) conflict$1("CROSS_DISTRICT_ASSIGNMENT");
	}
	let target, reference;
	if (data.operation === "volunteer" || data.operation === "volunteer-batch") {
		if (!["SUPER_ADMIN", "ADMIN"].includes(row.role ?? "")) deny$1();
		const e = await event(data.eventId);
		target = e.id;
		const memberIds = data.operation === "volunteer" ? [data.memberId] : data.memberIds;
		if (data.assigned && !["PLANNED", "ACTIVE"].includes(e.status)) conflict$1("EVENT_NOT_ELIGIBLE");
		for (const memberId of memberIds) if (!await one(tx, `SELECT id FROM uam.members m WHERE app_key=$1 AND id=$2 AND ($3::boolean=false OR (assigned_role='VOLUNTEER' AND state='ACTIVE' AND approved_at IS NOT NULL AND EXISTS(SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission IN ('D07','D08','D09','Q07'))))`, [
			app,
			memberId,
			data.assigned
		])) deny$1();
		for (const memberId of memberIds) if (data.assigned) await tx.query("INSERT INTO public.nqt_uam_event_volunteers(event_id,app_key,member_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING", [
			e.id,
			app,
			memberId
		]);
		else await tx.query("DELETE FROM public.nqt_uam_event_volunteers WHERE event_id=$1 AND app_key=$2 AND member_id=$3", [
			e.id,
			app,
			memberId
		]);
	} else if (data.operation === "replenish-request") {
		const e = await event(data.eventId);
		target = e.id;
		await membership(e.id);
		if (!["PLANNED", "ACTIVE"].includes(e.status) && !(e.status === "CLOSED" && await one(tx, `SELECT 1 FROM public.quran_requests WHERE event_id=$1 AND status IN ('ASSIGNED','CONTACTED') LIMIT 1`, [e.id]))) conflict$1("EVENT_NOT_ELIGIBLE");
		await tx.query("INSERT INTO public.nqt_uam_event_replenishment(id,app_key,event_id,quantity,requested_by) VALUES($1,$2,$3,$4,$5)", [
			data.opId,
			app,
			e.id,
			data.quantity,
			row.id
		]);
	} else if (data.operation === "replenish-fulfill" || data.operation === "replenish-cancel") {
		if (volunteer) deny$1();
		const x = await one(tx, "SELECT event_id,quantity,status FROM public.nqt_uam_event_replenishment WHERE id=$1 AND app_key=$2 FOR UPDATE", [data.replenishmentId, app]);
		if (!x || x.status !== "PENDING") conflict$1("REPLENISHMENT_NOT_PENDING");
		const e = await event(x.event_id);
		target = e.id;
		if (data.operation === "replenish-fulfill") {
			const s = await one(tx, "SELECT id,district,active FROM public.stockists WHERE id=$1 FOR UPDATE", [data.stockistId]);
			if (!s || !s.active) conflict$1("STOCKIST_NOT_ACTIVE");
			check(s.district);
			if (s.district.trim().toLowerCase() !== e.district.trim().toLowerCase() && (scope !== "*" || !data.crossDistrict)) conflict$1("CROSS_DISTRICT_ASSIGNMENT");
			const transferred = await one(tx, "SELECT public.nqt_event_transfer($1,$2,$3,$4) AS result", [
				s.id,
				e.id,
				x.quantity,
				actor
			]);
			if (transferred?.result !== "OK") conflict$1(transferred?.result ?? "operation_failed");
			await tx.query(`UPDATE public.nqt_uam_event_replenishment SET status='FULFILLED',stockist_id=$2,resolved_by=$3,resolved_at=now() WHERE id=$1`, [
				data.replenishmentId,
				s.id,
				row.id
			]);
		} else await tx.query(`UPDATE public.nqt_uam_event_replenishment SET status='CANCELLED',resolved_by=$2,resolved_at=now() WHERE id=$1`, [data.replenishmentId, row.id]);
	} else if (data.operation === "register") {
		const e = await event(data.eventId), d = data.registration;
		target = e.id;
		if (e.status !== "ACTIVE") conflict$1("EVENT_NOT_ACTIVE");
		await membership(e.id);
		if (!volunteer) check(d.district);
		if (!await allowRate(tx, `quran:register:${app}:${row.id}`, 600, 30)) throw new HttpError(429, "try_again_later");
		if (await one(tx, `SELECT 1 FROM public.recipients r JOIN public.quran_requests q ON q.recipient_id=r.id WHERE (r.normalized_phone=$1 OR regexp_replace(r.phone,'[^0-9]','','g')=$1) AND lower(trim(r.full_name))=lower($2) AND lower(trim(r.district))=lower($3) AND q.status<>'CANCELLED' LIMIT 1`, [
			d.phone.slice(1),
			d.fullName,
			d.district
		])) conflict$1("quran_duplicate");
		const recipient = await one(tx, "INSERT INTO public.recipients(full_name,gender,district,area,address,phone,normalized_phone) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id", [
			d.fullName,
			d.gender ?? null,
			d.district,
			d.area,
			d.address ?? null,
			d.phone,
			d.phone.slice(1)
		]);
		if (!recipient) conflict$1("operation_failed");
		const created = await one(tx, `INSERT INTO public.quran_requests(recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status,event_id) VALUES($1,$2,$3,$4,now(),'STREET_DAWA','ASSIGNED',$5) RETURNING id,public_reference`, [
			recipient.id,
			d.forFriend ? d.requesterName : d.fullName,
			d.forFriend ? d.requesterPhone : d.phone,
			d.forFriend,
			e.id
		]);
		if (!created) conflict$1("operation_failed");
		await reserve(e, {
			id: created.id,
			recipient_id: recipient.id,
			district: d.district,
			status: "ASSIGNED",
			method: "STREET_DAWA",
			event_id: e.id,
			stockist_id: null
		});
		target = created.id;
		reference = created.public_reference;
	} else {
		const r = await request(data.requestId);
		target = r.id;
		reference = void 0;
		if (data.operation === "assign") {
			if (volunteer) deny$1();
			if (r.method !== "STOCKIST" || r.stockist_id || r.event_id || !["SUBMITTED", "NO_STOCK"].includes(r.status)) conflict$1("REQUEST_NOT_ASSIGNABLE");
			const e = await event(data.eventId);
			if (e.status !== "ACTIVE") conflict$1("EVENT_NOT_ACTIVE");
			cross(e, r, data.crossDistrict);
			await reserve(e, r);
			await tx.query(`UPDATE public.quran_requests SET method='STREET_DAWA',event_id=$2,stockist_id=NULL,status='ASSIGNED' WHERE id=$1`, [r.id, e.id]);
		} else {
			if (r.method !== "STREET_DAWA" || !r.event_id || !["ASSIGNED", "CONTACTED"].includes(r.status)) conflict$1("REQUEST_NOT_ASSIGNABLE");
			const e = await event(r.event_id);
			if (!["ACTIVE", "CLOSED"].includes(e.status)) conflict$1("EVENT_NOT_ELIGIBLE");
			if (data.operation === "deliver") {
				await membership(e.id);
				const reserved = await net(e, r);
				if (e.on_hand < 1 || !reserved && e.on_hand - e.reserved < 1) conflict$1("INSUFFICIENT_STOCK_PENDING_REPLENISHMENT");
				if (await one(tx, "SELECT 1 FROM public.handovers WHERE recipient_id=$1 OR request_id=$2", [r.recipient_id, r.id])) conflict$1("RECIPIENT_ALREADY_RECEIVED");
				await tx.query(`INSERT INTO public.handovers(request_id,recipient_id,method,confirmed_by,notes) VALUES($1,$2,'STREET_DAWA',$3,'Physical event delivery confirmed in UAM')`, [
					r.id,
					r.recipient_id,
					actor
				]);
				await tx.query("UPDATE public.street_dawa_events SET on_hand=on_hand-1,reserved=reserved-$2 WHERE id=$1", [e.id, reserved]);
				await move(e.id, r.id, "HANDOVER", -1, "Event physical handover");
				await tx.query(`UPDATE public.quran_requests SET status='DELIVERED',completed_at=now() WHERE id=$1`, [r.id]);
			} else if (data.operation === "cancel") {
				if (volunteer) deny$1();
				await release(e, r);
				await tx.query(`UPDATE public.quran_requests SET status='CANCELLED' WHERE id=$1`, [r.id]);
			} else {
				if (volunteer) deny$1();
				const dest = await event(data.eventId);
				if (dest.id === e.id || dest.status !== "ACTIVE") conflict$1("EVENT_NOT_ELIGIBLE");
				cross(dest, r, data.crossDistrict);
				await release(e, r);
				await reserve(dest, r);
				await tx.query(`UPDATE public.quran_requests SET event_id=$2,status='ASSIGNED' WHERE id=$1`, [r.id, dest.id]);
			}
		}
		await tx.query("DELETE FROM public.nqt_uam_delivery_assignments WHERE request_id=$1", [r.id]);
	}
	await tx.query("INSERT INTO public.nqt_uam_stock_operations(operation_id,app_key,actor_id,payload_hash) VALUES($1,$2,$3,$4)", [
		data.opId,
		app,
		row.id,
		hash
	]);
	await tx.query("INSERT INTO uam.audit_events(app_key,trace_id,actor_id,action,details) VALUES($1,$2,$3,$4,$5::jsonb)", [
		app,
		trace,
		row.id,
		"event_distribution_" + data.operation,
		JSON.stringify({
			operation_id: data.opId,
			target_id: target,
			...data.operation === "volunteer" ? {
				member_id: data.memberId,
				assigned: data.assigned
			} : data.operation === "volunteer-batch" ? {
				member_ids: data.memberIds,
				assigned: data.assigned
			} : {},
			..."eventId" in data ? { event_id: data.eventId } : {},
			..."requestId" in data ? { request_id: data.requestId } : {},
			..."replenishmentId" in data ? { replenishment_id: data.replenishmentId } : {},
			..."quantity" in data ? { quantity: data.quantity } : {}
		})
	]);
	return {
		ok: true,
		reference
	};
}
// packages/uam-neon/street-dawa.ts
const text = (n) => z.string().trim().min(1).max(n);
const date = z.iso.date();
const quantity = z.number().int().min(1).max(1e4);
const streetInput = z.discriminatedUnion("operation", [
	z.strictObject({
		operation: z.literal("list"),
		view: z.enum([
			"D01",
			"D02",
			"D03",
			"D04",
			"D06",
			"D10"
		])
	}),
	z.strictObject({
		operation: z.literal("create"),
		opId: uuid,
		title: text(160),
		district: z.string().refine((s) => quranDistricts.includes(s)),
		location: text(160),
		start: date,
		end: date
	}),
	z.strictObject({
		operation: z.literal("edit"),
		opId: uuid,
		eventId: uuid,
		title: text(160),
		location: text(160),
		start: date,
		end: date
	}),
	z.strictObject({
		operation: z.literal("status"),
		opId: uuid,
		eventId: uuid,
		status: z.enum(["ACTIVE", "CLOSED"]),
		confirmed: z.literal(true)
	}),
	z.strictObject({
		operation: z.literal("transfer"),
		opId: uuid,
		eventId: uuid,
		stockistId: uuid,
		quantity,
		confirmed: z.literal(true),
		crossDistrict: z.boolean().optional()
	}),
	z.strictObject({
		operation: z.literal("return-request"),
		opId: uuid,
		eventId: uuid,
		stockistId: uuid,
		quantity,
		crossDistrict: z.boolean().optional()
	}),
	z.strictObject({
		operation: z.literal("return-receive"),
		opId: uuid,
		returnId: uuid,
		confirmed: z.literal(true)
	})
]);
function streetPermission(d) {
	return d.operation === "list" ? d.view : {
		create: "D02",
		edit: "D03",
		status: "D04",
		transfer: "D06",
		"return-request": "D10",
		"return-receive": "D10"
	}[d.operation];
}
function eventTransferAllowed(scope, eventDistrict, stockDistrict, approved) {
	return eventDistrict.trim().toLowerCase() === stockDistrict.trim().toLowerCase() || scope === "*" && approved;
}
function deny() {
	throw new HttpError(403, "forbidden");
}
function conflict(code) {
	throw new HttpError(409, code);
}
async function streetDawa(tx, app, row, identity, data, trace) {
	const p = streetPermission(data), scope = row.role === "SUPER_ADMIN" ? "*" : row.scope;
	if (!permits(row, p, row.scope) || scope !== "*" && !quranDistricts.includes(scope)) deny();
	const check = (d) => {
		if (!inScope(row, p, d)) deny();
	};
	if (data.operation === "list") return {
		events: data.view === "D02" ? [] : (await tx.query(`SELECT id,title,district,location,event_date::text,end_date::text,status::text,public_visible,on_hand,reserved,(status IN ('PLANNED','ACTIVE') OR (status='CLOSED' AND EXISTS (SELECT 1 FROM public.quran_requests q WHERE q.event_id=street_dawa_events.id AND q.method='STREET_DAWA' AND q.status IN ('ASSIGNED','CONTACTED')))) AS transfer_eligible FROM public.street_dawa_events WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY event_date DESC,id LIMIT 200`, [scope])).rows,
		stockists: ["D06", "D10"].includes(data.view) ? (await tx.query(`SELECT id,title,district,on_hand,reserved FROM public.stockists WHERE active AND ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`, [scope])).rows : [],
		returns: data.view === "D10" ? (await tx.query(`SELECT x.id,x.quantity,x.status,e.title AS event_title,s.title AS stockist_title FROM public.nqt_event_returns x JOIN public.street_dawa_events e ON e.id=x.event_id JOIN public.stockists s ON s.id=x.stockist_id WHERE x.status='PENDING' AND ($1='*' OR (lower(trim(e.district))=lower($1) AND lower(trim(s.district))=lower($1))) ORDER BY x.requested_at DESC,x.id LIMIT 100`, [scope])).rows : []
	};
	const payloadHash = createHash("sha256").update(JSON.stringify(data)).digest("hex");
	const prior = await one(tx, "SELECT app_key,actor_id,payload_hash FROM public.nqt_uam_stock_operations WHERE operation_id=$1", [data.opId]);
	if (prior) {
		if (prior.app_key !== app || prior.actor_id !== row.id || prior.payload_hash !== payloadHash) conflict("operation_conflict");
		return {
			ok: true,
			replayed: true
		};
	}
	let staff = await one(tx, "SELECT id,email FROM public.staff_users WHERE auth_subject=$1", [identity.id]);
	if (staff && staff.email.toLowerCase() !== identity.email.toLowerCase()) conflict("identity_mapping_conflict");
	if (!staff) {
		if (await one(tx, "SELECT 1 FROM public.staff_users WHERE lower(email)=lower($1)", [identity.email])) conflict("identity_mapping_conflict");
		staff = await one(tx, `INSERT INTO public.staff_users(auth_subject,display_name,email,role,active) VALUES($1,$2,$3,'EVENT_VOLUNTEER',false) RETURNING id,email`, [
			identity.id,
			identity.name || identity.email,
			identity.email
		]);
	}
	if (!staff) conflict("identity_mapping_conflict");
	const actor = staff.id;
	async function event(id) {
		const e = await one(tx, `SELECT id,district,status::text,on_hand,reserved FROM public.street_dawa_events WHERE id=$1 FOR UPDATE`, [id]);
		if (!e) conflict("EVENT_NOT_FOUND");
		check(e.district);
		return e;
	}
	async function stock(id) {
		const s = await one(tx, "SELECT district,active FROM public.stockists WHERE id=$1 FOR UPDATE", [id]);
		if (!s || !s.active) conflict("STOCKIST_NOT_ACTIVE");
		check(s.district);
		return s;
	}
	async function call(sql, args) {
		const r = await one(tx, sql, args);
		if (r?.result !== "OK") conflict(r?.result || "operation_failed");
	}
	let target;
	if (data.operation === "create") {
		check(data.district);
		if (data.end < data.start) conflict("INVALID_DATES");
		const e = await one(tx, `INSERT INTO public.street_dawa_events(title,district,location,event_date,end_date,status,public_visible,opening_stock,on_hand,reserved,created_by) VALUES($1,$2,$3,$4,$5,'PLANNED',false,0,0,0,$6) RETURNING id`, [
			data.title,
			data.district,
			data.location,
			data.start,
			data.end,
			actor
		]);
		if (!e) conflict("operation_failed");
		target = e.id;
	} else if (data.operation === "edit") {
		const e = await event(data.eventId);
		target = e.id;
		if (!["PLANNED", "ACTIVE"].includes(e.status)) conflict("EVENT_NOT_ELIGIBLE");
		if (data.end < data.start) conflict("INVALID_DATES");
		await tx.query("UPDATE public.street_dawa_events SET title=$2,location=$3,event_date=$4,end_date=$5 WHERE id=$1", [
			e.id,
			data.title,
			data.location,
			data.start,
			data.end
		]);
	} else if (data.operation === "status") {
		if (data.status === "ACTIVE" && scope !== "*") deny();
		await tx.query("SELECT pg_advisory_xact_lock(621543,651)");
		const e = await event(data.eventId);
		target = e.id;
		if (e.status === "CANCELLED") conflict("EVENT_NOT_ELIGIBLE");
		await call("SELECT public.nqt_event_set_status($1,$2::public.event_state,false,$3) AS result", [
			e.id,
			data.status,
			actor
		]);
	} else if (data.operation === "transfer" || data.operation === "return-request") {
		const e = await event(data.eventId);
		const s = await stock(data.stockistId);
		target = e.id;
		if (!eventTransferAllowed(scope, e.district, s.district, data.crossDistrict === true)) conflict("CROSS_DISTRICT_EVENT_TRANSFER");
		if (data.operation === "transfer") await call("SELECT public.nqt_event_transfer($1,$2,$3,$4) AS result", [
			data.stockistId,
			e.id,
			data.quantity,
			actor
		]);
		else await call("SELECT public.nqt_event_return_request($1,$2,$3,$4) AS result", [
			e.id,
			data.stockistId,
			data.quantity,
			actor
		]);
	} else {
		const x = await one(tx, "SELECT event_id,stockist_id,status FROM public.nqt_event_returns WHERE id=$1 FOR UPDATE", [data.returnId]);
		if (!x) conflict("RETURN_NOT_FOUND");
		const e = await event(x.event_id);
		const s = await stock(x.stockist_id);
		if (!eventTransferAllowed(scope, e.district, s.district, scope === "*")) deny();
		target = e.id;
		await call("SELECT public.nqt_event_return_receive($1,$2) AS result", [data.returnId, actor]);
	}
	await tx.query("INSERT INTO public.nqt_uam_stock_operations(operation_id,app_key,actor_id,payload_hash) VALUES($1,$2,$3,$4)", [
		data.opId,
		app,
		row.id,
		payloadHash
	]);
	await tx.query("INSERT INTO uam.audit_events(app_key,trace_id,actor_id,action,details) VALUES($1,$2,$3,$4,$5)", [
		app,
		trace,
		row.id,
		"street_dawa_" + data.operation,
		JSON.stringify({ event_id: target })
	]);
	return { ok: true };
}
// packages/uam-neon/members.ts
async function member(db, app, actor) {
	return one(db, `SELECT id, mobile, mobile_verified_at, security_version, state, scope, assigned_role AS role,
    approved_at IS NOT NULL AS approved, email = $5 AS "emailBound", $4 AND email = $5 AS "emailVerified", mobile_verified_at IS NOT NULL AS "mobileVerified",
    ARRAY(SELECT permission FROM uam.role_permissions p WHERE p.app_key = m.app_key AND p.role = m.assigned_role) AS permissions
    FROM uam.members m WHERE app_key = $1 AND auth_issuer = $2 AND auth_subject = $3`, [
		app,
		actor.issuer,
		actor.id,
		actor.emailVerified,
		actor.email
	]);
}
async function current(db, app, actor) {
	const row = await member(db, app, actor);
	if (!row || !row.emailBound || !row.emailVerified && !localOtpOptional()) throw new HttpError(403, "verified_membership_required");
	return row;
}
async function audit(db, app, trace, actor, event, target, details = {}) {
	await db.query("INSERT INTO uam.audit_events(app_key, trace_id, actor_id, target_id, action, details) VALUES ($1,$2,$3,$4,$5,$6)", [
		app,
		trace,
		actor,
		target ?? null,
		event,
		JSON.stringify(details)
	]);
}
async function lockApp(db, app) {
	if (!await one(db, "SELECT app_key FROM uam.apps WHERE app_key=$1 FOR UPDATE", [app])) throw new HttpError(503, "app_unavailable");
}
async function elevated(db, app, actor, row) {
	return !!await one(db, `SELECT 1 FROM uam.challenges WHERE app_key=$1 AND member_id=$2 AND session_id=$3 AND security_version=$4
    AND destination=$5 AND purpose='stepup' AND consumed_at > now() - interval '10 minutes' LIMIT 1`, [
		app,
		row.id,
		actor.sessionId,
		row.security_version,
		row.mobile
	]);
}
async function manage(db, app, actor, pilotSessionAllowed = false) {
	const row = await current(db, app, actor);
	if (!active(row) || !privileged(row.role)) throw new HttpError(403, "forbidden");
	if (!(pilotSessionAllowed && hostedPilot()) && !localOtpOptional() && !await elevated(db, app, actor, row)) throw new HttpError(403, "step_up_required");
	return row;
}
async function accessFor(db, app, actor, permission, scope) {
	const row = await current(db, app, actor);
	if (!permits(row, permission, scope ?? row.scope)) throw new HttpError(403, "forbidden");
	if (!localOtpOptional() && !hostedPilot() && privileged(row.role) && !await elevated(db, app, actor, row)) throw new HttpError(403, "step_up_required");
	return row;
}
function sms() {
	if (required("SMS_VERIFICATION_PROVIDER") !== "twilio") throw new Error("Unsupported SMS provider");
	return twilioVerify(required("SMS_PROVIDER_SERVICE_ID"), required("SMS_PROVIDER_API_KEY"), required("SMS_PROVIDER_API_SECRET"));
}
function invitations() {
	if (required("EMAIL_DELIVERY_PROVIDER") !== "resend") throw new Error("Unsupported mail provider");
	return resendEmail(required("EMAIL_PROVIDER_API_KEY"), required("EMAIL_FROM"));
}
const purposeSchema = z.enum(["mobile", "stepup"]);
const verification = z.strictObject({ purpose: purposeSchema });
const check = z.strictObject({
	purpose: purposeSchema,
	challenge: uuid,
	code
});
const invitation = z.strictObject({
	id: uuid,
	email,
	role: role.exclude(["SUPER_ADMIN"]),
	scope: z.string().min(1).max(100)
});
const change = z.discriminatedUnion("operation", [z.strictObject({
	target: uuid,
	operation: z.enum(["approve", "assign"]),
	role,
	scope: z.string().min(1).max(100)
}), z.strictObject({
	target: uuid,
	operation: z.enum([
		"reject",
		"suspend",
		"deactivate",
		"reactivate",
		"reopen"
	]),
	reason: z.enum([
		"reviewed",
		"policy",
		"requested",
		"security"
	])
})]);
const permissionChange = z.strictObject({
	role: role.exclude(["SUPER_ADMIN"]),
	permissions: z.array(z.string().max(100)).max(100),
	expected: z.array(z.string().max(100)).max(100).optional()
});
const invitationSession = z.strictObject({ token: z.string().regex(/^[\da-f-]{36}\.[\w-]{43}$/) });
function inviteSignature(app, id) {
	return digest("INVITE_TOKEN_HMAC_KEY", `${app}:${id}`);
}
function verifiedInvite(app, token) {
	const parsed = invitationSession.safeParse({ token });
	if (!parsed.success) throw new HttpError(400, "invalid_invitation");
	const [id, signature] = parsed.data.token.split(".");
	const expected = inviteSignature(app, id);
	if (!uuid.safeParse(id).success || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new HttpError(400, "invalid_invitation");
	return id;
}
function inviteCookie(value, age) {
	return new Headers({ "Set-Cookie": `__Host-uam-invitation=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${age}` });
}
function subjectScope(config, fields) {
	const requested = config.scopeField && fields[config.scopeField];
	return typeof requested === "string" && requested !== "*" && config.scopes.includes(requested) ? requested : "unassigned";
}
async function saveTopic(tx, id, data) {
	if (!data.topic) return;
	if ((await tx.query(`INSERT INTO uam.request_topics(request_id,topic,custom_text)
    SELECT $1,code,$3 FROM uam.learning_topics WHERE code=$2 AND enabled`, [
		id,
		data.topic,
		data.topicText ?? null
	])).rowCount !== 1) throw new HttpError(400, "invalid_topic");
}
function uamEndpoint(config) {
	const app = config.key;
	return endpoint$1(async (request, trace) => {
		const route = action(request);
		guard(request, [
			"status",
			"admin",
			"audit",
			"learning-topics"
		].includes(route ?? "") ? "GET" : "POST");
		assertReady(config.noticeVersion);
		if (app === "niche-of-truth" && route === "learning-topics") {
			if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, "quran_pilot_unavailable");
			return json({ topics: (await database().query("SELECT code,label FROM uam.learning_topics WHERE enabled ORDER BY position,code")).rows });
		}
		if (app === "niche-of-truth" && route === "public-quran-register") {
			if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, "quran_pilot_unavailable");
			const delivery = await input(request, deliveryRegistration);
			const data = {
				...delivery,
				district: districtKey(delivery.state, delivery.district),
				area: `PIN ${delivery.pin} · Quran with ${delivery.translation}`
			};
			if (!await transaction(async (tx) => {
				if (!await allowRate(tx, `quran:public:${app}:global`, 600, 120)) return false;
				if (!await allowRate(tx, `quran:public:${app}:network:${networkKey(request)}`, 600, 20)) return false;
				return allowRate(tx, `quran:public:${app}:phone:${data.phone}`, 3600, 5);
			})) throw new HttpError(429, "try_again_later");
			let added = false;
			const response = await transaction(async (tx) => {
				await lockApp(tx, app);
				if (!lookupPin(data.pin, data.district, data.state)) throw new HttpError(400, "invalid_pin");
				if (await one(tx, `SELECT 1 FROM public.recipients r JOIN public.quran_requests q ON q.recipient_id=r.id
          WHERE (r.normalized_phone=$1 OR regexp_replace(r.phone, '[^0-9]', '', 'g')=$1)
          AND q.status<>'CANCELLED' LIMIT 1`, [data.phone.slice(1)])) return json({ accepted: true }, 202);
				const recipient = await one(tx, `INSERT INTO public.recipients(full_name,gender,district,area,address,phone,normalized_phone)
          VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [
					data.fullName,
					data.gender ?? null,
					data.district,
					data.area,
					data.address ?? null,
					data.phone,
					data.phone.slice(1)
				]);
				if (!recipient) throw new HttpError(503, "service_unavailable");
				const created = await one(tx, `INSERT INTO public.quran_requests(recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status)
          VALUES($1,$2,$3,$4,now(),'STOCKIST','SUBMITTED') RETURNING id,public_reference`, [
					recipient.id,
					data.forFriend ? data.requesterName : data.fullName,
					data.forFriend ? data.requesterPhone : data.phone,
					data.forFriend
				]);
				if (!created) throw new HttpError(503, "service_unavailable");
				await saveTopic(tx, created.id, data);
				await tx.query("INSERT INTO uam.audit_events(app_key, trace_id, action, details) VALUES ($1,$2,$3,$4)", [
					app,
					trace,
					"quran_request_registered",
					JSON.stringify({
						request_id: created.id,
						source: "public",
						district: data.district
					})
				]);
				added = true;
				return json({ accepted: true }, 202);
			});
			if (added) afterRequest(app, data.district);
			return response;
		}
		if (route === "invitation-session") {
			const data = await input(request, invitationSession);
			const id = verifiedInvite(app, data.token);
			if (!await one(database(), "SELECT id FROM uam.invitations WHERE app_key=$1 AND id=$2 AND redeemed_at IS NULL AND expires_at>now()", [app, id])) throw new HttpError(400, "invalid_invitation");
			return json({ ok: true }, 200, inviteCookie(data.token, 86400));
		}
		let actor;
		try {
			actor = await identity(request);
		} catch (error) {
			if (route === "status" && (localOtpOptional() || hostedPilot()) && error instanceof HttpError && error.status === 401) return json({
				authenticated: false,
				otpRequired: false
			});
			throw error;
		}
		const db = database();
		if (hostedPilot() && route !== "status" && route !== "register" && !active(await current(db, app, actor))) throw new HttpError(403, "forbidden");
		if (app === "niche-of-truth" && route === "alerts") {
			const row = await accessFor(db, app, actor, "Q02", null);
			return alerts(request, app, row, actor.sessionId, actor.expiresAt);
		}
		if (app === "niche-of-truth" && route === "event-distribution") {
			if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, "quran_pilot_unavailable");
			const data = await input(request, eventInput);
			return transaction(async (tx) => {
				await lockApp(tx, app);
				const row = await accessFor(tx, app, actor, eventPermission(data), null);
				return json(await eventDistribution(tx, app, row, actor, data, trace));
			});
		}
		if (app === "niche-of-truth" && route === "street-dawa") {
			if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, "quran_pilot_unavailable");
			const data = await input(request, streetInput);
			return transaction(async (tx) => {
				await lockApp(tx, app);
				const row = await accessFor(tx, app, actor, streetPermission(data), null);
				return json(await streetDawa(tx, app, row, actor, data, trace));
			});
		}
		if (app === "niche-of-truth" && route === "quran-edit") {
			if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, "quran_pilot_unavailable");
			const data = await input(request, editInput);
			return transaction(async (tx) => {
				await lockApp(tx, app);
				const row = await accessFor(tx, app, actor, "Q04", null);
				const result = await editRequest(tx, row, data, trace);
				if (result.changed?.length) await audit(tx, app, trace, row.id, "quran_request_edited", void 0, {
					request_id: data.id,
					fields: result.changed
				});
				return json(result);
			});
		}
		if (app === "niche-of-truth" && route === "quran-operations") {
			if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, "quran_pilot_unavailable");
			const data = await input(request, operations);
			return transaction(async (tx) => {
				await lockApp(tx, app);
				const row = await accessFor(tx, app, actor, operationPermission(data), null);
				return json(await stockOperations(tx, app, row, actor, data, trace));
			});
		}
		if (config.key === "niche-of-truth" && [
			"quran-register",
			"quran-summary",
			"quran-requests",
			"quran-pending"
		].includes(route ?? "")) {
			if (!localOtpOptional() && !hostedPilot()) throw new HttpError(503, "quran_pilot_unavailable");
			const permission = route === "quran-register" ? "Q03" : route === "quran-summary" ? "Q01" : route === "quran-pending" ? "Q09" : "Q02";
			if (route === "quran-register") {
				const delivery = await input(request, deliveryRegistration);
				const data = {
					...delivery,
					district: districtKey(delivery.state, delivery.district),
					area: `PIN ${delivery.pin} · Quran with ${delivery.translation}`
				};
				const response = await transaction(async (tx) => {
					await lockApp(tx, app);
					const row = await accessFor(tx, app, actor, permission, data.district);
					if (!await allowRate(tx, `quran:register:${app}:${row.id}`, 600, 30)) throw new HttpError(429, "try_again_later");
					if (!lookupPin(data.pin, data.district, data.state)) throw new HttpError(400, "invalid_pin");
					if (await one(tx, `SELECT 1 FROM public.recipients r JOIN public.quran_requests q ON q.recipient_id=r.id
            WHERE (r.normalized_phone=$1 OR regexp_replace(r.phone, '[^0-9]', '', 'g')=$1)
            AND q.status<>'CANCELLED' LIMIT 1`, [data.phone.slice(1)])) throw new HttpError(409, "quran_duplicate");
					const recipient = await one(tx, `INSERT INTO public.recipients(full_name,gender,district,area,address,phone,normalized_phone)
            VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [
						data.fullName,
						data.gender ?? null,
						data.district,
						data.area,
						data.address ?? null,
						data.phone,
						data.phone.slice(1)
					]);
					if (!recipient) throw new HttpError(503, "service_unavailable");
					const created = await one(tx, `INSERT INTO public.quran_requests(recipient_id,requester_name,requester_phone,for_friend,consent_recorded_at,method,status)
            VALUES($1,$2,$3,$4,now(),'STOCKIST','SUBMITTED') RETURNING id,public_reference,status`, [
						recipient.id,
						data.forFriend ? data.requesterName : data.fullName,
						data.forFriend ? data.requesterPhone : data.phone,
						data.forFriend
					]);
					if (!created) throw new HttpError(503, "service_unavailable");
					await saveTopic(tx, created.id, data);
					await audit(tx, app, trace, row.id, "quran_request_registered", void 0, {
						request_id: created.id,
						source: "assisted",
						district: data.district
					});
					return json({
						reference: created.public_reference,
						status: created.status
					}, 201);
				});
				afterRequest(app, data.district);
				return response;
			}
			const data = await input(request, quranRead);
			return transaction(async (tx) => {
				await lockApp(tx, app);
				const row = await accessFor(tx, app, actor, permission, null);
				const scope = row.role === "SUPER_ADMIN" ? "*" : row.scope;
				if (scope !== "*" && !quranDistricts.includes(scope)) throw new HttpError(403, "forbidden");
				if (route === "quran-summary") return json({ counts: (await tx.query(`SELECT q.status::text AS status, count(*)::int AS total FROM ${requestLedger}
            JOIN public.recipients r ON r.id=q.recipient_id WHERE ($1='*' OR lower(trim(r.district))=lower($1)) GROUP BY q.status ORDER BY q.status`, [scope])).rows });
				const contact = permits(row, "Q11", row.scope);
				const canReadAddress = contact && (await tx.query("SELECT has_column_privilege('public.recipients','address','SELECT') AS ok")).rows[0]?.ok;
				const items = (await tx.query(`SELECT q.id,q.public_reference,q.status::text AS status,q.method::text AS method,q.created_at,
          r.full_name,r.district,r.area,${canReadAddress ? "r.address" : "NULL::text"} AS delivery_address,CASE WHEN $3::boolean THEN
            (SELECT coalesce(rt.custom_text,lt.label) FROM uam.request_topics rt JOIN uam.learning_topics lt ON lt.code=rt.topic WHERE rt.request_id=q.id::text)
            ELSE NULL END AS learning,CASE WHEN $3::boolean THEN r.phone ELSE NULL END AS phone
          FROM ${requestLedger} JOIN public.recipients r ON r.id=q.recipient_id
          WHERE ($1='*' OR lower(trim(r.district))=lower($1)) AND (NOT $2::boolean OR q.status IN ('ASSIGNED','CONTACTED','AWAITING_COLLECTION'))
          AND ($4::text='' OR q.public_reference=$4) ${requestWindow}`, [
					scope,
					route === "quran-pending",
					contact,
					data.reference ?? "",
					data.status ?? "ALL",
					data.sort ?? (route === "quran-pending" ? "ASSIGNED" : "SUBMITTED"),
					(data.page ?? 0) * 100,
					data.recipientName ?? ""
				])).rows;
				for (const item of items) {
					item.can_edit = route === "quran-requests" && editable(item.status) && canEdit(row, item.district);
					const info = parseDelivery(item.area);
					if (contact && ["STOCKIST", "BY_POST"].includes(item.method) && item.status !== "CANCELLED") item.can_print = true;
					if (!info) continue;
					if (contact) item.postal_pin = info.pin;
					item.translation_language = info.language;
					item.area = contact ? "PIN " + info.pin : "";
				}
				return json({
					items: items.slice(0, 100),
					truncated: items.length > 100
				});
			});
		}
		if (route === "status") {
			const row = await member(db, app, actor);
			if (hostedPilot() && (!row || !active(row))) return json({
				registered: !!row,
				name: actor.name,
				email: actor.email,
				emailVerified: actor.emailVerified,
				emailBound: row?.emailBound ?? false,
				otpRequired: false,
				mobileVerified: row?.mobileVerified ?? false,
				state: row?.state,
				role: null,
				active: false,
				permissions: [],
				stepUp: false
			});
			return json({
				registered: !!row,
				name: actor.name,
				email: actor.email,
				emailVerified: actor.emailVerified,
				emailBound: row?.emailBound ?? false,
				otpRequired: !localOtpOptional() && !hostedPilot(),
				mobileVerified: row?.mobileVerified ?? false,
				state: row?.state,
				role: row?.role,
				active: !!row && active(row),
				permissions: row?.permissions ?? [],
				stepUp: !!row && privileged(row.role) && await elevated(db, app, actor, row)
			});
		}
		if (route === "register") {
			if (!actor.emailVerified && !localOtpOptional()) throw new HttpError(403, "email_verification_required");
			const schema = registrationSchema(config);
			const data = app === "niche-of-truth" ? {
				...await input(request, schema.omit({ requestedRole: true })),
				requestedRole: "WELL_WISHER"
			} : await input(request, schema);
			const destination = phone.safeParse(data.fields[config.contactField]);
			if (!destination.success) throw new HttpError(400, "invalid_input");
			const token = request.headers.get("cookie")?.split(";").map((value) => value.trim()).find((value) => value.startsWith("__Host-uam-invitation="))?.slice(22);
			await transaction(async (tx) => {
				await lockApp(tx, app);
				if (await member(tx, app, actor)) return;
				let scope = subjectScope(config, data.fields);
				let proposal = null;
				let inviteId;
				if (token) {
					if (!actor.emailVerified) throw new HttpError(403, "email_verification_required");
					const id = verifiedInvite(app, token);
					const invite = await one(tx, `SELECT id, role, scope FROM uam.invitations
            WHERE app_key=$1 AND id=$2 AND email=$3 AND redeemed_at IS NULL AND expires_at>now() FOR UPDATE`, [
						app,
						id,
						actor.email
					]);
					if (!invite) throw new HttpError(400, "invalid_invitation");
					scope = invite.scope;
					proposal = invite.role;
					inviteId = invite.id;
				}
				const created = await one(tx, `INSERT INTO uam.members
          (app_key,auth_issuer,auth_subject,email,mobile,profile,requested_role,proposed_role,scope)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING RETURNING id`, [
					app,
					actor.issuer,
					actor.id,
					actor.email,
					destination.data,
					JSON.stringify(data.fields),
					data.requestedRole,
					proposal,
					scope
				]);
				if (!created) throw new HttpError(409, "membership_conflict");
				await tx.query("INSERT INTO uam.consent_receipts (app_key,member_id,notice_version,locale) VALUES ($1,$2,$3,$4)", [
					app,
					created.id,
					data.noticeVersion,
					data.locale
				]);
				if (inviteId) await tx.query("UPDATE uam.invitations SET redeemed_by=$3, redeemed_at=now() WHERE app_key=$1 AND id=$2", [
					app,
					inviteId,
					created.id
				]);
				await audit(tx, app, trace, created.id, "access_requested", created.id);
			});
			return json({ ok: true }, 200, inviteCookie("", 0));
		}
		if (route === "send-code" || route === "check-code") {
			if (localOtpOptional()) throw new HttpError(403, "verification_unavailable");
			const data = route === "send-code" ? await input(request, verification) : await input(request, check);
			const provider = sms();
			const row = await current(db, app, actor);
			if (data.purpose === "mobile" ? row.state !== "PENDING" || row.mobileVerified : !active(row) || !privileged(row.role)) throw new HttpError(403, "verification_unavailable");
			if (route === "send-code") {
				const keys = [
					[
						`${app}:sms:member:${row.id}`,
						60,
						1
					],
					[
						`${app}:sms:destination:${row.mobile}`,
						3600,
						5
					],
					[
						`${app}:sms:network:${networkKey(request)}`,
						3600,
						30
					]
				];
				for (const [key, seconds, limit] of keys) if (!await allowRate(db, key, seconds, limit)) throw new HttpError(429, "try_again_later");
				const issued = await one(db, `INSERT INTO uam.challenges
          (app_key,member_id,purpose,session_id,security_version,destination) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [
					app,
					row.id,
					data.purpose,
					actor.sessionId,
					row.security_version,
					row.mobile
				]);
				const reference = await provider.startVerification(row.mobile);
				await db.query("UPDATE uam.challenges SET provider_ref=$3 WHERE app_key=$1 AND id=$2", [
					app,
					issued.id,
					reference
				]);
				return json({ challenge: issued.id });
			}
			if (!("code" in data) || typeof data.code !== "string" || !("challenge" in data)) throw new HttpError(400, "invalid_input");
			if (!await allowRate(db, `${app}:check:destination:${row.mobile}`, 900, 20)) throw new HttpError(429, "try_again_later");
			const attempt = await one(db, `UPDATE uam.challenges SET attempts=attempts+1
        WHERE app_key=$1 AND id=$2 AND member_id=$3 AND purpose=$4 AND session_id=$5 AND security_version=$6
        AND destination=$7 AND expires_at>now() AND consumed_at IS NULL AND provider_ref IS NOT NULL AND attempts<5 RETURNING provider_ref`, [
				app,
				data.challenge,
				row.id,
				data.purpose,
				actor.sessionId,
				row.security_version,
				row.mobile
			]);
			if (!attempt || !await provider.checkVerification(attempt.provider_ref, row.mobile, data.code)) throw new HttpError(400, "invalid_code");
			await transaction(async (tx) => {
				await lockApp(tx, app);
				const latest = await current(tx, app, actor);
				if (latest.id !== row.id || latest.mobile !== row.mobile || latest.security_version !== row.security_version || (data.purpose === "mobile" ? latest.state !== "PENDING" : !active(latest) || !privileged(latest.role))) throw new HttpError(409, "verification_changed");
				if (!await one(tx, `UPDATE uam.challenges SET consumed_at=now() WHERE app_key=$1 AND id=$2 AND consumed_at IS NULL
          AND expires_at>now() RETURNING id`, [app, data.challenge])) throw new HttpError(400, "invalid_code");
				if (data.purpose === "mobile") await tx.query("UPDATE uam.members SET mobile_verified_at=now(), updated_at=now() WHERE app_key=$1 AND id=$2", [app, row.id]);
				await audit(tx, app, trace, row.id, data.purpose === "mobile" ? "mobile_verified" : "step_up_verified", row.id);
			});
			return json({ ok: true });
		}
		if (route === "admin" || route === "audit") {
			const row = await manage(db, app, actor, route === "admin");
			if (route === "audit") {
				if (row.role !== "SUPER_ADMIN") throw new HttpError(403, "forbidden");
				return json({ events: (await db.query(`SELECT id, actor_id, target_id, action, details, trace_id, created_at
          FROM uam.audit_events WHERE app_key=$1 ORDER BY id DESC LIMIT 100`, [app])).rows });
			}
			if (!permits(row, "users.list", row.scope)) throw new HttpError(403, "forbidden");
			const result = await db.query(`SELECT id, state, proposed_role, assigned_role, scope, mobile_verified_at IS NOT NULL AS mobile_verified,
        profile->>$4 AS name, created_at FROM uam.members WHERE app_key=$1 AND ($2='*' OR scope=$2) AND
        ($3 OR (assigned_role IS NULL OR assigned_role NOT IN ('ADMIN','SUPER_ADMIN')) AND proposed_role IS DISTINCT FROM 'ADMIN')
        AND ($5::boolean = false OR state='PENDING') ORDER BY (state='PENDING') DESC, created_at DESC, id LIMIT 100`, [
				app,
				row.scope,
				row.role === "SUPER_ADMIN",
				config.displayNameField,
				hostedPilot()
			]);
			const grid = (!hostedPilot() || app === "niche-of-truth") && row.role === "SUPER_ADMIN" ? (await db.query("SELECT role, permission FROM uam.role_permissions WHERE app_key=$1 ORDER BY role,permission", [app])).rows : [];
			return json({
				members: result.rows,
				grid,
				otpRequired: !localOtpOptional() && !hostedPilot()
			});
		}
		if (route === "member-detail") {
			const data = await input(request, z.strictObject({ id: uuid }));
			return transaction(async (tx) => {
				await lockApp(tx, app);
				const row = await manage(tx, app, actor, true);
				const target = await one(tx, "SELECT id, state, scope, assigned_role, proposed_role, profile, email FROM uam.members WHERE app_key=$1 AND id=$2", [app, data.id]);
				if (!target || hostedPilot() && target.state !== "PENDING" || !canManage(row, "users.profile.read", target.scope, target.assigned_role ?? target.proposed_role)) throw new HttpError(403, "forbidden");
				await audit(tx, app, trace, row.id, "member_profile_viewed", target.id);
				return json({
					profile: target.profile,
					email: target.email
				});
			});
		}
		if (route === "invite") {
			const data = await input(request, invitation);
			if (!config.scopes.includes(data.scope)) throw new HttpError(400, "invalid_scope");
			const mail = invitations();
			const token = `${data.id}.${inviteSignature(app, data.id)}`;
			await transaction(async (tx) => {
				await lockApp(tx, app);
				const row = await manage(tx, app, actor);
				if (!canManage(row, "users.invite", data.scope, data.role)) throw new HttpError(403, "forbidden");
				if (await one(tx, `INSERT INTO uam.invitations(app_key,id,email,role,scope,created_by)
          VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING id`, [
					app,
					data.id,
					data.email,
					data.role,
					data.scope,
					row.id
				])) await audit(tx, app, trace, row.id, "invitation_created", void 0, {
					inviteId: data.id,
					role: data.role,
					scope: data.scope
				});
				else if (!await one(tx, `SELECT id FROM uam.invitations WHERE app_key=$1 AND id=$2 AND email=$3 AND role=$4 AND scope=$5
          AND created_by=$6 AND redeemed_at IS NULL AND expires_at>now()`, [
					app,
					data.id,
					data.email,
					data.role,
					data.scope,
					row.id
				])) throw new HttpError(409, "invitation_conflict");
			});
			await mail.sendInvitation({
				to: data.email,
				origin: appOrigin(),
				token,
				id: data.id
			});
			return json({ ok: true });
		}
		if (route === "permissions") {
			const data = await input(request, permissionChange);
			if (data.permissions.some((permission) => !config.permissions.includes(permission))) throw new HttpError(400, "invalid_permission");
			await transaction(async (tx) => {
				await lockApp(tx, app);
				const pilot = hostedPilot() && app === "niche-of-truth";
				const row = await manage(tx, app, actor, pilot);
				if (row.role !== "SUPER_ADMIN") throw new HttpError(403, "forbidden");
				if (pilot || data.expected) {
					const saved = await tx.query("SELECT permission FROM uam.role_permissions WHERE app_key=$1 AND role=$2", [app, data.role]);
					const expected = new Set(data.expected);
					if (!data.expected || saved.rows.length !== expected.size || saved.rows.some((p) => !expected.has(p.permission))) throw new HttpError(409, "permissions_stale");
				}
				await tx.query("DELETE FROM uam.role_permissions WHERE app_key=$1 AND role=$2", [app, data.role]);
				await tx.query("INSERT INTO uam.role_permissions(app_key,role,permission) SELECT $1,$2,unnest($3::text[])", [
					app,
					data.role,
					[...new Set(data.permissions)]
				]);
				await audit(tx, app, trace, row.id, "permissions_updated", void 0, {
					role: data.role,
					permissions: [...new Set(data.permissions)]
				});
			});
			return json({ ok: true });
		}
		if (route === "member-change") {
			const data = await input(request, change);
			await transaction(async (tx) => {
				await lockApp(tx, app);
				if (hostedPilot() && data.operation !== "reject" && (data.operation !== "approve" || data.role === "SUPER_ADMIN" || data.role === "ADMIN" && app !== "niche-of-truth")) throw new HttpError(403, "forbidden");
				const row = await manage(tx, app, actor, true);
				const target = await one(tx, `SELECT id, scope, state, assigned_role, proposed_role, mobile_verified_at FROM uam.members
          WHERE app_key=$1 AND id=$2 FOR UPDATE`, [app, data.target]);
				if (!target) throw new HttpError(404, "member_not_found");
				if (hostedPilot() && (target.state !== "PENDING" || privileged(target.proposed_role) || privileged(target.assigned_role))) throw new HttpError(403, "forbidden");
				const operation = data.operation;
				const permission = [
					"approve",
					"reject",
					"reopen"
				].includes(operation) ? "users.approve" : operation === "assign" ? "users.assign" : "users.lifecycle";
				if (row.id === target.id || !canManage(row, permission, target.scope, target.assigned_role ?? target.proposed_role)) throw new HttpError(403, "forbidden");
				if (target.assigned_role === "SUPER_ADMIN" && target.state === "ACTIVE") {
					if (!await one(tx, `SELECT 1 FROM uam.members WHERE app_key=$1 AND id<>$2 AND state='ACTIVE' AND assigned_role='SUPER_ADMIN' LIMIT 1`, [app, target.id])) throw new HttpError(409, "last_super_admin");
				}
				if ("role" in data) {
					if (app === "niche-of-truth" && (data.role === "SUPER_ADMIN" || data.role === "ADMIN" && row.role !== "SUPER_ADMIN")) throw new HttpError(403, "forbidden");
					if (!config.scopes.includes(data.scope) || data.role === "SUPER_ADMIN" && data.scope !== "*") throw new HttpError(400, "invalid_scope");
					if (!canManage(row, permission, data.scope, data.role)) throw new HttpError(403, "forbidden");
					if (operation === "approve" && target.state === "ACTIVE" && target.assigned_role === data.role && target.scope === data.scope) return;
					if ((operation === "approve" ? target.state !== "PENDING" : target.state !== "ACTIVE") || !target.mobile_verified_at && !localOtpOptional() && !(hostedPilot() && operation === "approve")) throw new HttpError(409, "invalid_transition");
					await tx.query(`UPDATE uam.members SET state='ACTIVE', assigned_role=$3, scope=$4, approved_at=now(), approved_by=$5,
            security_version=security_version+1, updated_at=now() WHERE app_key=$1 AND id=$2`, [
						app,
						target.id,
						data.role,
						data.scope,
						row.id
					]);
				} else {
					const [from, to] = {
						reject: ["PENDING", "REJECTED"],
						suspend: ["ACTIVE", "SUSPENDED"],
						deactivate: ["ACTIVE", "DEACTIVATED"],
						reactivate: ["SUSPENDED", "ACTIVE"],
						reopen: ["REJECTED", "PENDING"]
					}[data.operation];
					if (target.state === to) return;
					if (target.state !== from && !(operation === "deactivate" && target.state === "SUSPENDED") && !(operation === "reopen" && target.state === "DEACTIVATED")) throw new HttpError(409, "invalid_transition");
					await tx.query(`UPDATE uam.members SET state=$3, security_version=security_version+1,
            approved_at=CASE WHEN $3='DEACTIVATED' THEN NULL ELSE approved_at END,
            mobile_verified_at=CASE WHEN state='DEACTIVATED' AND $3='PENDING' THEN NULL ELSE mobile_verified_at END,
            updated_at=now() WHERE app_key=$1 AND id=$2`, [
						app,
						target.id,
						to
					]);
				}
				await audit(tx, app, trace, row.id, `member_${operation}`, target.id, "role" in data ? {
					role: data.role,
					scope: data.scope
				} : { reason: data.reason });
			});
			return json({ ok: true });
		}
		throw new HttpError(404, "not_found");
	});
}
// apps/uam-web/api/uam/[action].ts
const GET = uamEndpoint(appConfig);
const POST = GET;
export { GET, POST };
