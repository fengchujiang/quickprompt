/* ============================================================================
 * QuickPrompt · Host-side authoritative store
 *
 * Contract basis (verified on this machine, DSH Desktop 0.2.2-rc.5):
 *   dsh-prompt@0.4.41 lib/index.js registers
 *     ctx.webServer.register({ kind:'prefix', path:'/_dsh/dsh-prompt', handler })
 *   inside ctx.effect(), and its client reads/writes via same-origin fetch.
 *   Its header also documents the official stack
 *     ctx.storageDomain.open(spec) -> <home>/storages/<domain>.json
 *
 * We deliberately use `node:fs` with an atomic write instead of importing
 * `@deepseek-ai/dsh-storage-domain`: that package is NOT resolvable from a
 * linked bundle in profiles/desktop (verified with require.resolve), while the
 * HTTP bridge is. The file still lands in the same official storages directory,
 * is the single authoritative record, and is never duplicated in the browser.
 *
 * No npm dependencies. Only Node built-ins. ESM (package type: module).
 * ==========================================================================*/

import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export const QP_SCHEMA_VERSION = 1;
export const QP_DEFAULT_CATEGORY_ID = 'qp-cat-uncategorized';
export const ROUTE_PREFIX = '/_dsh/quickprompt';

function dataFile() {
	const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
	return path.join(home, 'storages', 'quickprompt.json');
}

export function defaultState() {
	return {
		schemaVersion: QP_SCHEMA_VERSION,
		categories: [{
			id: QP_DEFAULT_CATEGORY_ID,
			name: '未分类',
			order: 0,
			createdAt: 0,
			system: true,
			deletedAt: null
		}],
		prompts: [],
		tasks: [],
		prefs: {
			pageSize: 20,
			sort: 'updated-desc',
			filterFavorites: false,
			filterPinned: false,
			filterCategory: 'all',
			taskView: 'today'
		}
	};
}

/* Host-side validation is deliberately independent from the Client's
 * qpValidateState: the Host must not trust what the browser sends. */
export function validateState(s) {
	const errors = [];
	if (!s || typeof s !== 'object' || Array.isArray(s)) return ['state is not an object'];
	if (typeof s.schemaVersion !== 'number' || s.schemaVersion > QP_SCHEMA_VERSION)
		errors.push('unsupported schemaVersion');
	for (const key of ['categories', 'prompts', 'tasks']) {
		if (!Array.isArray(s[key])) errors.push(key + ' must be an array');
	}
	if (errors.length) return errors;

	if (!s.categories.some((c) => c && c.id === QP_DEFAULT_CATEGORY_ID))
		errors.push('default category is missing');

	const catIds = new Set();
	for (const c of s.categories) {
		if (!c || typeof c.id !== 'string' || !c.id || typeof c.name !== 'string')
			errors.push('invalid category');
		else if (catIds.has(c.id)) errors.push('duplicate category id: ' + c.id);
		if (c) catIds.add(c.id);
	}
	const promptIds = new Set();
	for (const p of s.prompts) {
		if (!p || typeof p.id !== 'string' || !p.id || typeof p.title !== 'string' || typeof p.content !== 'string')
			errors.push('invalid prompt');
		else if (promptIds.has(p.id)) errors.push('duplicate prompt id: ' + p.id);
		if (p) {
			promptIds.add(p.id);
			if (!catIds.has(p.categoryId)) errors.push('dangling categoryId on prompt ' + p.id);
			if (!Array.isArray(p.variables)) errors.push('variables must be an array on prompt ' + p.id);
			else for (const v of p.variables) {
				if (!v || v.type !== 'text' || typeof v.value !== 'string' || typeof v.name !== 'string')
					errors.push('invalid non-text variable on prompt ' + p.id);
			}
			if (p.tags && !Array.isArray(p.tags)) errors.push('tags must be an array');
		}
	}
	const taskIds = new Set();
	for (const t of s.tasks) {
		if (!t || typeof t.id !== 'string' || !t.id || typeof t.title !== 'string')
			errors.push('invalid task');
		else if (taskIds.has(t.id)) errors.push('duplicate task id: ' + t.id);
		if (t) {
			taskIds.add(t.id);
			if (!t.rule || typeof t.rule !== 'object') errors.push('missing rule on task ' + t.id);
			if (t.completions && !Array.isArray(t.completions)) errors.push('completions must be an array');
			if (t.exceptions && !Array.isArray(t.exceptions)) errors.push('exceptions must be an array');
		}
	}
	return errors;
}

export async function loadState() {
	try {
		const text = await fs.readFile(dataFile(), 'utf8');
		return JSON.parse(text);
	} catch (err) {
		if (err && err.code === 'ENOENT') return null;
		throw err;
	}
}

/* Read-modify-write is serialised so concurrent POSTs cannot lose a write. */
let writeChain = Promise.resolve();

export function saveState(state) {
	const job = writeChain.then(async () => {
		const errors = validateState(state);
		if (errors.length) {
			const e = new Error('invalid state: ' + errors.slice(0, 4).join('; '));
			e.status = 400;
			throw e;
		}
		const file = dataFile();
		await fs.mkdir(path.dirname(file), { recursive: true });
		const text = JSON.stringify(state, null, 2);
		/* Keep one previous generation before replacing the authoritative file. */
		try { await fs.copyFile(file, file + '.bak'); } catch (err) { /* first write: nothing to back up */ }
		const tmp = file + '.tmp-' + process.pid;
		await fs.writeFile(tmp, text, 'utf8');
		await fs.rename(tmp, file);
		return { ok: true, bytes: Buffer.byteLength(text, 'utf8') };
	});
	writeChain = job.catch(() => {});
	return job;
}

export function backupPayload(state) {
	return {
		app: 'quickprompt',
		schemaVersion: QP_SCHEMA_VERSION,
		exportedAt: Date.now(),
		data: {
			categories: state.categories,
			prompts: state.prompts,
			tasks: state.tasks,
			prefs: state.prefs || defaultState().prefs
		}
	};
}
