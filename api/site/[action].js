import { z } from "zod";
import "web-push";
import "@vercel/functions";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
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
z.strictObject({ reference: z.string().trim().max(100).optional() });
// packages/uam-neon/quran-operations.ts
const text$2 = (n) => z.string().trim().min(1).max(n);
const district$1 = z.string().refine((s) => quranDistricts.includes(s));
const qty = z.number().int().min(1).max(1e4);
const opId = uuid;
z.discriminatedUnion("operation", [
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
		title: text$2(160),
		district: district$1,
		locality: text$2(150),
		contactName: text$2(160),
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
		note: text$2(300)
	}),
	z.strictObject({
		operation: z.literal("transfer"),
		opId,
		stockistId: uuid,
		destinationId: uuid,
		quantity: qty,
		note: text$2(300),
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
z.discriminatedUnion("operation", [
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
// packages/uam-neon/street-dawa.ts
const text$1 = (n) => z.string().trim().min(1).max(n);
const date = z.iso.date();
const quantity = z.number().int().min(1).max(1e4);
z.discriminatedUnion("operation", [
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
		title: text$1(160),
		district: z.string().refine((s) => quranDistricts.includes(s)),
		location: text$1(160),
		start: date,
		end: date
	}),
	z.strictObject({
		operation: z.literal("edit"),
		opId: uuid,
		eventId: uuid,
		title: text$1(160),
		location: text$1(160),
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
async function accessFor(db, app, actor, permission, scope) {
	const row = await current(db, app, actor);
	if (!permits(row, permission, scope ?? row.scope)) throw new HttpError(403, "forbidden");
	if (!localOtpOptional() && !hostedPilot() && privileged(row.role) && !await elevated(db, app, actor, row)) throw new HttpError(403, "step_up_required");
	return row;
}
const purposeSchema = z.enum(["mobile", "stepup"]);
z.strictObject({ purpose: purposeSchema });
z.strictObject({
	purpose: purposeSchema,
	challenge: uuid,
	code
});
z.strictObject({
	id: uuid,
	email,
	role: role.exclude(["SUPER_ADMIN"]),
	scope: z.string().min(1).max(100)
});
z.discriminatedUnion("operation", [z.strictObject({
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
z.strictObject({
	role: role.exclude(["SUPER_ADMIN"]),
	permissions: z.array(z.string().max(100)).max(100)
});
z.strictObject({ token: z.string().regex(/^[\da-f-]{36}\.[\w-]{43}$/) });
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
const guideLanguages = [
	"en",
	"hi",
	"ml",
	"ar"
];
const guideIntentions = [
	"To learn",
	"To embrace Islam",
	"Need counseling",
	"Need Quran copy",
	"Other question"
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
// integrations/niche-of-truth/site-api.ts
const language = z.enum(guideLanguages);
const intention = z.enum(guideIntentions);
const district = z.enum(districts);
const name = z.string().trim().min(1).max(160);
z.strictObject({
	submission: uuid,
	name,
	phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,29}$/),
	district,
	message: z.string().trim().min(1).max(5e3)
});
const guideBody = z.strictObject({
	id: uuid.optional(),
	name,
	phone,
	languages: z.array(language).min(1).max(4),
	intentions: z.array(intention).min(1).max(5),
	active: z.boolean()
});
const siteAdmin = endpoint$1(async (request, trace) => {
	assertReady(appConfig.noticeVersion);
	const route = action(request);
	const app = appConfig.key;
	guard(request, route === "feedback" || route === "guides" ? "GET" : "POST");
	const actor = await identity(request);
	const db = database();
	if (route === "feedback") {
		const url = new URL(request.url);
		const selected = url.searchParams.get("district");
		const day = url.searchParams.get("date");
		if (selected && !district.safeParse(selected).success || day && !z.iso.date().safeParse(day).success) throw new HttpError(400, "invalid_filter");
		const row = await accessFor(db, app, actor, "feedback.read", selected);
		return json({ rows: (await db.query(`SELECT created_at, name, phone, district, message FROM niche.feedback_entries
      WHERE ($1::text IS NULL OR district=$1) AND ($2::date IS NULL OR (created_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Kolkata')
        AND created_at < (($2::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata')))
      AND ($3='*' OR district=$3) ORDER BY created_at DESC, id DESC LIMIT 200`, [
			selected || null,
			day || null,
			row.scope
		])).rows });
	}
	if (route === "guides") {
		await accessFor(db, app, actor, "guides.read", "*");
		return json({ rows: (await db.query(`SELECT id,name,phone,languages,intentions,is_active FROM niche.guide_numbers
      ORDER BY created_at DESC,id LIMIT 200`)).rows });
	}
	if (route === "guide-save" || route === "guide-remove") {
		const data = route === "guide-save" ? await input(request, guideBody) : await input(request, z.strictObject({ id: uuid }));
		await transaction(async (tx) => {
			await tx.query("SELECT app_key FROM uam.apps WHERE app_key=$1 FOR UPDATE", [app]);
			const row = await accessFor(tx, app, actor, "guides.manage", "*");
			const saved = "name" in data ? await one(tx, data.id ? "UPDATE niche.guide_numbers SET name=$1,phone=$2,languages=$3,intentions=$4,is_active=$5 WHERE id=$6 RETURNING id" : "INSERT INTO niche.guide_numbers(name,phone,languages,intentions,is_active) VALUES ($1,$2,$3,$4,$5) RETURNING id", [
				data.name,
				data.phone,
				[...new Set(data.languages)],
				[...new Set(data.intentions)],
				data.active,
				...data.id ? [data.id] : []
			]) : await one(tx, "DELETE FROM niche.guide_numbers WHERE id=$1 RETURNING id", [data.id]);
			if (!saved) throw new HttpError(404, "guide_not_found");
			await tx.query(`INSERT INTO uam.audit_events(app_key,actor_id,action,details,trace_id) VALUES ($1,$2,$3,$4,$5)`, [
				app,
				row.id,
				route === "guide-remove" ? "guide_removed" : data.id ? "guide_updated" : "guide_created",
				JSON.stringify({ guideId: saved.id }),
				trace
			]);
		});
		return json({ ok: true });
	}
	throw new HttpError(404, "not_found");
});
// apps/uam-web/api/site/[action].ts
const GET = siteAdmin;
const POST = siteAdmin;
export { GET, POST };
