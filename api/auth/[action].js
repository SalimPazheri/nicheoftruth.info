import "web-push";
import "@vercel/functions";
import { z } from "zod";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { Pool } from "pg";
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
z.enum(roles);
const email = z.email().max(254).transform((value) => value.toLowerCase());
const phone = z.string().regex(/^\+[1-9]\d{7,14}$/);
z.uuid();
const code = z.string().regex(/^\d{4,10}$/);
// packages/uam-core/policy.ts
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
z.discriminatedUnion("op", [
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
async function revokeAlerts(session) {
	if (hostedPilot()) await database().query("DELETE FROM uam.nqt_push WHERE sid=$1", [hash(session)]);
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
const authRoutes = {
	"sign-in": {
		path: "sign-in/email",
		schema: z.strictObject({
			email,
			password: z.string().min(1).max(128)
		})
	},
	"sign-up": {
		path: "sign-up/email",
		schema: z.strictObject({
			email,
			name: z.string().trim().min(1).max(160),
			password: z.string().min(8).max(128)
		})
	},
	"sign-out": {
		path: "sign-out",
		schema: z.strictObject({})
	},
	"forgot-password": {
		path: "request-password-reset",
		schema: z.strictObject({ email })
	},
	"reset-password": {
		path: "reset-password",
		schema: z.strictObject({
			token: z.string().min(1).max(1024),
			newPassword
		})
	},
	"resend-email": {
		path: "send-verification-email",
		schema: z.strictObject({ email })
	},
	"send-email-code": {
		path: "email-otp/send-verification-otp",
		schema: z.strictObject({ email })
	},
	"verify-email-code": {
		path: "email-otp/verify-email",
		schema: z.strictObject({
			email,
			otp: code
		})
	}
};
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
const authEndpoint = endpoint$1(async (request) => {
	guard(request, "POST");
	const name = action(request);
	if (!name || !Object.hasOwn(authRoutes, name)) throw new HttpError(404, "not_found");
	const route = authRoutes[name];
	const body = await input(request, route.schema);
	if (name !== "sign-out") {
		const networkAllowed = await allowRate(database(), `auth:${name}:network:${networkKey(request)}`, 600, 40);
		const addressAllowed = !body.email || await allowRate(database(), `auth:${name}:email:${body.email}`, 600, 10);
		if (!networkAllowed || !addressAllowed) throw new HttpError(429, "try_again_later");
	}
	if (name === "sign-in" || name === "sign-up" || name === "resend-email") body.callbackURL = `${appOrigin()}/`;
	if (name === "forgot-password") body.redirectTo = `${appOrigin()}/?reset=1`;
	if (name === "send-email-code") body.type = "email-verification";
	if (name === "sign-out") try {
		await revokeAlerts((await identity(request)).sessionId);
	} catch {}
	const result = await authCall(request, route.path, body);
	if (result.status >= 500 || result.status >= 300 && result.status < 400) throw new HttpError(503, "auth_unavailable");
	if (result.status === 429) throw new HttpError(429, "try_again_later");
	if (result.status === 404 && (name === "send-email-code" || name === "verify-email-code")) throw new HttpError(503, "email_code_unavailable");
	if (name === "forgot-password" || name === "resend-email") return json({ ok: true });
	if (name === "verify-email-code" && !result.ok) throw new HttpError(400, "invalid_code");
	if (!result.ok) throw new HttpError(name === "sign-in" ? 401 : 400, name === "sign-in" ? "sign_in_failed" : "auth_request_failed");
	const headers = new Headers();
	for (const cookie of result.headers.getSetCookie()) {
		if (!cookie.startsWith(`${upstreamSession}=`)) continue;
		if (!/;\s*HttpOnly(?:;|$)/i.test(cookie) || !/;\s*Secure(?:;|$)/i.test(cookie)) continue;
		const values = cookie.slice(32).split(";");
		const attributes = values.slice(1).filter((value) => /^\s*(?:max-age|expires)=/i.test(value));
		headers.append("Set-Cookie", [
			`${hostSession}${values[0]}`,
			"Path=/",
			"Secure",
			"HttpOnly",
			"SameSite=Lax",
			...attributes
		].join("; "));
	}
	if (name === "sign-in" && !headers.has("Set-Cookie")) throw new HttpError(503, "auth_unavailable");
	if (name === "sign-out") headers.set("Set-Cookie", `${hostSession}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`);
	return json({ ok: true }, 200, headers);
});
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
// integrations/niche-of-truth/config.ts
const text = (limit) => z.string().trim().min(1).max(limit);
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
			validate: text(160)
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
			validate: text(160)
		},
		district: {
			label: "District",
			type: "text",
			required: true,
			validate: z.enum(districts)
		}
	}
};
// apps/uam-web/api/auth/[action].ts
const POST = endpoint$1(async (request) => {
	assertReady(appConfig.noticeVersion);
	return authEndpoint(request);
});
export { POST };
