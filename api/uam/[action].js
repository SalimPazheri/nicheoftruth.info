import { z } from "zod";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import webpush from "web-push";
import { waitUntil } from "@vercel/functions";
import { Pool } from "pg";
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
				if (!(/* @__PURE__ */ new RegExp("^/api/(auth/(sign-in|sign-out|sign-up|forgot-password|reset-password|resend-email|send-email-code|verify-email-code)|uam/(learning-topics|alerts|status|register|admin|member-detail|member-change|public-quran-register|quran-(operations|register|summary|requests|pending)|event-distribution|street-dawa))$")).test(path)) throw new HttpError(403, "pilot_restricted");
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
	password: newPassword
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
const quranRead = z.strictObject({ reference: z.string().trim().max(100).optional() });
// packages/uam-neon/quran-operations.ts
const text$1 = (n) => z.string().trim().min(1).max(n);
const district = z.string().refine((s) => quranDistricts.includes(s));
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
		locality: text$1(150),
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
	deliver: "Q07"
}[d.operation];
function inScope(row, permission, value) {
	const canonical = quranDistricts.find((d) => d.toLowerCase() === value.trim().toLowerCase());
	return !!canonical && permits(row, permission, canonical);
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
		const stockists = view === "Q06" || view === "Q07" ? [] : (await tx.query(`SELECT ${stockCols} FROM public.stockists WHERE ($1='*' OR lower(trim(district))=lower($1)) ORDER BY district,title LIMIT 250`, [scope])).rows;
		if (view.startsWith("S")) return { stockists };
		return {
			stockists,
			items: (await tx.query(`SELECT q.id,q.public_reference,q.status::text AS status,r.full_name,r.district,r.area,q.stockist_id,s.title AS stockist_title, a.member_id AS assigned_member_id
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
			])).rows,
			volunteers: view === "Q06" ? (await tx.query(`SELECT m.id,COALESCE(m.profile->>'fullName','Volunteer') AS name,m.scope FROM uam.members m WHERE m.app_key=$1 AND m.state='ACTIVE' AND m.approved_at IS NOT NULL AND m.assigned_role='VOLUNTEER' AND ($2='*' OR m.scope=$2) AND EXISTS(SELECT 1 FROM uam.role_permissions p WHERE p.app_key=m.app_key AND p.role=m.assigned_role AND p.permission='Q07') ORDER BY name LIMIT 200`, [app, scope])).rows : []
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
		const s = await one(tx, `INSERT INTO public.stockists(title,district,locality,address,contact_name,contact_phone,stockist_type,is_prime,active,on_hand,reserved) VALUES($1,$2,$3,$4,$5,$6,$7,false,true,0,0) RETURNING id`, [
			data.title,
			data.district,
			data.locality,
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
				await reservation(s, r);
				if (s.on_hand < 1) conflict$2("insufficient_stock");
				if (await one(tx, "SELECT 1 FROM public.handovers WHERE recipient_id=$1 OR request_id=$2", [r.recipient_id, r.id])) conflict$2("recipient_already_received");
				await tx.query(`INSERT INTO public.handovers(request_id,recipient_id,method,confirmed_by,notes) VALUES($1,$2,'STOCKIST',$3,'Physical delivery confirmed in UAM')`, [
					r.id,
					r.recipient_id,
					actor
				]);
				await tx.query("UPDATE public.stockists SET on_hand=on_hand-1,reserved=reserved-1 WHERE id=$1", [s.id]);
				await move(s.id, "HANDOVER", -1, r.id, "Physical handover");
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
		].includes(data.view) ? (await tx.query(`SELECT q.id,q.public_reference,q.status::text,r.full_name,r.district,r.area,q.event_id,e.title AS event_title FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id LEFT JOIN public.street_dawa_events e ON e.id=q.event_id WHERE ($1='*' OR (lower(trim(r.district))=lower($1) AND (e.id IS NULL OR lower(trim(e.district))=lower($1))))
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
async function manage(db, app, actor, pendingReview = false) {
	const row = await current(db, app, actor);
	if (!active(row) || !privileged(row.role)) throw new HttpError(403, "forbidden");
	if (!(pendingReview && hostedPilot()) && !localOtpOptional() && !await elevated(db, app, actor, row)) throw new HttpError(403, "step_up_required");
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
	permissions: z.array(z.string().max(100)).max(100)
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
			const data = await input(request, quranRegistration);
			if (!await transaction(async (tx) => {
				if (!await allowRate(tx, `quran:public:${app}:global`, 600, 120)) return false;
				if (!await allowRate(tx, `quran:public:${app}:network:${networkKey(request)}`, 600, 20)) return false;
				return allowRate(tx, `quran:public:${app}:phone:${data.phone}`, 3600, 5);
			})) throw new HttpError(429, "try_again_later");
			let added = false;
			const response = await transaction(async (tx) => {
				await lockApp(tx, app);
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
				const data = await input(request, quranRegistration);
				const response = await transaction(async (tx) => {
					await lockApp(tx, app);
					const row = await accessFor(tx, app, actor, permission, data.district);
					if (!await allowRate(tx, `quran:register:${app}:${row.id}`, 600, 30)) throw new HttpError(429, "try_again_later");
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
				if (route === "quran-summary") return json({ counts: (await tx.query(`SELECT q.status::text AS status, count(*)::int AS total FROM public.quran_requests q
            JOIN public.recipients r ON r.id=q.recipient_id WHERE ($1='*' OR lower(trim(r.district))=lower($1)) GROUP BY q.status ORDER BY q.status`, [scope])).rows });
				const contact = permits(row, "Q11", row.scope);
				const items = (await tx.query(`SELECT q.id,q.public_reference,q.status::text AS status,q.method::text AS method,q.created_at,
          r.full_name,r.district,r.area,CASE WHEN $3::boolean THEN
            (SELECT coalesce(rt.custom_text,lt.label) FROM uam.request_topics rt JOIN uam.learning_topics lt ON lt.code=rt.topic WHERE rt.request_id=q.id::text)
            ELSE NULL END AS learning,CASE WHEN $3::boolean THEN r.phone ELSE NULL END AS phone
          FROM public.quran_requests q JOIN public.recipients r ON r.id=q.recipient_id
          WHERE ($1='*' OR lower(trim(r.district))=lower($1)) AND (NOT $2::boolean OR q.status IN ('ASSIGNED','CONTACTED','AWAITING_COLLECTION'))
          AND ($4::text='' OR q.public_reference=$4) ORDER BY q.created_at DESC,q.id LIMIT 101`, [
					scope,
					route === "quran-pending",
					contact,
					data.reference ?? ""
				])).rows;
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
			const grid = !hostedPilot() && row.role === "SUPER_ADMIN" ? (await db.query("SELECT role, permission FROM uam.role_permissions WHERE app_key=$1 ORDER BY role,permission", [app])).rows : [];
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
				const row = await manage(tx, app, actor);
				if (row.role !== "SUPER_ADMIN") throw new HttpError(403, "forbidden");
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
