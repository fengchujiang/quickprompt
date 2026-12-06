/* ============================================================================
 * QuickPrompt · Host entry
 *
 * One Loader row (cordis.patch.yml) + one HTTP bridge. The Host owns the only
 * authoritative record; the browser fetches a projection and never keeps a
 * second source of truth.
 *
 * Shape verified against the running dsh-prompt@0.4.41 in the same profile:
 *   export const inject = ['storageDomain', 'webServer']
 *   ctx.effect(() => ctx.webServer.register({ kind:'prefix', path, handler }))
 *   handler(req, res) -> res.writeHead / res.end
 * We need only `webServer` because host-store.js persists with node:fs.
 * ==========================================================================*/

import {
	QP_SCHEMA_VERSION,
	QP_DEFAULT_CATEGORY_ID,
	ROUTE_PREFIX,
	defaultState,
	validateState,
	loadState,
	saveState,
	backupPayload
} from './host-store.js';

export const name = 'quickprompt';
export const inject = ['webServer'];

const MAX_BODY_BYTES = 2 * 1024 * 1024; /* long-text prompts + 2k records */

class RouteError extends Error {
	constructor(status, message) {
		super(message);
		this.status = status;
	}
}

function writeJson(res, value, status = 200) {
	res.statusCode = status;
	res.writeHead(status, {
		'content-type': 'application/json; charset=utf-8',
		'cache-control': 'no-store'
	});
	res.end(JSON.stringify(value));
}

async function readJsonBody(req) {
	let body = '';
	let bytes = 0;
	for await (const chunk of req) {
		bytes += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.byteLength;
		if (bytes > MAX_BODY_BYTES) throw new RouteError(413, 'request body too large');
		body += typeof chunk === 'string' ? chunk : Buffer.from(chunk).toString('utf8');
	}
	if (body === '') return undefined;
	try { return JSON.parse(body); }
	catch (err) { throw new RouteError(400, 'invalid json body'); }
}

/* Minimal same-origin fence, mirroring the proven dsh-prompt implementation:
 * loopback Host header, never cross-site, Origin host must match Host. */
function isLoopbackHost(value) {
	const raw = String(value || '').trim().toLowerCase();
	let host = raw;
	if (raw.charAt(0) === '[') {
		const end = raw.indexOf(']');
		host = raw.slice(1, end < 0 ? undefined : end);
	} else {
		const i = raw.lastIndexOf(':');
		if (i >= 0 && /^\d+$/.test(raw.slice(i + 1))) host = raw.slice(0, i);
	}
	return host === 'localhost' || host === '127.0.0.1' || host === '::1' ||
	       host === '0:0:0:0:0:0:0:1' || host.endsWith('.localhost');
}

function isAllowed(req) {
	try {
		const hostHeader = req.headers && req.headers.host;
		const hostValue = Array.isArray(hostHeader) ? hostHeader[0] : hostHeader;
		if (!hostValue || !isLoopbackHost(hostValue)) return false;
		const siteHeader = req.headers && req.headers['sec-fetch-site'];
		const siteValue = Array.isArray(siteHeader) ? siteHeader[0] : siteHeader;
		if (siteValue === 'cross-site') return false;
		const originHeader = req.headers && req.headers.origin;
		const originValue = Array.isArray(originHeader) ? originHeader[0] : originHeader;
		if (originValue === undefined) return true;
		return new URL(originValue).host.toLowerCase() === String(hostValue).trim().toLowerCase();
	} catch (err) {
		return false;
	}
}

async function currentState() {
	const stored = await loadState();
	if (stored === null) return defaultState();
	const errors = validateState(stored);
	if (errors.length) {
		/* Never silently overwrite suspicious data: keep it on disk, serve a
		 * safe empty state and report the problem to the UI. */
		return { ...defaultState(), _loadWarning: errors.slice(0, 4).join('; ') };
	}
	return stored;
}

/* Host-side merge for backups. Existing ids always win (preserve by default). */
function mergeState(current, incoming, mode) {
	if (mode === 'overwrite') return incoming;
	const next = {
		schemaVersion: QP_SCHEMA_VERSION,
		categories: (current.categories || []).slice(),
		prompts: (current.prompts || []).slice(),
		tasks: (current.tasks || []).slice(),
		prefs: current.prefs || defaultState().prefs
	};
	const catIds = new Set(next.categories.map((c) => c.id));
	const pIds = new Set(next.prompts.map((p) => p.id));
	const tIds = new Set(next.tasks.map((t) => t.id));
	for (const c of incoming.categories || []) {
		if (c.id === QP_DEFAULT_CATEGORY_ID || catIds.has(c.id)) continue;
		next.categories.push(c); catIds.add(c.id);
	}
	for (const p of incoming.prompts || []) {
		if (pIds.has(p.id)) continue;
		if (!catIds.has(p.categoryId)) p.categoryId = QP_DEFAULT_CATEGORY_ID;
		next.prompts.push(p); pIds.add(p.id);
	}
	for (const t of incoming.tasks || []) {
		if (tIds.has(t.id)) continue;
		next.tasks.push(t); tIds.add(t.id);
	}
	return next;
}

function buildRoute() {
	const handler = async (req, res) => {
		if (!isAllowed(req)) {
			writeJson(res, { ok: false, error: { code: 'forbidden', message: 'untrusted host' } }, 403);
			return;
		}
		const rawPath = String((req.url || '').split(/[?#]/, 1)[0] || '');
		const pathOnly = rawPath.indexOf(ROUTE_PREFIX) === 0 ? rawPath.slice(ROUTE_PREFIX.length) : rawPath;
		const method = String(req.method || 'GET').toUpperCase();
		try {
			if (method === 'GET' && (pathOnly === '/state' || pathOnly === '')) {
				const state = await currentState();
				writeJson(res, { ok: true, value: state });
				return;
			}
			if (method === 'POST' && pathOnly === '/state') {
				const body = await readJsonBody(req);
				const state = body && body.state ? body.state : body;
				const result = await saveState(state);
				writeJson(res, { ok: true, value: result });
				return;
			}
			if (method === 'GET' && pathOnly === '/export') {
				const state = await currentState();
				writeJson(res, backupPayload(state));
				return;
			}
			if (method === 'POST' && pathOnly === '/import') {
				const body = await readJsonBody(req);
				const payload = body && body.payload ? body.payload : body;
				if (!payload || payload.app !== 'quickprompt' || typeof payload.schemaVersion !== 'number' ||
				    payload.schemaVersion > QP_SCHEMA_VERSION || !payload.data) {
					throw new RouteError(400, 'incompatible backup payload');
				}
				const incoming = {
					schemaVersion: QP_SCHEMA_VERSION,
					categories: Array.isArray(payload.data.categories) ? payload.data.categories : [],
					prompts: Array.isArray(payload.data.prompts) ? payload.data.prompts : [],
					tasks: Array.isArray(payload.data.tasks) ? payload.data.tasks : [],
					prefs: payload.data.prefs || defaultState().prefs
				};
				if (!incoming.categories.some((c) => c && c.id === QP_DEFAULT_CATEGORY_ID))
					incoming.categories.unshift(defaultState().categories[0]);
				const errors = validateState(incoming);
				if (errors.length) throw new RouteError(400, 'backup validation failed: ' + errors.slice(0, 4).join('; '));
				const merged = mergeState(await currentState(), incoming, body && body.mode === 'overwrite' ? 'overwrite' : 'merge');
				await saveState(merged);
				writeJson(res, { ok: true, value: merged });
				return;
			}
			writeJson(res, { ok: false, error: { code: 'not_found', message: 'unknown endpoint ' + rawPath } }, 404);
		} catch (err) {
			const status = err && err.status ? err.status : 500;
			writeJson(res, { ok: false, error: { code: status === 413 ? 'too_large' : 'host_error', message: String(err && err.message ? err.message : err) } }, status);
		}
	};
	return { kind: 'prefix', path: ROUTE_PREFIX, handler };
}

export function apply(ctx, config = {}) {
	ctx.effect(() => ctx.webServer.register(buildRoute()), 'quickprompt: routes');
}
