window.__ModuleLoader__.load({
	id: 'quickprompt',
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

		var React = require('react');
		var e = React.createElement;
		var useState = React.useState;
		var useEffect = React.useEffect;
		var useRef = React.useRef;

		var PANEL_ID = 'quickprompt';
		var ROUTE = '/_dsh/quickprompt';

		/* Runtime beacon: readable from the DSH window console after a restart.
		 * loaded / applied prove the module ran; injections prove the lifecycle
		 * helper was armed; registered proves the slot owner was declared. */
		var DIAG = {
			loaded: true,
			applied: false,
			injections: [],
			registered: { sidebar: false, main: false, palette: false },
			paths: [],
			errors: [],
			host: null
		};
		try { window.__DSH_QUICKPROMPT__ = DIAG; } catch (err) {}

		function note(msg) {
			DIAG.paths.push(msg);
			try {
				if (window.console && console.info) console.info('[QuickPrompt] ' + msg);
			} catch (err) {}
		}

		/* Fixed, proven aliases only. Never hex, never an invented token. */
/* ============================================================================
 * QuickPrompt · core
 * Pure, dependency-free business logic. No React, no DSH API, no browser API.
 * This file is concatenated into lib/client.js by tools/build.js and is also
 * evaluated standalone by tools/verify.js for unit tests.
 *
 * Everything here is a pure function except qpUid()/qpNow() (clock & entropy),
 * which are injected where determinism matters.
 * ==========================================================================*/

var QP_SCHEMA_VERSION = 1;
var QP_DEFAULT_CATEGORY_ID = 'qp-cat-uncategorized';
var QP_PAGE_SIZES = [10, 20, 50];
var QP_TASK_COLOR_KEYS = ['brand', 'success', 'warn', 'error', 'neutral'];

/* Only aliases proven to exist in the shipped token sheets (enumerated from
 * app.asar). Never invent an alias, never write a hex colour. */
var QP_ALIAS = {
	brand: 'var(--dsw-alias-state-business-primary)',
	success: 'var(--dsw-alias-state-success-primary)',
	warn: 'var(--dsw-alias-state-warn-primary)',
	error: 'var(--dsw-alias-state-error-primary)',
	neutral: 'var(--dsw-alias-label-tertiary)',
	placeholder: 'var(--dsw-alias-state-error-primary)'
};

var QP_DEFAULT_PREFS = {
	pageSize: 20,
	sort: 'updated-desc',
	filterFavorites: false,
	filterPinned: false,
	filterCategory: 'all',
	taskView: 'today'
};

function qpUid(prefix) {
	var s = '';
	try {
		if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
			s = globalThis.crypto.randomUUID();
		}
	} catch (err) {}
	if (!s) {
		s = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
	}
	return (prefix || 'qp') + '-' + s;
}

function qpNow() { return Date.now(); }

function qpClone(v) { return JSON.parse(JSON.stringify(v)); }

function qpIsObject(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

function qpDefaultState() {
	return {
		schemaVersion: QP_SCHEMA_VERSION,
		categories: [{
			id: QP_DEFAULT_CATEGORY_ID,
			name: '未分类',
			order: 0,
			createdAt: 0,
			system: true
		}],
		prompts: [],
		tasks: [],
		prefs: qpClone(QP_DEFAULT_PREFS)
	};
}

/* ---------------------------------------------------------------------------
 * Normalisation / migration. Always returns a valid state object; never throws
 * on partially-shaped input. Used both at load time and at import time.
 * -------------------------------------------------------------------------*/
function qpNormalizeState(raw) {
	var base = qpDefaultState();
	if (!qpIsObject(raw)) return base;

	var cats = Array.isArray(raw.categories) ? raw.categories : [];
	var seenCat = {};
	var outCats = [];
	for (var i = 0; i < cats.length; i++) {
		var c = cats[i];
		if (!qpIsObject(c)) continue;
		var id = typeof c.id === 'string' && c.id ? c.id : qpUid('cat');
		if (seenCat[id]) continue;
		seenCat[id] = true;
		var isDefault = id === QP_DEFAULT_CATEGORY_ID;
		outCats.push({
			id: id,
			name: typeof c.name === 'string' ? c.name : '未命名分类',
			order: typeof c.order === 'number' ? c.order : outCats.length,
			createdAt: typeof c.createdAt === 'number' ? c.createdAt : 0,
			system: isDefault ? true : !!c.system,
			deletedAt: typeof c.deletedAt === 'number' ? c.deletedAt : null
		});
	}
	/* The default category is mandatory, first, and cannot be renamed/deleted. */
	outCats = outCats.filter(function (c) { return !c.deletedAt || c.id === QP_DEFAULT_CATEGORY_ID; });
	var hasDefault = outCats.some(function (c) { return c.id === QP_DEFAULT_CATEGORY_ID; });
	if (!hasDefault) outCats.unshift(base.categories[0]);
	else outCats.forEach(function (c) {
		if (c.id === QP_DEFAULT_CATEGORY_ID) { c.name = '未分类'; c.system = true; c.order = 0; c.deletedAt = null; }
	});
	outCats.sort(function (a, b) {
		if (a.id === QP_DEFAULT_CATEGORY_ID) return -1;
		if (b.id === QP_DEFAULT_CATEGORY_ID) return 1;
		return a.order - b.order || a.createdAt - b.createdAt;
	});

	var prompts = Array.isArray(raw.prompts) ? raw.prompts : [];
	var seenP = {};
	var outP = [];
	for (i = 0; i < prompts.length; i++) {
		var p = prompts[i];
		if (!qpIsObject(p)) continue;
		var pid = typeof p.id === 'string' && p.id ? p.id : qpUid('prompt');
		if (seenP[pid]) continue;
		seenP[pid] = true;
		var cid = typeof p.categoryId === 'string' && outCats.some(function (c) { return c.id === p.categoryId; })
			? p.categoryId : QP_DEFAULT_CATEGORY_ID;
		var vars = Array.isArray(p.variables) ? p.variables : [];
		outP.push({
			id: pid,
			title: typeof p.title === 'string' ? p.title : '',
			description: typeof p.description === 'string' ? p.description : '',
			content: typeof p.content === 'string' ? p.content : '',
			categoryId: cid,
			tags: Array.isArray(p.tags) ? p.tags.filter(function (t) { return typeof t === 'string'; }) : [],
			favorite: !!p.favorite,
			pinned: !!p.pinned,
			variables: vars.filter(function (v) { return qpIsObject(v) && typeof v.name === 'string'; }).map(function (v) {
				return {
					name: v.name,
					type: 'text',                 /* the only supported type, v2.2 */
					value: typeof v.value === 'string' ? v.value : '',
					defaultValue: typeof v.defaultValue === 'string' ? v.defaultValue : '',
					required: !!v.required,
					description: typeof v.description === 'string' ? v.description : ''
				};
			}),
			createdAt: typeof p.createdAt === 'number' ? p.createdAt : 0,
			updatedAt: typeof p.updatedAt === 'number' ? p.updatedAt : 0,
			deletedAt: typeof p.deletedAt === 'number' ? p.deletedAt : null
		});
	}

	var tasks = Array.isArray(raw.tasks) ? raw.tasks : [];
	var seenT = {};
	var outT = [];
	for (i = 0; i < tasks.length; i++) {
		var t = tasks[i];
		if (!qpIsObject(t)) continue;
		var tid = typeof t.id === 'string' && t.id ? t.id : qpUid('task');
		if (seenT[tid]) continue;
		seenT[tid] = true;
		var r = qpIsObject(t.rule) ? t.rule : {};
		outT.push({
			id: tid,
			title: typeof t.title === 'string' ? t.title : '',
			color: QP_TASK_COLOR_KEYS.indexOf(t.color) >= 0 ? t.color : 'brand',
			dueTime: typeof t.dueTime === 'string' ? t.dueTime : '',
			rule: {
				kind: ['none', 'daily', 'weekly', 'monthly'].indexOf(r.kind) >= 0 ? r.kind : 'none',
				interval: Math.max(1, Math.min(365, Number(r.interval) || 1)),
				weekdays: Array.isArray(r.weekdays) ? r.weekdays.filter(function (w) { return w >= 1 && w <= 7; }) : [],
				monthDay: Math.max(1, Math.min(31, Number(r.monthDay) || 1)),
				lastDay: !!r.lastDay,
				monthEndPolicy: r.monthEndPolicy === 'skip' ? 'skip' : 'lastDay',
				startDate: /^\d{4}-\d{2}-\d{2}$/.test(r.startDate || '') ? r.startDate : qpYmd(new Date()),
				endDate: /^\d{4}-\d{2}-\d{2}$/.test(r.endDate || '') ? r.endDate : null
			},
			exceptions: Array.isArray(t.exceptions) ? t.exceptions.filter(function (x) {
				return qpIsObject(x) && /^\d{4}-\d{2}-\d{2}$/.test(x.occurrenceDate || '');
			}).map(function (x) {
				return { occurrenceDate: x.occurrenceDate, skipped: !!x.skipped, override: qpIsObject(x.override) ? x.override : null };
			}) : [],
			completions: Array.isArray(t.completions) ? t.completions.filter(function (x) {
				return qpIsObject(x) && /^\d{4}-\d{2}-\d{2}$/.test(x.occurrenceDate || '');
			}).map(function (x) {
				return { occurrenceDate: x.occurrenceDate, completedAt: typeof x.completedAt === 'number' ? x.completedAt : 0 };
			}) : [],
			createdAt: typeof t.createdAt === 'number' ? t.createdAt : 0,
			deletedAt: typeof t.deletedAt === 'number' ? t.deletedAt : null
		});
	}

	var prefs = qpClone(QP_DEFAULT_PREFS);
	if (qpIsObject(raw.prefs)) {
		if (QP_PAGE_SIZES.indexOf(raw.prefs.pageSize) >= 0) prefs.pageSize = raw.prefs.pageSize;
		if (typeof raw.prefs.sort === 'string') prefs.sort = raw.prefs.sort;
		prefs.filterFavorites = !!raw.prefs.filterFavorites;
		prefs.filterPinned = !!raw.prefs.filterPinned;
		if (typeof raw.prefs.filterCategory === 'string') prefs.filterCategory = raw.prefs.filterCategory;
		if (['today', 'all', 'completed'].indexOf(raw.prefs.taskView) >= 0) prefs.taskView = raw.prefs.taskView;
	}

	return {
		schemaVersion: QP_SCHEMA_VERSION,
		categories: outCats,
		prompts: outP,
		tasks: outT,
		prefs: prefs
	};
}

function qpValidateState(s) {
	var errors = [];
	if (!qpIsObject(s)) return ['state is not an object'];
	if (!Array.isArray(s.categories)) errors.push('categories must be an array');
	if (!Array.isArray(s.prompts)) errors.push('prompts must be an array');
	if (!Array.isArray(s.tasks)) errors.push('tasks must be an array');
	if (errors.length) return errors;
	if (!s.categories.some(function (c) { return c.id === QP_DEFAULT_CATEGORY_ID; }))
		errors.push('default category is missing');
	var ids = {};
	s.categories.forEach(function (c) {
		if (!c.id || typeof c.name !== 'string') errors.push('invalid category');
		if (ids[c.id]) errors.push('duplicate category id: ' + c.id);
		ids[c.id] = true;
	});
	var pids = {};
	s.prompts.forEach(function (p) {
		if (!p.id || typeof p.title !== 'string' || typeof p.content !== 'string') errors.push('invalid prompt');
		if (pids[p.id]) errors.push('duplicate prompt id: ' + p.id);
		pids[p.id] = true;
		if (!ids[p.categoryId]) errors.push('dangling categoryId on prompt ' + p.id);
		(p.variables || []).forEach(function (v) {
			if (v.type !== 'text') errors.push('non-text variable on prompt ' + p.id);
			if (typeof v.value !== 'string') errors.push('non-string variable value on prompt ' + p.id);
		});
	});
	var tids = {};
	s.tasks.forEach(function (t) {
		if (!t.id || typeof t.title !== 'string') errors.push('invalid task');
		if (tids[t.id]) errors.push('duplicate task id: ' + t.id);
		tids[t.id] = true;
	});
	return errors;
}

/* ---------------------------------------------------------------------------
 * Categories
 * -------------------------------------------------------------------------*/
function qpCategoryNameError(categories, name, excludeId) {
	var trimmed = String(name == null ? '' : name).trim();
	if (!trimmed) return '分类名称不能为空';
	var dup = (categories || []).some(function (c) {
		return !c.deletedAt && c.id !== excludeId && c.name.trim().toLowerCase() === trimmed.toLowerCase();
	});
	if (dup) return '分类名称已存在';
	return null;
}

function qpCategoryUsage(prompts, categoryId) {
	return (prompts || []).filter(function (p) { return !p.deletedAt && p.categoryId === categoryId; }).length;
}

function qpCreateCategory(state, name) {
	var err = qpCategoryNameError(state.categories, name, null);
	if (err) return { error: err };
	var maxOrder = 0;
	state.categories.forEach(function (c) { if (c.order > maxOrder) maxOrder = c.order; });
	var cat = {
		id: qpUid('cat'), name: String(name).trim(), order: maxOrder + 1,
		createdAt: qpNow(), system: false, deletedAt: null
	};
	return { category: cat };
}

/* Batch-create categories from a multi-line text blob: one name per line.
 * Blank lines ignored; duplicates (against existing categories or earlier
 * lines in the same batch) are skipped and reported instead of failing the
 * whole batch. Order is assigned sequentially after the current max. */
function qpCreateCategories(state, text) {
	var lines = String(text == null ? '' : text).split(/\r?\n/);
	var created = [];
	var skipped = [];
	lines.forEach(function (line) {
		var name = String(line).trim();
		if (!name) return;
		var err = qpCategoryNameError(state.categories, name, null);
		if (err) { skipped.push({ name: name, reason: err }); return; }
		var r = qpCreateCategory(state, name);
		if (r.error || !r.category) { skipped.push({ name: name, reason: r.error || '创建失败' }); return; }
		state.categories.push(r.category);
		created.push(r.category);
	});
	return { created: created, skipped: skipped };
}

function qpRenameCategory(state, id, name) {
	if (id === QP_DEFAULT_CATEGORY_ID) return { error: '默认分类不可重命名' };
	var target = state.categories.filter(function (c) { return c.id === id && !c.deletedAt; })[0];
	if (!target) return { error: '分类不存在' };
	var err = qpCategoryNameError(state.categories, name, id);
	if (err) return { error: err };
	target.name = String(name).trim();
	return { category: target };
}

function qpDeleteCategory(state, id) {
	if (id === QP_DEFAULT_CATEGORY_ID) return { error: '默认分类不可删除' };
	var target = state.categories.filter(function (c) { return c.id === id && !c.deletedAt; })[0];
	if (!target) return { error: '分类不存在' };
	var moved = 0;
	state.prompts.forEach(function (p) {
		if (!p.deletedAt && p.categoryId === id) { p.categoryId = QP_DEFAULT_CATEGORY_ID; moved++; }
	});
	target.deletedAt = qpNow();
	return { moved: moved };
}

function qpMoveCategory(state, id, direction) {
	var list = state.categories.filter(function (c) { return !c.deletedAt; });
	var idx = -1;
	for (var i = 0; i < list.length; i++) if (list[i].id === id) idx = i;
	if (idx < 0 || list[idx].system) return false;
	var swapWith = idx + direction;
	if (swapWith <= 0 || swapWith >= list.length || list[swapWith].system) return false;
	var a = list[idx], b = list[swapWith];
	var tmp = a.order; a.order = b.order; b.order = tmp;
	return true;
}

/* ---------------------------------------------------------------------------
 * Prompt variables — text only, long text preserved verbatim.
 * -------------------------------------------------------------------------*/
function qpExtractPlaceholders(content) {
	var text = typeof content === 'string' ? content : '';
	var out = [];
	var seen = {};
	var pos = 0;
	while (pos < text.length) {
		var open = text.indexOf('{{', pos);
		if (open < 0) break;
		var close = text.indexOf('}}', open + 2);
		if (close < 0) break;
		var name = text.slice(open + 2, close);
		/* A placeholder name is any non-empty chunk without braces or newlines. */
		if (name && name.indexOf('{') < 0 && name.indexOf('}') < 0 && name.indexOf('\n') < 0) {
			if (!seen[name]) { seen[name] = true; out.push(name); }
			pos = close + 2;
		} else {
			pos = open + 2;
		}
	}
	return out;
}

/* Insert values verbatim. Deliberately NOT a regex replace: scanning keeps
 * newlines, leading/trailing spaces and '{{' inside values untouched. */
function qpRenderTemplate(content, variables) {
	var text = typeof content === 'string' ? content : '';
	var map = {};
	/* Value wins; a prompt created with a filled-in value persists it as
	 * defaultValue, so copies keep using it even if the live value is empty. */
	(variables || []).forEach(function (v) {
		if (!v || typeof v.name !== 'string') return;
		var val = typeof v.value === 'string' ? v.value : '';
		var def = typeof v.defaultValue === 'string' ? v.defaultValue : '';
		/* Only a non-empty value/default replaces the placeholder; an all-empty
		 * variable must leave `{{name}}` intact instead of silently blanking it. */
		var chosen = val !== '' ? val : def;
		if (chosen !== '') map[v.name] = chosen;
	});
	var out = '';
	var pos = 0;
	while (pos < text.length) {
		var open = text.indexOf('{{', pos);
		if (open < 0) { out += text.slice(pos); break; }
		var close = text.indexOf('}}', open + 2);
		if (close < 0) { out += text.slice(pos); break; }
		var name = text.slice(open + 2, close);
		if (!name || name.indexOf('{') >= 0 || name.indexOf('}') >= 0 || name.indexOf('\n') >= 0) {
			out += text.slice(pos, open + 2);
			pos = open + 2;
			continue;
		}
		out += text.slice(pos, open);
		out += Object.prototype.hasOwnProperty.call(map, name) ? map[name] : text.slice(open, close + 2);
		pos = close + 2;
	}
	return out;
}

/* Substitute ONLY persisted defaults (the value the user typed at creation).
 * Placeholders without a default stay as {{name}} so the template is still
 * reusable. Used by "复制原始模板". */
function qpRenderWithDefaults(content, variables) {
	var text = typeof content === 'string' ? content : '';
	var map = {};
	(variables || []).forEach(function (v) {
		if (!v || typeof v.name !== 'string') return;
		var def = typeof v.defaultValue === 'string' ? v.defaultValue : '';
		if (def !== '') map[v.name] = def;
	});
	var out = '';
	var pos = 0;
	while (pos < text.length) {
		var open = text.indexOf('{{', pos);
		if (open < 0) { out += text.slice(pos); break; }
		var close = text.indexOf('}}', open + 2);
		if (close < 0) { out += text.slice(pos); break; }
		var name = text.slice(open + 2, close);
		if (!name || name.indexOf('{') >= 0 || name.indexOf('}') >= 0 || name.indexOf('\n') >= 0) {
			out += text.slice(pos, open + 2);
			pos = open + 2;
			continue;
		}
		out += text.slice(pos, open);
		out += Object.prototype.hasOwnProperty.call(map, name) ? map[name] : text.slice(open, close + 2);
		pos = close + 2;
	}
	return out;
}

function qpUnusedVariables(content, variables) {
	var used = qpExtractPlaceholders(content);
	return (variables || []).filter(function (v) { return used.indexOf(v.name) < 0; }).map(function (v) { return v.name; });
}

/* Rename every {{oldName}} occurrence in a template, keeping the rest of the
 * text byte-identical. Exact-token matching (braces included) is required:
 * a plain substring replace would turn {{a}} inside {{ab}} into {{b}}b}}.
 * Returns { content, count } so callers can tell the user what changed.
 * Empty names, unchanged names and non-strings are no-ops (count 0). */
function qpRenameVariableOccurrences(content, oldName, newName) {
	var text = typeof content === 'string' ? content : '';
	var from = typeof oldName === 'string' ? oldName : '';
	var to = typeof newName === 'string' ? newName : '';
	if (!from || !to || from === to) return { content: text, count: 0 };
	var token = '{{' + from + '}}';
	var replacement = '{{' + to + '}}';
	var out = '';
	var pos = 0;
	var count = 0;
	while (pos <= text.length) {
		var at = text.indexOf(token, pos);
		if (at < 0) { out += text.slice(pos); break; }
		out += text.slice(pos, at) + replacement;
		pos = at + token.length;
		count++;
	}
	return { content: out, count: count };
}

/* Delete every {{name}} occurrence from a template. Exact token only — the same
 * reason as the rename helper: removing "a" must never touch {{ab}}.
 * Returns { content, count }. Empty / missing names are no-ops. */
function qpRemoveVariableOccurrences(content, name) {
	var text = typeof content === 'string' ? content : '';
	var target = typeof name === 'string' ? name : '';
	if (!target) return { content: text, count: 0 };
	var token = '{{' + target + '}}';
	var out = '';
	var pos = 0;
	var count = 0;
	while (pos <= text.length) {
		var at = text.indexOf(token, pos);
		if (at < 0) { out += text.slice(pos); break; }
		out += text.slice(pos, at);
		pos = at + token.length;
		count++;
	}
	return { content: out, count: count };
}

/* A <textarea> reports LF for CRLF input, so any index computed against text
 * holding CRLF drifts by one per preceding line break. Normalise before both
 * rendering the backdrop and inserting, so indices always agree. */
function qpNormalizeNewlines(value) {
	return typeof value === 'string' ? value.replace(/\r\n?/g, '\n') : '';
}

/* Decide whether a pending caret position may still be applied.
 * A scheduled caret restore must never win a race against typing: it is only
 * valid while the textarea still holds exactly the value it was computed for.
 * Returns the offset to apply, or null when the restore must be dropped. */
function qpCaretGate(value, expectLen, at) {
	if (typeof at !== 'number' || at < 0) return null;
	if (typeof expectLen !== 'number') return at;
	var len = typeof value === 'string' ? value.length : -1;
	return len === expectLen ? at : null;
}

/* ---------------------------------------------------------------------------
 * Variable autocomplete in the template editor.
 * All scanning is pure so the trigger rules are unit-testable without a DOM.
 * -------------------------------------------------------------------------*/

/* Locate an OPEN placeholder right before the caret.
 * Returns { start, caret, query } where start is the index of the opening
 * braces, or null when the caret is not inside a freshly typed "{{".
 * Accepted openers: half-width "{{" and full-width "｛｛" (same for closers).
 * Rejected: already-closed tokens, newlines, whitespace, runaway length —
 * otherwise an unclosed brace far above would keep the popup open forever. */
function qpAutocompleteContext(value, caret) {
	var text = typeof value === 'string' ? value : '';
	var pos = typeof caret === 'number' && caret >= 0 && caret <= text.length ? caret : text.length;
	var before = text.slice(0, pos);
	var half = before.lastIndexOf('{{');
	var wide = before.lastIndexOf('\uFF5B\uFF5B');
	var start = half > wide ? half : wide;
	if (start < 0) return null;
	/* Absorb the WHOLE run of opening braces. When the popup does not react fast
	 * enough people hammer "{" or mix half/full-width ones; replacing only the
	 * last two would leave a stray "{" in the template. */
	var runStart = start;
	while (runStart > 0) {
		var prev = before.charAt(runStart - 1);
		if (prev !== '{' && prev !== '\uFF5B') break;
		runStart--;
	}
	var runLen = 0;
	while (runStart + runLen < pos) {
		var ch = before.charAt(runStart + runLen);
		if (ch !== '{' && ch !== '\uFF5B') break;
		runLen++;
	}
	if (runLen < 2) return null;              /* the caret is inside the opener */
	var segment = before.slice(runStart + runLen);
	if (segment.indexOf('\n') >= 0 || segment.indexOf('\r') >= 0) return null;
	if (segment.indexOf('}}') >= 0 || segment.indexOf('\uFF5D\uFF5D') >= 0) return null;
	if (/\s/.test(segment)) return null;
	if (segment.length > 60) return null;
	return { start: runStart, caret: pos, query: segment };
}

/* Replace the open token (opener .. caret) with a completed {{name}} and report
 * where the caret should land. Always writes half-width braces so the stored
 * template matches the {{name}} grammar used everywhere else. */
function qpApplyVariableInsert(value, caret, ctx, name) {
	var text = typeof value === 'string' ? value : '';
	var pos = typeof caret === 'number' && caret >= 0 && caret <= text.length ? caret : text.length;
	var startIndex = ctx && typeof ctx.start === 'number' ? ctx.start : pos;
	var clean = String(name == null ? '' : name).trim();
	if (!clean) return { content: text, caret: pos };
	var token = '{{' + clean + '}}';
	return {
		content: text.slice(0, startIndex) + token + text.slice(pos),
		caret: startIndex + token.length
	};
}

/* Match variables against the typed query; append a "create" row when the query
 * is non-empty and matches no existing name exactly. Case-insensitive contains.
 * `limit` keeps the popup shallow (default 8). */
function qpVariableMatches(variables, query, limit) {
	var q = String(query == null ? '' : query).toLowerCase();
	var max = Math.max(1, Number(limit) || 8);
	var all = (variables || []).filter(function (v) { return v && typeof v.name === 'string'; });
	var rows = all.filter(function (v) { return v.name.toLowerCase().indexOf(q) >= 0; })
		.map(function (v) { return { name: v.name, create: false }; });
	var exact = all.some(function (v) { return v.name.toLowerCase() === q; });
	if (q && !exact) rows.push({ name: String(query).trim(), create: true });
	return rows.slice(0, max);
}

function qpUndeclaredPlaceholders(content, variables) {
	var declared = {};
	(variables || []).forEach(function (v) { declared[v.name] = true; });
	return qpExtractPlaceholders(content).filter(function (n) { return !declared[n]; });
}

function qpMissingValues(variables) {
	return (variables || []).filter(function (v) {
		if (!v.required) return false;
		return !v.value || (v.value.trim() === '');
	}).map(function (v) { return v.name; });
}

/* Build one fresh variable definition.
 * Name comes from the first template placeholder that has no definition yet —
 * the "derive fields from the template" idea used by Open Prompt Manager —
 * while we keep the explicit, text-only, long-text variable model this product
 * requires. Otherwise fall back to a unique variable_N. */
function qpNewVariable(content, variables) {
	var list = variables || [];
	var used = {};
	list.forEach(function (v) { if (v && typeof v.name === 'string') used[v.name] = true; });
	var name = qpUndeclaredPlaceholders(content, list)[0] || '';
	if (!name) {
		var n = list.length + 1;
		while (used['variable_' + n]) n++;
		name = 'variable_' + n;
	}
	return { name: name, type: 'text', value: '', defaultValue: '', required: false, description: '' };
}

function qpValidatePromptDraft(draft, categories) {
	var errors = [];
	if (!draft || !String(draft.title || '').trim()) errors.push('标题不能为空');
	var unused = qpUnusedVariables(draft && draft.content, draft && draft.variables);
	var undeclared = qpUndeclaredPlaceholders(draft && draft.content, draft && draft.variables);
	/* A repeated name maps to one field and substitutes every occurrence, so
	 * duplicate definitions are ambiguous and must be rejected. */
	var vars = (draft && draft.variables) || [];
	var seen = {};
	var hadEmpty = false, hadType = false;
	vars.forEach(function (v) {
		var name = v && typeof v.name === 'string' ? v.name.trim() : '';
		if (!name) {
			if (!hadEmpty) { errors.push('变量名不能为空'); hadEmpty = true; }
			return;
		}
		if (seen[name]) errors.push('变量名重复：' + name);
		seen[name] = true;
		if (v && v.type && v.type !== 'text' && !hadType) {
			errors.push('变量类型只能是 text'); hadType = true;
		}
	});
	return {
		errors: errors,
		unusedVariables: unused,
		undeclaredPlaceholders: undeclared
	};
}

/* ---------------------------------------------------------------------------
 * Search / filter / sort / pagination — always slice the RESULT set.
 * -------------------------------------------------------------------------*/
function qpSearchPrompts(prompts, options) {
	var o = options || {};
	var q = String(o.query || '').trim().toLowerCase();
	var rows = (prompts || []).filter(function (p) { return !p.deletedAt; });
	if (o.categoryId && o.categoryId !== 'all') {
		rows = rows.filter(function (p) { return p.categoryId === o.categoryId; });
	}
	if (o.favoritesOnly) rows = rows.filter(function (p) { return p.favorite; });
	if (o.pinnedOnly) rows = rows.filter(function (p) { return p.pinned; });
	if (o.tag) rows = rows.filter(function (p) { return (p.tags || []).indexOf(o.tag) >= 0; });
	if (q) {
		rows = rows.filter(function (p) {
			return (p.title || '').toLowerCase().indexOf(q) >= 0 ||
			       (p.description || '').toLowerCase().indexOf(q) >= 0 ||
			       (p.content || '').toLowerCase().indexOf(q) >= 0 ||
			       (p.tags || []).join(' ').toLowerCase().indexOf(q) >= 0;
		});
	}
	return rows;
}

function qpSortPrompts(rows, sortKey) {
	var out = rows.slice();
	var pinnedFirst = function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0); };
	if (sortKey === 'title-asc') out.sort(function (a, b) { return pinnedFirst(a, b) || String(a.title).localeCompare(String(b.title)); });
	else if (sortKey === 'title-desc') out.sort(function (a, b) { return pinnedFirst(a, b) || String(b.title).localeCompare(String(a.title)); });
	else if (sortKey === 'created-desc') out.sort(function (a, b) { return pinnedFirst(a, b) || b.createdAt - a.createdAt; });
	else out.sort(function (a, b) { return pinnedFirst(a, b) || b.updatedAt - a.updatedAt || b.createdAt - a.createdAt; });
	return out;
}

function qpPaginate(rows, page, pageSize) {
	var total = rows.length;
	var size = QP_PAGE_SIZES.indexOf(pageSize) >= 0 ? pageSize : 20;
	var pageCount = Math.max(1, Math.ceil(total / size));
	var current = Math.max(1, Math.min(pageCount, Number(page) || 1)); /* clamp out-of-range */
	var from = total === 0 ? 0 : (current - 1) * size + 1;
	var to = Math.min(total, current * size);
	return {
		rows: rows.slice((current - 1) * size, current * size),
		page: current, pageCount: pageCount, pageSize: size,
		total: total, from: from, to: to
	};
}

/* Compact page buttons: 1 2 3 … 7, always showing first/last/current ±1. */
function qpPageWindow(current, pageCount) {
	if (pageCount <= 7) {
		var all = []; for (var i = 1; i <= pageCount; i++) all.push(i); return all;
	}
	var set = {};
	[1, 2, pageCount - 1, pageCount, current - 1, current, current + 1].forEach(function (n) {
		if (n >= 1 && n <= pageCount) set[n] = true;
	});
	return Object.keys(set).map(Number).sort(function (a, b) { return a - b; });
}

/* ---------------------------------------------------------------------------
 * Backup — exact JSON payload, Host-side validation, merge by id.
 * -------------------------------------------------------------------------*/
function qpExportPayload(state) {
	return {
		app: 'quickprompt',
		schemaVersion: QP_SCHEMA_VERSION,
		exportedAt: qpNow(),
		data: {
			categories: qpClone(state.categories),
			prompts: qpClone(state.prompts),
			tasks: qpClone(state.tasks),
			prefs: qpClone(state.prefs)
		}
	};
}

function qpParseBackup(text) {
	var payload;
	try { payload = JSON.parse(text); }
	catch (err) { return { ok: false, error: 'JSON 解析失败：' + String(err && err.message ? err.message : err) }; }
	if (!qpIsObject(payload)) return { ok: false, error: '备份根节点必须是对象' };
	if (payload.app !== 'quickprompt') return { ok: false, error: '不是 QuickPrompt 备份（app 字段不匹配）' };
	if (typeof payload.schemaVersion !== 'number' || payload.schemaVersion > QP_SCHEMA_VERSION)
		return { ok: false, error: '备份版本不兼容（schemaVersion=' + payload.schemaVersion + '）' };
	if (!qpIsObject(payload.data) || !Array.isArray(payload.data.prompts))
		return { ok: false, error: '备份缺少 data.prompts 数组' };
	var normalized = qpNormalizeState(payload.data);
	var errors = qpValidateState(normalized);
	if (errors.length) return { ok: false, error: '备份校验失败：' + errors.slice(0, 3).join('；') };
	return { ok: true, payload: normalized };
}

function qpMergeImport(current, incoming, mode) {
	var report = { addedPrompts: 0, addedCategories: 0, addedTasks: 0, kept: 0, replaced: false };
	if (mode === 'overwrite') {
		var fresh = qpNormalizeState(incoming);
		report.replaced = true;
		report.addedPrompts = fresh.prompts.length;
		report.addedCategories = fresh.categories.length;
		report.addedTasks = fresh.tasks.length;
		return { state: fresh, report: report };
	}
	var next = qpNormalizeState(current);
	var catById = {}; next.categories.forEach(function (c) { catById[c.id] = true; });
	(incoming.categories || []).forEach(function (c) {
		if (c.id === QP_DEFAULT_CATEGORY_ID || catById[c.id]) return;
		next.categories.push(qpClone(c)); catById[c.id] = true; report.addedCategories++;
	});
	/* Imported prompts may reference categories that were skipped by id; normalise
	 * again so no dangling reference survives a merge. */
	var pById = {}; next.prompts.forEach(function (p) { pById[p.id] = true; });
	(incoming.prompts || []).forEach(function (p) {
		if (pById[p.id]) { report.kept++; return; }
		next.prompts.push(qpClone(p)); pById[p.id] = true; report.addedPrompts++;
	});
	var tById = {}; next.tasks.forEach(function (t) { tById[t.id] = true; });
	(incoming.tasks || []).forEach(function (t) {
		if (tById[t.id]) { report.kept++; return; }
		next.tasks.push(qpClone(t)); tById[t.id] = true; report.addedTasks++;
	});
	return { state: qpNormalizeState(next), report: report };
}

/* ---------------------------------------------------------------------------
 * Recurrence — all dates are YYYY-MM-DD in the HOST's local timezone.
 * -------------------------------------------------------------------------*/
function qpYmd(d) {
	return String(d.getFullYear()).padStart(4, '0') + '-' +
	       String(d.getMonth() + 1).padStart(2, '0') + '-' +
	       String(d.getDate()).padStart(2, '0');
}

function qpParseYmd(s) {
	var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
	if (!m) return null;
	var d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
	if (d.getFullYear() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1 || d.getDate() !== Number(m[3])) return null;
	return d;
}

function qpAddDays(s, n) {
	var d = qpParseYmd(s);
	if (!d) return s;
	d.setDate(d.getDate() + n);
	return qpYmd(d);
}

function qpDiffDays(a, b) {
	var da = qpParseYmd(a), db = qpParseYmd(b);
	if (!da || !db) return 0;
	return Math.round((Date.UTC(db.getFullYear(), db.getMonth(), db.getDate()) -
	                   Date.UTC(da.getFullYear(), da.getMonth(), da.getDate())) / 86400000);
}

function qpIsoWeekday(s) {
	var d = qpParseYmd(s);
	if (!d) return 0;
	return d.getDay() === 0 ? 7 : d.getDay();
}

function qpWeekMonday(s) { return qpAddDays(s, -(qpIsoWeekday(s) - 1)); }

function qpDaysInMonth(y, m) { return new Date(y, m, 0).getDate(); }

function qpMonthDiff(a, b) {
	var da = qpParseYmd(a), db = qpParseYmd(b);
	if (!da || !db) return 0;
	return (db.getFullYear() - da.getFullYear()) * 12 + (db.getMonth() - da.getMonth());
}

function qpRuleMatches(rule, dateStr) {
	if (!rule || !qpParseYmd(dateStr)) return false;
	var start = rule.startDate || dateStr;
	if (dateStr < start) return false;
	if (rule.endDate && dateStr > rule.endDate) return false;
	var kind = rule.kind || 'none';
	var iv = Math.max(1, Number(rule.interval) || 1);
	if (kind === 'none') return dateStr === start;
	if (kind === 'daily') {
		var diff = qpDiffDays(start, dateStr);
		return diff >= 0 && diff % iv === 0;
	}
	if (kind === 'weekly') {
		var weeks = Math.floor(qpDiffDays(qpWeekMonday(start), qpWeekMonday(dateStr)) / 7);
		if (weeks < 0 || weeks % iv !== 0) return false;
		return (rule.weekdays || []).indexOf(qpIsoWeekday(dateStr)) >= 0;
	}
	if (kind === 'monthly') {
		var d = qpParseYmd(dateStr);
		var md = qpMonthDiff(start, dateStr);
		if (md < 0 || md % iv !== 0) return false;
		var dim = qpDaysInMonth(d.getFullYear(), d.getMonth() + 1);
		var target;
		if (rule.lastDay) target = dim;
		else {
			target = Math.max(1, Math.min(31, Number(rule.monthDay) || 1));
			if (target > dim) {
				if (rule.monthEndPolicy === 'skip') return false;
				target = dim; /* default: clamp to the month's last day */
			}
		}
		return d.getDate() === target;
	}
	return false;
}

function qpExpandOccurrences(series, from, to) {
	var out = [];
	var rule = series.rule || { kind: 'none', startDate: from };
	var cursor = from < (rule.startDate || from) ? (rule.startDate || from) : from;
	var guard = 0;
	while (cursor <= to && guard++ < 800) {
		if (qpRuleMatches(rule, cursor)) {
			var ex = null;
			for (var i = 0; i < (series.exceptions || []).length; i++) {
				if (series.exceptions[i].occurrenceDate === cursor) { ex = series.exceptions[i]; break; }
			}
			if (!ex || !ex.skipped) {
				var completed = false;
				for (var j = 0; j < (series.completions || []).length; j++) {
					if (series.completions[j].occurrenceDate === cursor) { completed = true; break; }
				}
				var ov = (ex && ex.override) || {};
				out.push({
					key: series.id + '@' + cursor,
					seriesId: series.id,
					date: cursor,
					title: typeof ov.title === 'string' ? ov.title : series.title,
					dueTime: typeof ov.dueTime === 'string' ? ov.dueTime : series.dueTime,
					color: series.color,
					completed: completed,
					repeating: (rule.kind || 'none') !== 'none'
				});
			}
		}
		cursor = qpAddDays(cursor, 1);
	}
	return out;
}

/* Chinese weekday label for a 'YYYY-MM-DD' string, e.g. '周六'. Returns '' for
 * an invalid date so callers can concatenate it unconditionally. */
function qpWeekdayLabel(ymd) {
	var d = qpParseYmd(ymd);
	if (!d) return '';
	return '周' + '日一二三四五六'.charAt(d.getDay());
}

/* Monday-first 6x7 month grid, matching the Fluent 2 MonthPicker: the grid
 * always covers six full weeks so the panel height never jumps between months.
 * Leading / trailing days belong to the neighbouring months (rendered dimmed).
 * Returns 42 consecutive 'YYYY-MM-DD' strings, or [] for an invalid month. */
function qpCalendarCells(monthYmd) {
	var base = qpParseYmd(monthYmd);
	if (!base) return [];
	var y = base.getFullYear();
	var m = base.getMonth();
	var offset = (new Date(y, m, 1).getDay() + 6) % 7;   /* Mon=0 … Sun=6 */
	var out = [];
	for (var i = 0; i < 42; i++) out.push(qpYmd(new Date(y, m, 1 - offset + i)));
	return out;
}

/* Bucket every occurrence in [from, to] by its date, each day sorted by due time.
 * Days without occurrences are absent from the map (callers use `|| []`). */
function qpOccurrencesByDay(tasks, from, to) {
	var map = {};
	(tasks || []).forEach(function (t) {
		if (!t || t.deletedAt) return;
		qpExpandOccurrences(t, from, to).forEach(function (o) {
			if (!map[o.date]) map[o.date] = [];
			map[o.date].push(o);
		});
	});
	Object.keys(map).forEach(function (k) {
		map[k].sort(function (a, b) {
			return String(a.dueTime || '99:99').localeCompare(String(b.dueTime || '99:99'));
		});
	});
	return map;
}

/* The still-open list: for every live series, the EARLIEST occurrence that has
 * not been completed. One row per series on purpose — a daily series would
 * otherwise flood the tab with 30 near-identical rows. Looks back 60 days so
 * overdue items surface, and forward a year so an upcoming one always exists. */
function qpPendingOccurrences(tasks, today) {
	var from0 = qpAddDays(today, -60);
	var to = qpAddDays(today, 366);
	var out = [];
	(tasks || []).forEach(function (t) {
		if (!t || t.deletedAt) return;
		var start = (t.rule && t.rule.startDate) || today;
		var from = start > from0 ? start : from0;
		if (from > to) return;
		var occ = qpExpandOccurrences(t, from, to);
		for (var i = 0; i < occ.length; i++) {
			if (!occ[i].completed) { out.push(occ[i]); return; }
		}
	});
	out.sort(function (a, b) {
		var ka = a.date + (a.dueTime || '99:99');
		var kb = b.date + (b.dueTime || '99:99');
		return ka < kb ? -1 : ka > kb ? 1 : 0;
	});
	return out;
}

function qpNextOccurrence(series, afterDate) {
	var from = afterDate || qpYmd(new Date());
	var rows = qpExpandOccurrences(series, from, qpAddDays(from, 800));
	return rows.length ? rows[0].date : null;
}

function qpRuleSummary(rule) {
	if (!rule || rule.kind === 'none' || !rule.kind) return '不循环';
	var iv = Math.max(1, Number(rule.interval) || 1);
	if (rule.kind === 'daily') return iv === 1 ? '每天' : '每 ' + iv + ' 天';
	if (rule.kind === 'weekly') {
		var names = ['一', '二', '三', '四', '五', '六', '日'];
		var days = (rule.weekdays || []).slice().sort().map(function (w) { return names[w - 1]; }).join('、');
		return '每' + (iv === 1 ? '周' : ' ' + iv + ' 周') + (days ? '周' + days : '');
	}
	if (rule.kind === 'monthly') {
		var tail = rule.monthEndPolicy === 'skip' ? '（小月跳过）' : '（小月取月末）';
		return '每' + (iv === 1 ? '月' : ' ' + iv + ' 月') +
			(rule.lastDay ? '月末' : (Number(rule.monthDay) || 1) + ' 号') + tail;
	}
	return '不循环';
}

/* Duplicate a prompt as a full, independent copy: new id, title suffixed
 * -1/-2/... until unique among siblings (ignoring the source itself),
 * variables / tags / favorite / pinned / category all cloned. Timestamps
 * reset so the copy sorts as recently updated. */
function qpDuplicatePrompt(state, sourceId) {
	var src = null;
	for (var i = 0; i < state.prompts.length; i++)
		if (state.prompts[i].id === sourceId && !state.prompts[i].deletedAt) { src = state.prompts[i]; break; }
	if (!src) return { error: '未找到要复制的 Prompt' };

	var base = src.title || '未命名 Prompt';
	var taken = {};
	for (var j = 0; j < state.prompts.length; j++) {
		var p = state.prompts[j];
		if (p.deletedAt || p.id === src.id) continue;
		if (p.title === base || (p.title || '').indexOf(base + ' -') === 0) taken[p.title] = true;
	}
	var n = 1;
	while (taken[base + ' - ' + n]) n++;
	var title = base + ' - ' + n;

	var copy = qpClone(src);
	copy.id = qpUid('prompt');
	copy.title = title;
	copy.createdAt = qpNow();
	copy.updatedAt = qpNow();
	copy.deletedAt = null;
	state.prompts.unshift(copy);
	return { prompt: copy };
}

function qpCompleteOccurrence(series, date, at) {
	var exists = (series.completions || []).some(function (c) { return c.occurrenceDate === date; });
	if (exists) return false;
	series.completions = series.completions || [];
	series.completions.push({ occurrenceDate: date, completedAt: typeof at === 'number' ? at : qpNow() });
	return true; /* the rule stays active; Today will show the NEXT occurrence */
}

/* Remove ONE occurrence of a recurring series without touching the rule: write
 * a skipped exception for that date. Also drops any completion record of the
 * same date so a "delete this date" on a completed occurrence is consistent.
 * Returns true when the series changed. Idempotent: skipping an already-skipped
 * date is a no-op (still returns false). */
function qpSkipOccurrence(series, date) {
	if (!series || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
	var changed = false;
	series.exceptions = series.exceptions || [];
	var ex = null;
	for (var i = 0; i < series.exceptions.length; i++) {
		if (series.exceptions[i].occurrenceDate === date) { ex = series.exceptions[i]; break; }
	}
	if (!ex) {
		ex = { occurrenceDate: date, skipped: true, override: null };
		series.exceptions.push(ex);
		changed = true;
	} else if (!ex.skipped) {
		ex.skipped = true;
		changed = true;
	}
	var before = (series.completions || []).length;
	series.completions = (series.completions || []).filter(function (c) { return c.occurrenceDate !== date; });
	if (series.completions.length !== before) changed = true;
	return changed;
}

function qpReopenOccurrence(series, date) {
	var before = (series.completions || []).length;
	series.completions = (series.completions || []).filter(function (c) { return c.occurrenceDate !== date; });
	return series.completions.length !== before;
}

function qpBulkDeleteCompletions(state, keys) {
	/* keys are "<seriesId>@<occurrenceDate>". Only completion records are
	 * removed - the series keeps generating. */
	var wanted = {};
	(keys || []).forEach(function (k) { wanted[k] = true; });
	var removed = [];
	state.tasks.forEach(function (t) {
		if (t.deletedAt) return;
		var keep = [];
		(t.completions || []).forEach(function (c) {
			var k = t.id + '@' + c.occurrenceDate;
			if (wanted[k]) removed.push({ seriesId: t.id, completion: qpClone(c) });
			else keep.push(c);
		});
		t.completions = keep;
	});
	return removed;
}

function qpRestoreCompletions(state, removed) {
	var byId = {};
	state.tasks.forEach(function (t) { byId[t.id] = t; });
	(removed || []).forEach(function (row) {
		var t = byId[row.seriesId];
		if (!t) return;
		t.completions = t.completions || [];
		if (!t.completions.some(function (c) { return c.occurrenceDate === row.completion.occurrenceDate; }))
			t.completions.push(row.completion);
	});
}

/* Public test surface (consumed by tools/verify.js after concatenation). */
var QP_CORE = {
	QP_SCHEMA_VERSION: QP_SCHEMA_VERSION,
	QP_DEFAULT_CATEGORY_ID: QP_DEFAULT_CATEGORY_ID,
	QP_PAGE_SIZES: QP_PAGE_SIZES,
	QP_TASK_COLOR_KEYS: QP_TASK_COLOR_KEYS,
	QP_ALIAS: QP_ALIAS,
	QP_DEFAULT_PREFS: QP_DEFAULT_PREFS,
	qpUid: qpUid, qpNow: qpNow, qpClone: qpClone, qpIsObject: qpIsObject,
	qpDefaultState: qpDefaultState, qpNormalizeState: qpNormalizeState, qpValidateState: qpValidateState,
	qpCategoryNameError: qpCategoryNameError, qpCategoryUsage: qpCategoryUsage,
	qpCreateCategory: qpCreateCategory, qpRenameCategory: qpRenameCategory,
	qpDeleteCategory: qpDeleteCategory, qpMoveCategory: qpMoveCategory,
	qpCreateCategories: qpCreateCategories,
	qpExtractPlaceholders: qpExtractPlaceholders, qpRenderTemplate: qpRenderTemplate,
	qpRenderWithDefaults: qpRenderWithDefaults,
	qpUnusedVariables: qpUnusedVariables, qpUndeclaredPlaceholders: qpUndeclaredPlaceholders,
	qpRenameVariableOccurrences: qpRenameVariableOccurrences,
	qpRemoveVariableOccurrences: qpRemoveVariableOccurrences,
	qpNormalizeNewlines: qpNormalizeNewlines,
	qpCaretGate: qpCaretGate,
	qpAutocompleteContext: qpAutocompleteContext,
	qpApplyVariableInsert: qpApplyVariableInsert,
	qpVariableMatches: qpVariableMatches,
	qpMissingValues: qpMissingValues, qpValidatePromptDraft: qpValidatePromptDraft,
	qpNewVariable: qpNewVariable, qpDuplicatePrompt: qpDuplicatePrompt,
	qpSearchPrompts: qpSearchPrompts, qpSortPrompts: qpSortPrompts,
	qpPaginate: qpPaginate, qpPageWindow: qpPageWindow,
	qpExportPayload: qpExportPayload, qpParseBackup: qpParseBackup, qpMergeImport: qpMergeImport,
	qpYmd: qpYmd, qpParseYmd: qpParseYmd, qpAddDays: qpAddDays, qpDiffDays: qpDiffDays,
	qpIsoWeekday: qpIsoWeekday, qpWeekMonday: qpWeekMonday, qpDaysInMonth: qpDaysInMonth,
	qpMonthDiff: qpMonthDiff, qpRuleMatches: qpRuleMatches, qpExpandOccurrences: qpExpandOccurrences,
	qpNextOccurrence: qpNextOccurrence, qpRuleSummary: qpRuleSummary,
	qpCalendarCells: qpCalendarCells, qpOccurrencesByDay: qpOccurrencesByDay,
	qpWeekdayLabel: qpWeekdayLabel,
	qpPendingOccurrences: qpPendingOccurrences,
	qpCompleteOccurrence: qpCompleteOccurrence, qpReopenOccurrence: qpReopenOccurrence,
	qpSkipOccurrence: qpSkipOccurrence,
	qpBulkDeleteCompletions: qpBulkDeleteCompletions, qpRestoreCompletions: qpRestoreCompletions
};
/* Only expose a CommonJS surface when evaluated OUTSIDE the browser. Inside
 * lib/client.js `module.exports` is the Cordis plugin object and must not be
 * overwritten by this line. */
if (typeof window === 'undefined' && typeof module !== 'undefined' && module.exports) module.exports = QP_CORE;
/* ============================================================================
 * QuickPrompt · UI widgets + Prompt Library views
 * Top-level declarations only, so this file passes `node --check` on its own.
 * Components receive plain JSON data + callbacks. No ctx, no transport object.
 * All colours come from aliases enumerated out of the shipped token sheets.
 * ==========================================================================*/

/* Fluent 2 design tokens — every colour resolves to a host --dsw-alias-*
 * semantic token (see DESIGN_SYSTEM.md §3). No hex / named colours. */
var QP_C = {
	bg: 'var(--dsw-alias-bg-base)',
	layer1: 'var(--dsw-alias-bg-layer-1)',
	layer2: 'var(--dsw-alias-bg-layer-2)',
	layer3: 'var(--dsw-alias-bg-layer-3)',
	card: 'var(--dsw-alias-card-fill)',
	cardHover: 'var(--dsw-alias-card-fill-hover)',
	border: 'var(--dsw-alias-border-l2)',
	borderL1: 'var(--dsw-alias-border-l1)',
	borderL3: 'var(--dsw-alias-border-l3)',
	borderL4: 'var(--dsw-alias-border-l4)',
	text: 'var(--dsw-alias-label-primary)',
	text2: 'var(--dsw-alias-label-secondary)',
	text3: 'var(--dsw-alias-label-tertiary)',
	brand: 'var(--dsw-alias-brand-primary)',
	inverted: 'var(--dsw-alias-label-primary-inverted)',
	onColor: 'var(--dsw-alias-label-on-color)',
	danger: 'var(--dsw-alias-state-error-primary)',
	success: 'var(--dsw-alias-state-success-primary)',
	warn: 'var(--dsw-alias-state-warn-primary)',
	focus: 'var(--dsw-alias-state-business-primary)',
	hover: 'var(--dsw-alias-interactive-bg-hover)',
	hoverAccent: 'var(--dsw-alias-interactive-bg-hover-accent)',
	hoverDanger: 'var(--dsw-alias-interactive-bg-hover-danger)',
	active: 'var(--dsw-alias-interactive-bg-active)',
	btnPrimary: 'var(--dsw-alias-button-primary-fill)',
	btnPrimaryHover: 'var(--dsw-alias-button-primary-hover)',
	btnElevated: 'var(--dsw-alias-button-elevated-fill)',
	btnGhostActive: 'var(--dsw-alias-button-ghost-active-fill)',
	placeholder: 'var(--dsw-alias-state-error-primary)',
	mask: 'var(--dsw-alias-bg-mask-drop)',
	overlay: 'var(--dsw-alias-bg-overlay)',
	toastBg: 'var(--dsw-alias-toast-bg)',
	toastText: 'var(--dsw-alias-toast-label)',
	scrollThumb: 'var(--dsw-alias-scrollbar-bg-l2)',
	scrollThumbHover: 'var(--dsw-alias-scrollbar-hover-l2)'
};

/* Scoped CSS: hover / focus / scrollbars only. Colour still comes from tokens.
 * Hover rules live under (hover: hover) per the official styling contract.
 * Typography inherits host var(--dsw-font-family); radius from --dsw-radius-*. */
/* Fluent 2 component styles:
 * - controls 32px (medium) / 28px (small) / 40px (large), 4px grid spacing
 * - radius from --dsw-radius-xs/sm/md (4 / 8 / 12)
 * - focus ring 2px from --dsw-focus-ring-color (host business-primary)
 * - buttons: primary (accent fill) / default (outline) / quiet (subtle) / danger */
var QP_CSS = [
	'.qp-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;',
		'border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xs);',
		'background:transparent;color:var(--dsw-alias-label-primary);',
		'font-family:inherit;font-size:12px;line-height:32px;height:32px;padding:0 12px;cursor:pointer;',
		'text-decoration:none;transition:background-color .12s ease,border-color .12s ease,color .12s ease;white-space:nowrap}',
	'.qp-btn:disabled{opacity:.4;cursor:not-allowed}',
	'.qp-btn.qp-btn-sm{height:28px;line-height:28px;padding:0 10px;font-size:12px}',
	'.qp-btn.qp-btn-lg{height:40px;line-height:40px;padding:0 16px;font-size:14px;border-radius:var(--dsw-radius-sm)}',
	'.qp-btn-primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-inverted);border-color:transparent}',
	'.qp-btn-primary.qp-btn-danger{background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-on-color)}',
	'.qp-btn-quiet{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary)}',
	'.qp-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:transparent}',
	'.qp-btn-danger.qp-btn-lg{background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-on-color)}',
	'.qp-input,.qp-textarea,.qp-select{box-sizing:border-box;width:100%;font-family:inherit;',
		'font-size:12px;line-height:1.6;color:var(--dsw-alias-label-primary);',
		'background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);',
		'border-radius:var(--dsw-radius-xs);padding:0 12px;height:32px;outline:none}',
	'.qp-input:focus,.qp-textarea:focus,.qp-select:focus{border-color:var(--dsw-alias-border-selected)}',
	'.qp-textarea{resize:none;overflow:auto;min-height:64px;height:auto;padding:8px 12px;line-height:1.6;border-radius:var(--dsw-radius-sm)}',
	'.qp-select{cursor:pointer}',
	/* Native date/time pickers: normal line-height centres the value inside the
	 * 32px control (line-height:1.6 pushed the time text low and clipped the
	 * picker indicator — the reported misalignment). */
	'.qp-input[type="date"],.qp-input[type="time"],.qp-input[type="datetime-local"]{line-height:normal;padding:0 6px 0 12px;font-variant-numeric:tabular-nums}',
	'.qp-input[type="date"]::-webkit-calendar-picker-indicator,.qp-input[type="time"]::-webkit-calendar-picker-indicator{margin:0 0 0 2px;opacity:.65;cursor:pointer}',
	'.qp-input::placeholder,.qp-textarea::placeholder{color:var(--dsw-alias-label-tertiary)}',
	'.qp-btn:focus-visible,.qp-input:focus-visible,.qp-textarea:focus-visible,.qp-select:focus-visible,',
		'.qp-row:focus-visible,.qp-chip:focus-visible,.qp-cal-cell:focus-visible{outline:2px solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));outline-offset:2px}',
	'.qp-row{cursor:pointer;transition:background-color .12s ease;border-radius:var(--dsw-radius-sm)}',
	/* Calendar (Fluent 2 MonthPicker): 6x7 grid, cell 46px tall with the day number
	 * in a centred 26px circle (so it lines up with the weekday header above);
	 * selected = accent fill, today = accent outline, overflow days dimmed.
	 * Base look is inline-styled; this rule only resets native button chrome. */
	'.qp-cal-cell{box-sizing:border-box;font-family:inherit;appearance:none;cursor:pointer;',
		'transition:background-color .12s ease,border-color .12s ease}',
	'.qp-chip{box-sizing:border-box;display:inline-flex;align-items:center;gap:5px;',
		'border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-xs);',
		'background:transparent;color:var(--dsw-alias-label-secondary);',
		'font-family:inherit;font-size:12px;line-height:28px;height:28px;padding:0 12px;cursor:pointer;',
		'transition:background-color .12s ease,border-color .12s ease,color .12s ease}',
	'.qp-chip-on{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-inverted);border-color:transparent}',
	'.qp-scroll::-webkit-scrollbar{width:8px;height:8px}',
	'.qp-scroll::-webkit-scrollbar-thumb{background:var(--dsw-alias-scrollbar-bg-l2);border-radius:4px}',
	'.qp-scroll::-webkit-scrollbar-thumb:hover{background:var(--dsw-alias-scrollbar-hover-l2)}',
	'.qp-scroll::-webkit-scrollbar-track{background:transparent}',
	'.qp-ph{color:var(--dsw-alias-state-error-primary);background:var(--dsw-alias-bg-layer-2);',
		'border-radius:3px;padding:0 2px}',
	/* Editor variant: the textarea's OWN text stays visible (so the caret sits on
	 * real glyphs and can never look offset), and the backdrop only paints a
	 * marker behind the token. Zero padding => zero width; red underline via
	 * inset shadow => no colour change on glyphs, so nothing can drift. */
	'.qp-ph-flat{padding:0;color:inherit;border-radius:2px;',
		'box-shadow:inset 0 -2px 0 var(--dsw-alias-state-error-primary)}',
	'@media (hover: hover){',
		'.qp-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3)}',
		'.qp-btn-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover)}',
		'.qp-btn-primary.qp-btn-danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}',
		'.qp-btn-quiet:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
		'.qp-btn-danger:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover-danger)}',
		'.qp-row:hover{background:var(--dsw-alias-interactive-bg-hover)}',
		'.qp-cal-cell:hover{background:var(--dsw-alias-interactive-bg-hover)}',
		/* Selection uses the neutral selection fill (same token as the Prompt
		 * list's selected row), so a selected day must not turn accent blue on
		 * hover — the shared .qp-cal-cell:hover rule covers it. */
		'.qp-chip:hover{background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l3)}',
		'.qp-chip-on:hover{background:var(--dsw-alias-button-primary-hover)}',
		'.qp-input[type="date"]:hover::-webkit-calendar-picker-indicator,.qp-input[type="time"]:hover::-webkit-calendar-picker-indicator{opacity:1}',
	'}'
].join('');

function qpInstallStyles() {
	try {
		if (!document || document.getElementById('quickprompt-styles')) return;
		var tag = document.createElement('style');
		tag.id = 'quickprompt-styles';
		tag.textContent = QP_CSS;
		document.head.appendChild(tag);
	} catch (err) {}
}

function qpBtn(label, onClick, opts) {
	var o = opts || {};
	return e('button', {
		className: 'qp-btn' + (o.primary ? ' qp-btn-primary' : '') + (o.quiet ? ' qp-btn-quiet' : '') + (o.danger ? ' qp-btn-danger' : ''),
		type: 'button', title: o.title || '', disabled: !!o.disabled, onClick: onClick,
		style: o.style || null,
		'aria-label': o.title || (typeof label === 'string' ? label : undefined)
	}, label);
}

/* Pushpin icon (Fluent 2 pin affordance): outline when unpinned, accent-filled
 * when pinned. The old \u25C9 / \u25CB glyphs read as radio buttons, not "pin to
 * top" — reported as unclear. 16x16 viewBox so it aligns with the icon buttons. */
function qpPinIcon(active) {
	var on = !!active;
	return e('svg', {
		width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false',
		style: {
			display: 'block',
			color: on ? 'var(--dsw-alias-state-business-primary)' : 'inherit'
		}
	},
		e('path', {
			d: 'M5.6 2.5 H10.4 V6.3 L12.1 8.6 H3.9 L5.6 6.3 Z',
			fill: on ? 'currentColor' : 'none',
			stroke: 'currentColor', strokeWidth: 1.2, strokeLinejoin: 'round'
		}),
		e('path', {
			d: 'M8 8.6 V13.4',
			fill: 'none', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round'
		})
	);
}

function qpIconBtn(glyph, onClick, title, opts) {
	var o = opts || {};
	return e('button', {
		className: 'qp-btn qp-btn-quiet' + (o.danger ? ' qp-btn-danger' : ''),
		type: 'button', title: title, 'aria-label': title, onClick: function (ev) {
			ev.stopPropagation(); onClick(ev);
		},
		style: { padding: '3px 7px', fontSize: 13, minWidth: 26 }
	}, glyph);
}

function qpInput(value, onChange, placeholder, opts) {
	var o = opts || {};
	return e('input', {
		className: 'qp-input', type: o.type || 'text', value: value, placeholder: placeholder || '',
		disabled: !!o.disabled, onChange: function (ev) { onChange(ev.target.value); },
		style: o.style || null
	});
}

/* A real component owns the hooks. Rendering it as an ELEMENT (rather than
 * calling it as a helper) keeps the parent's hook count constant even when
 * qpTextarea() is used inside .map() loops or conditional branches.
 * Calling a hook-owning helper directly makes React count those hooks as the
 * caller's -> "Rendered more hooks than during the previous render" -> the
 * entire panel unmounts (white screen) when a variable is added. */
function QpTextarea(props) {
	var o = props.opts || {};
	var ref = useRef(null);
	useEffect(function () {
		var el = ref.current;
		if (!el) return;
		el.style.height = 'auto';
		var line = 20;
		var lines = Math.max(3, Math.min(o.maxRows || 12, Math.ceil(el.scrollHeight / line)));
		el.style.height = (lines * line + 14) + 'px';
	}, [props.value]);
	return e('textarea', {
		ref: ref, className: 'qp-textarea', value: props.value, placeholder: props.placeholder || '',
		disabled: !!o.disabled, spellCheck: false,
		onChange: function (ev) { props.onChange(ev.target.value); },
		style: o.style || null
	});
}

/* Keep the four-argument signature so every call site stays unchanged. */
function qpTextarea(value, onChange, placeholder, opts) {
	return e(QpTextarea, {
		value: value, onChange: onChange, placeholder: placeholder, opts: opts || {}
	});
}

/* Template editor with IN-PLACE variable highlighting AND a caret-anchored
 * variable autocomplete.
 *
 * A <textarea> draws one colour for its whole value, so the coloured glyphs
 * come from a backdrop layer that renders the same text with {{placeholders}}
 * wrapped in .qp-ph; the textarea sits on top with transparent glyphs and a
 * visible caret. Both layers share the exact same font metrics, padding and
 * border so characters land on the same pixel.
 *
 * IME SAFETY: while a composition is active the textarea switches back to its
 * normal colour and the backdrop is hidden. Otherwise Chinese candidates would
 * be transparent and the user would type blind — the reason the naive version
 * of this trick is unusable in a Chinese-first product.
 *
 * AUTOCOMPLETE: typing "{{" (half- or full-width) opens a list of variables
 * anchored to the caret. The caret's x/y is measured with an invisible mirror
 * of the same text (there is no API for caret coordinates), then a popup is
 * placed there, flipped above the line when it would overflow. */
var QP_AC = { close: null };

function QpTemplateEditor(props) {
	var o = props.opts || {};
	var taRef = useRef(null);
	var backRef = useRef(null);
	var wrapRef = useRef(null);
	var mirrorRef = useRef(null);
	var markerRef = useRef(null);
	var caretRef = useRef(0);
	var suppressRef = useRef(false);
	/* Ref, not state: compositionstart and the following input event can land in
	 * one batch, so the handler must see the flag synchronously. */
	var composingRef = useRef(false);
	var [composing, setComposing] = useState(false);
	var [ac, setAc] = useState(null);
	/* A safe default keeps the popup visible even before the mirror has been
	 * measured (first paint / detached layout). */
	var [pos, setPos] = useState({ top: 34, left: 12 });

	/* One normalised source of truth: the textarea reports LF, so CRLF in the
	 * stored value would shift every index by one per preceding line break. */
	var text = qpNormalizeNewlines(props.value);
	var variables = props.variables || [];
	var items = ac ? buildRows(ac.query) : [];

	/* Grow with the content, same 3..maxRows rule as QpTextarea. */
	useEffect(function () {
		var el = taRef.current;
		if (!el) return;
		el.style.height = 'auto';
		var line = 20;
		var lines = Math.max(3, Math.min(o.maxRows || 12, Math.ceil(el.scrollHeight / line)));
		/* Exact fit: padding 8+8 plus border 1+1 = 18. Using +14 left a 4px
		 * overflow, so the textarea ALWAYS carried an 8px scrollbar while the
		 * backdrop did not — an 8px (≈ one character) width difference that makes
		 * the caret and the coloured text disagree. */
		el.style.height = (lines * line + 18) + 'px';
	}, [props.value]);

	/* Caret placement after a programmatic insert.
	 *
	 * Do NOT restore from a useEffect on [value]: the effect fires after commit,
	 * and a click that the mouse still delivers can move the caret afterwards —
	 * and if the value happens not to change the pending position survives and
	 * drags the caret back on every later edit ("caret is stuck, cannot reach the
	 * end"). Instead the caller schedules a short, length-guarded retry. */
	function applyCaret(at, expectLen) {
		var el = taRef.current;
		if (!el) return;
		var target = qpCaretGate(el.value, expectLen, at);
		if (target === null) return;
		try { el.setSelectionRange(target, target); } catch (err) {}
	}

	/* Let the panel-level Escape handler close the popup: window capture runs
	 * before the textarea's own keydown, so the editor never sees that key. */
	useEffect(function () {
		QP_AC.close = ac ? function () { setAc(null); } : null;
		return function () { QP_AC.close = null; };
	}, [ac]);

	/* Measure the caret with the mirror, then clamp / flip the popup. */
	useEffect(function () {
		if (!ac) return;
		var ta = taRef.current;
		var wrap = wrapRef.current;
		var marker = markerRef.current;
		if (!ta || !wrap || !marker) return;
		var lineH = 20;
		var top = marker.offsetTop - ta.scrollTop + lineH + 4;
		var left = marker.offsetLeft;
		var maxLeft = Math.max(0, wrap.clientWidth - 244);
		if (left > maxLeft) left = maxLeft;
		if (top + 204 > wrap.clientHeight) {
			top = Math.max(0, marker.offsetTop - ta.scrollTop - 204);
		}
		if (top !== pos.top || left !== pos.left) setPos({ top: top, left: left });
	}, [ac, props.value]);

	function syncScroll() {
		var ta = taRef.current;
		var back = backRef.current;
		if (!ta || !back) return;
		back.scrollTop = ta.scrollTop;
		back.scrollLeft = ta.scrollLeft;
		/* Deliberately NOT closing the popup here: the auto-height effect resizes
		 * the field on every keystroke and can emit a scroll event, which would
		 * kill the popup in the same frame it opened. */
	}

	function buildRows(query) {
		var rows = qpVariableMatches(variables, query, 8);
		if (typeof props.onCreateVariable !== 'function') {
			rows = rows.filter(function (r) { return !r.create; });
		}
		/* "{{" must always give feedback: with no variables yet (a brand-new
		 * prompt) there is nothing to list, so show a one-line hint instead of
		 * silently doing nothing — that silence is what users read as "broken". */
		if (!rows.length && !query) rows = [{ hint: true, name: '' }];
		else if (!rows.length) rows = [{ hint: true, name: '', text: '没有匹配的变量' }];
		return rows;
	}

	/* Trigger detection is STATE based, not keystroke-delta based: whether the
	 * caret sits inside an unclosed "{{" is the only thing that matters. A delta
	 * heuristic breaks under Chinese IME, where the braces arrive inside a
	 * composition event and the change fires while `composing` is still true. */
	function syncTrigger(value, caret) {
		var ctx = qpAutocompleteContext(value, caret);
		if (!ctx) { if (ac) setAc(null); return; }
		if (ac && ac.start === ctx.start && ac.query === ctx.query && ac.caret === ctx.caret) return;
		setAc({ start: ctx.start, caret: ctx.caret, query: ctx.query, active: 0 });
	}

	function handleChange(ev) {
		var el = ev.target;
		var next = qpNormalizeNewlines(el.value);
		var caret = typeof el.selectionStart === 'number' ? el.selectionStart : next.length;
		caretRef.current = caret;
		props.onChange(next);
		/* A real paste must not pop the list; IME input is resolved on
		 * compositionend, where the committed text is available. */
		if (suppressRef.current) { suppressRef.current = false; if (ac) setAc(null); return; }
		if (composingRef.current) return;
		syncTrigger(next, caret);
	}

	function choose(row) {
		if (!row || row.hint || !ac) return;
		var ta = taRef.current;
		/* Prefer the live DOM selection: caretRef can be one event behind when the
		 * pick is made with the mouse. */
		var caret = ta && typeof ta.selectionStart === 'number' ? ta.selectionStart : caretRef.current;
		var applied = qpApplyVariableInsert(text, caret, ac, row.name);
		if (row.create && typeof props.onCreateVariable === 'function') props.onCreateVariable(row.name);
		setAc(null);
		if (applied.content !== text) props.onChange(applied.content);
		/* Land the caret after "}}" deterministically. Two guarded retries:
		 * the first runs after React commits the new value, the second after the
		 * click the mouse may still deliver (picking an item removes it, and the
		 * resulting click can re-position the caret inside the token). The length
		 * guard means a retry is skipped if the user already typed something. */
		var at = applied.caret;
		var expectLen = applied.content.length;
		setTimeout(function () { applyCaret(at, expectLen); }, 0);
		setTimeout(function () { applyCaret(at, expectLen); }, 60);
	}

	function handleKeyDown(ev) {
		if (typeof ev.target.selectionStart === 'number') caretRef.current = ev.target.selectionStart;
		if (!ac || !items.length) return;
		var n = items.length;
		if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
			ev.preventDefault();
			var step = ev.key === 'ArrowDown' ? 1 : -1;
			setAc(Object.assign({}, ac, { active: (ac.active + step + n) % n }));
			return;
		}
		if (ev.key === 'Enter' || ev.key === 'Tab') {
			var current = items[Math.max(0, Math.min(n - 1, ac.active))];
			/* A hint row is not selectable: let Enter behave normally. */
			if (current && current.hint) { setAc(null); return; }
			ev.preventDefault();
			choose(current);
			return;
		}
		if (ev.key === 'Escape') {
			ev.preventDefault();
			ev.stopPropagation();
			setAc(null);
		}
	}

	/* Identical box model on every layer — any divergence shows up as glyphs
	 * drifting against their highlight or a popup anchored to the wrong spot. */
	var shared = {
		boxSizing: 'border-box', width: '100%', margin: 0,
		/* Every metric that affects glyph advance is pinned on BOTH layers. A
		 * <textarea> otherwise keeps its UA font-weight / spacing while the div
		 * inherits from the panel, so the same characters occupy different widths
		 * and the caret drifts (reported as "the caret is one position left"). */
		fontFamily: 'inherit', fontSize: 12, fontStyle: 'normal', fontWeight: 'normal',
		fontVariant: 'normal', lineHeight: '20px',
		letterSpacing: 'normal', wordSpacing: 'normal', textTransform: 'none',
		textIndent: 0, tabSize: 4, direction: 'ltr',
		whiteSpace: 'pre-wrap',
		wordBreak: 'break-word', overflowWrap: 'break-word',
		padding: '8px 12px', borderWidth: 1, borderStyle: 'solid',
		borderRadius: 'var(--dsw-radius-sm)'
	};

	var mirror = e('div', {
		ref: mirrorRef, 'aria-hidden': 'true', 'data-qp-role': 'mirror',
		style: Object.assign({}, shared, {
			position: 'absolute', top: 0, left: 0, right: 0, zIndex: -1,
			visibility: 'hidden', pointerEvents: 'none', height: 'auto',
			background: 'transparent', borderColor: 'transparent'
		})
	},
		e('span', null, ac ? text.slice(0, ac.caret) : ''),
		e('span', { ref: markerRef, style: { display: 'inline-block', width: 0, height: '20px' } })
	);

	var dropdown = ac && items.length ? e('div', {
		key: 'qp-ac', className: 'qp-scroll', role: 'listbox',
		style: {
			position: 'absolute', zIndex: 45, top: pos.top, left: pos.left,
			minWidth: 200, maxWidth: 260, maxHeight: 200, overflow: 'auto',
			padding: 4, background: QP_C.layer1,
			border: '0.5px solid ' + QP_C.border,
			borderRadius: 'var(--dsw-radius-sm)',
			boxShadow: 'var(--dsw-elevation-panel)'
		}
	}, items.map(function (row, i) {
		if (row.hint) {
			return e('div', {
				key: 'ac-hint',
				style: { padding: '6px 8px', fontSize: 11, color: QP_C.text3, lineHeight: 1.6 }
			}, row.text || '输入变量名后按 Enter 新建，例如 {{topic}}');
		}
		return e('div', {
			key: 'ac-' + (row.create ? 'new-' : '') + row.name,
			role: 'option', 'aria-selected': i === ac.active ? 'true' : 'false',
			title: '{{' + row.name + '}}',
			onMouseDown: function (ev) { ev.preventDefault(); choose(row); },
			onMouseEnter: function () { if (i !== ac.active) setAc(Object.assign({}, ac, { active: i })); },
			style: {
				display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer',
				padding: '6px 8px', borderRadius: 'var(--dsw-radius-xs)',
				background: i === ac.active ? QP_C.active : 'transparent',
				fontSize: 12, color: QP_C.text
			}
		},
			e('code', { style: { fontSize: 11, color: QP_C.placeholder, background: 'transparent', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 168 } }, '{{' + row.name + '}}'),
			e('span', { style: { flex: 1 } }),
			e('span', { style: { fontSize: 10, color: row.create ? QP_C.brand : QP_C.text3, whiteSpace: 'nowrap' } },
				row.create ? '新建变量 ↵' : '变量')
		);
	})) : null;

	return e('div', { ref: wrapRef, style: { position: 'relative', width: '100%' } },
		mirror,
		e('div', {
			ref: backRef, 'aria-hidden': 'true', 'data-qp-role': 'highlight', className: 'qp-scroll',
			style: Object.assign({}, shared, {
				position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 0,
				/* Same overflow mode as the textarea so a scrollbar reserves the
				 * same width on both layers — otherwise the wrap point differs and
				 * every glyph drifts once the field starts scrolling. */
				overflow: 'auto', pointerEvents: 'none',
				color: QP_C.text, background: QP_C.bg, borderColor: QP_C.border,
				visibility: composing ? 'hidden' : 'visible'
			})
		},
			e('div', { style: { minHeight: '100%', boxSizing: 'border-box' } },
				text ? qpHightlightTemplate(text, true) : null)
		),
		e('textarea', {
			ref: taRef, className: 'qp-textarea qp-scroll', value: text,
			placeholder: props.placeholder || '', disabled: !!o.disabled, spellCheck: false,
			onChange: handleChange,
			onKeyDown: handleKeyDown,
			onScroll: syncScroll,
			onClick: function (ev) {
				if (typeof ev.target.selectionStart === 'number') caretRef.current = ev.target.selectionStart;
				if (ac) setAc(null);
			},
			onBlur: function () { if (ac) setAc(null); },
			onPaste: function () { suppressRef.current = true; },
			onCompositionStart: function () { composingRef.current = true; setComposing(true); if (ac) setAc(null); },
			/* The committed text only exists here, so this is where IME users must
			 * be re-evaluated — otherwise "{{" typed through an IME never triggers. */
			onCompositionEnd: function (ev) {
				composingRef.current = false;
				setComposing(false);
				var el = ev.target || {};
				var committed = typeof el.value === 'string' ? qpNormalizeNewlines(el.value) : text;
				var caret = typeof el.selectionStart === 'number' ? el.selectionStart : committed.length;
				caretRef.current = caret;
				syncTrigger(committed, caret);
			},
			style: Object.assign({}, shared, o.style || {}, {
				position: 'relative', zIndex: 1, display: 'block',
				resize: 'none', minHeight: 64, background: 'transparent',
				borderColor: QP_C.border,
				/* Never transparent: the caret must be drawn over the real glyphs.
				 * A coloured twin layer can never guarantee pixel-identical metrics. */
				color: QP_C.text,
				caretColor: QP_C.text
			})
		}),
		dropdown
	);
}

/* Element factory — mirrors qpTextarea so call sites read the same way.
 * Pass `variables` + `onCreateVariable` in opts to enable the autocomplete. */
function qpTemplateEditor(value, onChange, placeholder, opts) {
	var o = opts || {};
	return e(QpTemplateEditor, {
		value: value, onChange: onChange, placeholder: placeholder, opts: o,
		variables: o.variables || [],
		onCreateVariable: o.onCreateVariable || null
	});
}

function qpSelect(value, onChange, options, opts) {
	var o = opts || {};
	return e('select', {
		className: 'qp-select', value: value, disabled: !!o.disabled,
		onChange: function (ev) { onChange(ev.target.value); }, style: o.style || null
	}, (options || []).map(function (op) {
		return e('option', { key: op.value, value: op.value }, op.label);
	}));
}

function qpChip(label, active, onClick, title) {
	return e('button', {
		className: 'qp-chip' + (active ? ' qp-chip-on' : ''), type: 'button',
		title: title || '', onClick: onClick
	}, label);
}

function qpLabel(text, extra) {
	return e('div', {
		style: {
			fontSize: 10, fontWeight: 600, letterSpacing: 0.8, textTransform: 'uppercase',
			color: QP_C.text3, marginBottom: 6, marginTop: (extra && extra.top) || 0
		}
	}, text);
}

function qpCard(children, style) {
	return e('div', {
		style: Object.assign({
			boxSizing: 'border-box', background: QP_C.layer1,
			border: '1px solid ' + QP_C.border, borderRadius: 'var(--dsw-radius-sm)', padding: 16
		}, style || {})
	}, children);
}

function qpEmpty(title, hint, action) {
	return e('div', {
		style: {
			display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
			gap: 8, padding: '48px 24px', textAlign: 'center', color: QP_C.text3
		}
	},
		e('div', { style: { fontSize: 28, lineHeight: 1 } }, '\u25C7'),
		e('div', { style: { fontSize: 14, fontWeight: 600, color: QP_C.text2 } }, title),
		e('div', { style: { fontSize: 12, lineHeight: 1.7, maxWidth: 360 } }, hint),
		action || null
	);
}

function qpConfirm(modal, onCancel) {
	if (!modal) return null;
	/* Two shapes: a plain {confirmText,onConfirm} pair, or `actions: [{label,
	 * onClick, primary, danger}]` for multi-choice dialogs (e.g. delete one
	 * occurrence vs the whole series). Every action closes the dialog itself,
	 * so callers never need an extra dismiss step. */
	var actions = Array.isArray(modal.actions) && modal.actions.length
		? modal.actions.map(function (a, i) {
			return qpBtn(a.label, function () { a.onClick(); onCancel(); },
				{ primary: !!a.primary, danger: !!a.danger, quiet: a.quiet });
		})
		: [
			qpBtn('取消', onCancel, { quiet: true }),
			qpBtn(modal.confirmText || '确认', function () { modal.onConfirm(); onCancel(); }, { primary: !modal.danger, danger: !!modal.danger })
		];
	return e('div', {
		style: {
			position: 'absolute', inset: 0, zIndex: 40, display: 'flex',
			alignItems: 'center', justifyContent: 'center',
			background: 'var(--dsw-alias-bg-mask-drop)'
		}, onClick: onCancel
	},
		e('div', {
			style: {
				boxSizing: 'border-box', width: 'min(420px, 90%)', padding: 20, borderRadius: 'var(--dsw-radius-md)',
				background: QP_C.layer1, border: '0.5px solid ' + QP_C.border,
				boxShadow: 'var(--dsw-elevation-prominent)'
			}, onClick: function (ev) { ev.stopPropagation(); }
		},
			e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text, marginBottom: 10 } }, modal.title),
			e('div', { style: { fontSize: 12, lineHeight: 1.8, color: QP_C.text2, whiteSpace: 'pre-wrap' } }, modal.message),
			e('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20, flexWrap: 'wrap' } }, actions)
		)
	);
}

/* Write text to the clipboard only from an explicit user gesture. */
function qpCopy(text, onDone, onFail) {
	try {
		if (navigator.clipboard && navigator.clipboard.writeText) {
			navigator.clipboard.writeText(text).then(function () { onDone && onDone(); }, function (err) { onFail && onFail(err); });
			return;
		}
	} catch (err) {}
	try {
		var ta = document.createElement('textarea');
		ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
		document.body.appendChild(ta); ta.select();
		var ok = document.execCommand('copy');
		document.body.removeChild(ta);
		if (ok) onDone && onDone(); else onFail && onFail(new Error('copy rejected'));
	} catch (err) { onFail && onFail(err); }
}

/* Highlight {{placeholders}} with the host's semantic state alias.
 * `flat` is for the editor backdrop: padding must be zero there or the coloured
 * text stops aligning with the transparent textarea glyphs (and therefore with
 * the caret). The detail view keeps the padded chip. */
function qpHightlightTemplate(content, flat) {
	var text = String(content || '');
	var cls = flat ? 'qp-ph qp-ph-flat' : 'qp-ph';
	var out = [];
	var pos = 0, k = 0;
	while (pos < text.length) {
		var open = text.indexOf('{{', pos);
		if (open < 0) { out.push(text.slice(pos)); break; }
		var close = text.indexOf('}}', open + 2);
		if (close < 0) { out.push(text.slice(pos)); break; }
		var name = text.slice(open + 2, close);
		if (!name || name.indexOf('\n') >= 0 || name.indexOf('{') >= 0 || name.indexOf('}') >= 0) {
			out.push(text.slice(pos, open + 2)); pos = open + 2; continue;
		}
		if (open > pos) out.push(text.slice(pos, open));
		out.push(e('span', { key: 'ph' + (k++), className: cls }, text.slice(open, close + 2)));
		pos = close + 2;
	}
	return out;
}

function qpFormatTime(ts) {
	if (!ts) return '—';
	try {
		var d = new Date(ts);
		return qpYmd(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
	} catch (err) { return '—'; }
}

/* ---------------------------------------------------------------------------
 * Sidebar row icon (ownerProps: size, active)
 * -------------------------------------------------------------------------*/
function SidebarIcon(props) {
	var active = !!(props && props.active);
	var size = props && typeof props.size === 'number' && props.size > 0 ? props.size : 18;
	return e('span', {
		'data-quickprompt': 'sidebar-row-icon', title: 'QuickPrompt',
		style: {
			display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
			width: size, height: size, fontSize: 10, lineHeight: 1, fontWeight: 700,
			letterSpacing: 0.2, borderRadius: 5,
			background: active ? QP_C.brand : QP_C.layer2,
			color: active ? QP_C.inverted : QP_C.brand
		}
	}, 'QP');
}

/* ---------------------------------------------------------------------------
 * Prompt form — one screen: category (+ inline create), variable switch,
 * variable editor, title / original template. (DESCRIPTION removed per product decision; data field kept for compat)
 * -------------------------------------------------------------------------*/
function PromptForm(props) {
	var store = props.store;
	var state = store.getState();
	var editing = props.promptId ? state.prompts.filter(function (p) { return p.id === props.promptId && !p.deletedAt; })[0] : null;
	var [title, setTitle] = useState(editing ? editing.title : '');
	var description = editing ? editing.description : '';
	var [content, setContent] = useState(editing ? editing.content : '');
	var [categoryId, setCategoryId] = useState(editing ? editing.categoryId : QP_DEFAULT_CATEGORY_ID);
	var [variables, setVariables] = useState(editing ? qpClone(editing.variables) : []);
	var [inlineCat, setInlineCat] = useState(false);
	var [newCat, setNewCat] = useState('');
	var [error, setError] = useState('');
	var [notice, setNotice] = useState('');
	var [copied, setCopied] = useState('');

	var cats = state.categories.filter(function (c) { return !c.deletedAt; });
	var catOptions = cats.map(function (c) { return { value: c.id, label: c.name }; });

	var unused = qpUnusedVariables(content, variables);
	var undeclared = qpUndeclaredPlaceholders(content, variables);

	function createInline() {
		/* Batch creation from the modal: one category name per line, same
		 * behaviour as the 分类 tab. First created category becomes selected. */
		var lines = String(newCat || '').split(String.fromCharCode(10)).filter(function (x) { return x.trim() !== ''; });
		if (!lines.length) { setError('请至少输入一个分类名称'); return; }
		var first = null, created = 0, skipped = [];
		store.update(function (draft) {
			var r = qpCreateCategories(draft, newCat);
			created = r.created.length;
			skipped = r.skipped;
			if (r.created.length) first = r.created[0];
		});
		if (!created) {
			setError('没有创建任何分类' + (skipped.length ? '：' + skipped.map(function (s) { return '「' + s.name + '」' + s.reason; }).join('；') : ''));
			return;
		}
		setError('');
		setNotice('已创建 ' + created + ' 个分类' + (skipped.length ? '，跳过 ' + skipped.length + ' 个' : ''));
		setInlineCat(false);
		setNewCat('');
		if (first) setCategoryId(first.id);
	}

	function addVariable() {
		/* Prefer a placeholder already present in the template but not declared
		 * yet; otherwise generate a unique variable_N. */
		setVariables(variables.concat([qpNewVariable(content, variables)]));
	}
	function patchVar(i, patch) {
		var prev = variables[i] || {};
		var next = variables.slice();
		next[i] = Object.assign({}, prev, patch);
		/* Renaming a variable rewrites its {{placeholders}} in the template at the
		 * same moment, so a half-finished rename can never leave the template
		 * pointing at a name that no longer exists. Typing incrementally is safe:
		 * each keystroke renames from the previous name to the current one.
		 * Empty / whitespace-only names are skipped (the field is mid-edit and
		 * validation will complain on submit). */
		if (Object.prototype.hasOwnProperty.call(patch, 'name') && typeof patch.name === 'string') {
			var renamed = qpRenameVariableOccurrences(content, prev.name, patch.name);
			if (renamed.count) {
				setContent(renamed.content);
				setNotice('已同步模板中 ' + renamed.count + ' 处 {{' + prev.name + '}} → {{' + patch.name + '}}');
			} else if (notice && notice.indexOf('已同步模板') === 0) {
				setNotice('');
			}
		}
		setVariables(next);
	}
	/* Deleting a variable also deletes its {{placeholders}} from the template,
	 * so a removed variable cannot leave dangling references behind. */
	function removeVariable(i) {
		var v = variables[i];
		if (!v) return;
		var removed = qpRemoveVariableOccurrences(content, v.name);
		if (removed.count) {
			setContent(removed.content);
			setNotice('已从模板中删除 ' + removed.count + ' 处 {{' + v.name + '}}');
		} else if (notice && (notice.indexOf('已同步模板') === 0 || notice.indexOf('已从模板中删除') === 0)) {
			setNotice('');
		}
		setVariables(variables.filter(function (_, j) { return j !== i; }));
	}

	/* Creating a variable from inside the autocomplete: no confirmation, the
	 * entry is added and the {{name}} token is inserted by the editor. */
	function createVariableFromTemplate(name) {
		var clean = String(name == null ? '' : name).trim();
		if (!clean) return;
		var lower = clean.toLowerCase();
		if (variables.some(function (v) { return String(v.name).toLowerCase() === lower; })) return;
		setVariables(variables.concat([{
			name: clean, type: 'text', value: '', defaultValue: '', required: false, description: ''
		}]));
	}

	function submit() {
		var check = qpValidatePromptDraft({ title: title, content: content, variables: variables }, state.categories);
		if (check.errors.length) { setError(check.errors.join('；')); return; }
		var id = editing ? editing.id : qpUid('prompt');
		var ts = qpNow();
		var record = {
			id: id, title: title.trim(), description: description, content: content,
			categoryId: categoryId || QP_DEFAULT_CATEGORY_ID,
			tags: editing ? editing.tags : [],
			favorite: editing ? editing.favorite : false,
			pinned: editing ? editing.pinned : false,
			/* A value typed on this screen becomes the variable's persisted
			 * default, so 复制变量内容 / 复制原始模板 keep producing it later
			 * even after the live value is cleared. */
			variables: variables.map(function (v) {
				var val = typeof v.value === 'string' ? v.value : '';
				var def = typeof v.defaultValue === 'string' && v.defaultValue !== '' ? v.defaultValue : val;
				return Object.assign({}, v, { type: 'text', value: val, defaultValue: def });
			}),
			createdAt: editing ? editing.createdAt : ts,
			updatedAt: ts, deletedAt: null
		};
		store.update(function (draft) {
			if (editing) {
				for (var i = 0; i < draft.prompts.length; i++)
					if (draft.prompts[i].id === id) { draft.prompts[i] = record; break; }
			} else draft.prompts.unshift(record);
		});
		props.onDone(id);
	}

	var rowStyle = { marginBottom: 16 };
	return e('div', { style: { position: 'relative', boxSizing: 'border-box', height: '100%', overflow: 'hidden' } },
		e('div', { className: 'qp-scroll', style: { boxSizing: 'border-box', height: '100%', overflow: 'auto', padding: '22px 26px 90px' } },
		e('div', { style: { display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 } },
			e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text } }, editing ? '编辑 Prompt' : '新建 Prompt'),
			e('div', { style: { fontSize: 11, color: QP_C.text3 } }, '分类、变量、模板与创建全部在本页完成')
		),
		e('div', { style: Object.assign({ maxWidth: 880 }, rowStyle) },
			qpLabel('分类'),
			e('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
				e('div', { style: { width: 220 } }, qpSelect(categoryId, setCategoryId, catOptions)),
				qpBtn('+ 新建分类', function () { setInlineCat(!inlineCat); setError(''); }, { quiet: true })
			),
			inlineCat ? e('div', { style: { display: 'flex', gap: 8, marginTop: 10, alignItems: 'center' } },
				e('div', { style: { flex: 1, maxWidth: 320 } }, qpInput(newCat, function (v) { setNewCat(v); setError(''); }, '输入分类名称')),
				qpBtn('创建', createInline, { primary: true }),
				qpBtn('取消', function () { setInlineCat(false); setNewCat(''); setError(''); }, { quiet: true })
			) : null
		),
		e('div', { style: rowStyle },
			qpLabel('变量'),
			e('div', { style: { fontSize: 10, color: QP_C.text3, marginTop: -2, marginBottom: 8 } },
				'改变量名或删除变量会自动同步更新模板中对应的 {{变量名}}'),
			qpCard([
				variables.length === 0 ? e('div', { key: 'none', style: { fontSize: 12, color: QP_C.text3, marginBottom: 10 } }, '未添加变量。需要时点击下面的「添加变量」。') : null,
				variables.map(function (v, i) {
					/* Key MUST NOT contain the variable name: a name-based key changes on
					 * every keystroke, so React unmounts and remounts the row and the
					 * focused input is destroyed mid-typing. Position is stable while
					 * typing; inputs are controlled, so index keys cannot show stale
					 * values after a delete. */
					return e('div', { key: 'var-' + i, style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' } },
						e('div', { style: { width: 170 } }, qpInput(v.name, function (x) { patchVar(i, { name: x }); }, '变量名')),
						qpIconBtn('\u2398', function () {
							qpCopy('{{' + v.name + '}}', function () { setCopied(v.name); setError(''); }, function () { setError('复制失败，请手动选择'); });
						}, '复制 {{' + v.name + '}}'),
						e('div', { style: { flex: 1, minWidth: 220 } }, qpInput(v.value, function (x) { patchVar(i, { value: x }); }, '变量值（单行）')),
						e('label', { style: { display: 'flex', alignItems: 'center', gap: 4, fontSize: 11, color: QP_C.text2, paddingTop: 8 } },
							e('input', { type: 'checkbox', checked: !!v.required, onChange: function (ev) { patchVar(i, { required: ev.target.checked }); } }), '必填'),
						qpIconBtn('\u2715', function () { removeVariable(i); }, '删除变量（同时移除模板中的引用）', { danger: true })
					);
				}),
				e('div', { key: 'add', style: { display: 'flex', gap: 10, alignItems: 'center', marginTop: 6 } },
					qpBtn('添加变量', addVariable),
					e('span', { style: { fontSize: 11, color: QP_C.text3 } }, '模板中用 {{变量名}} 引用'),
					copied ? e('span', { style: { fontSize: 11, color: QP_C.success } }, '已复制 {{' + copied + '}}') : null
				),
				(undeclared.length || unused.length) ? e('div', { key: 'warn', style: { marginTop: 12, fontSize: 11, lineHeight: 1.8, color: QP_C.warn } },
					undeclared.length ? '未声明定义的占位符：' + undeclared.join('、') + '　' : '',
					unused.length ? '未被模板使用的变量：' + unused.join('、') : ''
				) : null
			])
		),
		e('div', { style: rowStyle }, qpLabel('标题'), qpInput(title, function (v) { setTitle(v); setError(''); }, '必填，例如：产品对比表生成')),
		e('div', { style: rowStyle },
			qpLabel('原始模板'),
			qpTemplateEditor(content, setContent, '用 {{variable_name}} 插入变量，支持长文本与换行', {
				maxRows: 12, style: { minHeight: 160 },
				variables: variables, onCreateVariable: createVariableFromTemplate
			}),
			e('div', { style: { marginTop: 8, fontSize: 11, color: QP_C.text3 } },
				'检测到的占位符：' + (qpExtractPlaceholders(content).join('、') || '无') +
				(qpExtractPlaceholders(content).length ? '（模板中已实时标红）' : ''))
		),
		!inlineCat && error ? e('div', { style: { fontSize: 12, color: QP_C.danger, marginBottom: 12 } }, error) : null,
		notice ? e('div', { style: { fontSize: 12, color: QP_C.text3, marginBottom: 12 } }, notice) : null,
		e('div', { style: { display: 'flex', gap: 8, paddingTop: 8, borderTop: '0.5px solid ' + QP_C.border } },
			qpBtn(editing ? '保存修改' : '创建 Prompt', submit, { primary: true, disabled: !title.trim() }),
			qpBtn('取消', props.onCancel, { quiet: true })
		)
		),
		/* Batch category modal — same one-name-per-line behaviour as the 分类 tab. */
		inlineCat ? e('div', {
			style: {
				position: 'absolute', inset: 0, zIndex: 40, display: 'flex',
				alignItems: 'center', justifyContent: 'center',
				background: 'var(--dsw-alias-bg-mask-drop)'
			}, onClick: function () { setInlineCat(false); setNewCat(''); setError(''); }
		},
			e('div', {
				style: {
					boxSizing: 'border-box', width: 'min(520px, 92%)', padding: 20,
					borderRadius: 'var(--dsw-radius-md)', background: QP_C.layer1,
					border: '1px solid ' + QP_C.border, boxShadow: 'var(--dsw-elevation-prominent)'
				}, onClick: function (ev) { ev.stopPropagation(); }
			},
				e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text, marginBottom: 6 } }, '新建分类'),
				e('div', { style: { fontSize: 11, color: QP_C.text3, lineHeight: 1.8, marginBottom: 12 } },
					'每行一个分类名称；输入多行即批量创建。空白行忽略，重名会跳过。'),
				qpTextarea(newCat, function (v) { setNewCat(v); setError(''); }, '例如：\n产品\n营销\n研发', { maxRows: 10, style: { minHeight: 120 } }),
				e('div', { style: { marginTop: 8, fontSize: 11, color: QP_C.text3 } },
					'将创建 ' + String(newCat || '').split(String.fromCharCode(10)).filter(function (x) { return x.trim() !== ''; }).length + ' 个分类'),
				error ? e('div', { style: { marginTop: 8, fontSize: 12, color: QP_C.danger } }, error) : null,
				e('div', { style: { display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 } },
					qpBtn('取消', function () { setInlineCat(false); setNewCat(''); setError(''); }, { quiet: true }),
					qpBtn('创建', createInline, { primary: true, disabled: !String(newCat || '').trim() })
				)
			)
		) : null
	);
}

/* ---------------------------------------------------------------------------
 * Prompt detail — inline variables, editable original, rendered preview.
 * -------------------------------------------------------------------------*/
function PromptDetail(props) {
	var store = props.store;
	var state = store.getState();
	var p = state.prompts.filter(function (x) { return x.id === props.promptId && !x.deletedAt; })[0];
	/* Hooks MUST run before any early return. Selecting / clearing a prompt
	 * must not change the hook sequence or React unmounts the whole panel. */
	var [editingTemplate, setEditingTemplate] = useState(false);
	var [draftContent, setDraftContent] = useState(p ? p.content : '');
	var [toast, setToast] = useState('');
	var pid = p ? p.id : null;
	useEffect(function () {
		if (!p) return;
		setDraftContent(p.content); setEditingTemplate(false);
	}, [pid]);
	if (!p) return qpEmpty('未选中 Prompt', '从左侧列表选择一条，或新建一条 Prompt。');

	var missing = qpMissingValues(p.variables);

	function patch(patchObj) {
		store.update(function (draft) {
			for (var i = 0; i < draft.prompts.length; i++) if (draft.prompts[i].id === p.id) {
				Object.assign(draft.prompts[i], patchObj, { updatedAt: qpNow() }); break;
			}
		});
	}
	function patchVar(i, obj) {
		var next = qpClone(p.variables); next[i] = Object.assign({}, next[i], obj, { type: 'text' });
		patch({ variables: next });
	}

	return e('div', { className: 'qp-scroll', style: { boxSizing: 'border-box', height: '100%', overflow: 'auto', padding: 18 } },
		/* Detail header: title left; copy actions right (Fluent 2 variant colours
		 * per DESIGN_SYSTEM.md §6 — rendered = Primary accent, original = Outline). */
		e('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' } },
			e('div', { style: { flex: 1, fontSize: 16, fontWeight: 600, color: QP_C.text, wordBreak: 'break-word' } }, p.title),
			qpBtn('复制变量内容', function () {
				qpCopy(qpRenderTemplate(p.content, p.variables), function () { setToast('已复制变量内容'); }, function () { setToast('复制失败，请手动选择'); });
			}, { primary: true }),
			qpBtn('复制原始模板', function () {
				qpCopy(qpRenderWithDefaults(p.content, p.variables), function () { setToast('已复制原始模板'); }, function () { setToast('复制失败，请手动选择'); });
			}),
			qpIconBtn('\u270E', function () { props.onEdit(p.id); }, '编辑 Prompt'),
			qpIconBtn('\u2715', function () { props.onDelete(p.id); }, '删除 Prompt', { danger: true })
		),
		p.description ? e('div', { style: { fontSize: 12, color: QP_C.text2, lineHeight: 1.7, marginBottom: 12 } }, p.description) : null,

		qpCard([
			e('div', { key: 'h', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 } },
				e('strong', { style: { fontSize: 11, letterSpacing: .8, color: QP_C.text2 } }, '请修改变量内容'),
				qpBtn('添加变量', function () {
					patch({ variables: p.variables.concat([qpNewVariable(p.content, p.variables)]) });
				})
			),
			p.variables.length === 0 ? e('div', { key: 'none', style: { fontSize: 12, color: QP_C.text3 } }, '此 Prompt 没有变量。编辑时可在同一页开启变量设置。') : null,
			p.variables.map(function (v, i) {
				/* Same rule as PromptForm: never key a row by its editable name. */
				return e('div', { key: 'var-' + i, style: { marginBottom: 12, paddingBottom: 12, borderBottom: '0.5px solid ' + QP_C.borderL1 } },
					e('div', { style: { display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6 } },
						e('code', { style: { fontSize: 11, color: QP_C.placeholder } }, '{{' + v.name + '}}'),
						qpIconBtn('\u2398', function () {
							qpCopy('{{' + v.name + '}}', function () { setToast('已复制 {{' + v.name + '}}'); }, function () { setToast('复制失败，请手动选择'); });
						}, '复制 {{' + v.name + '}}'),
						e('span', { style: { flex: 1 } }),
						e('label', { style: { display: 'flex', gap: 4, alignItems: 'center', fontSize: 10, color: QP_C.text2 } },
							e('input', { type: 'checkbox', checked: !!v.required, onChange: function (ev) { patchVar(i, { required: ev.target.checked }); } }), '必填'),
						qpIconBtn('\u2715', function () {
							var removed = qpRemoveVariableOccurrences(p.content, v.name);
							var obj = { variables: p.variables.filter(function (_, j) { return j !== i; }) };
							if (removed.count) {
								obj.content = removed.content;
								setToast('已从模板中删除 ' + removed.count + ' 处 {{' + v.name + '}}');
							}
							patch(obj);
						}, '删除变量（同时移除模板中的引用）', { danger: true })
					),
					e('div', { style: { flex: 1, minWidth: 220 } }, qpInput(v.value, function (x) { patchVar(i, { value: x }); }, '变量值（单行）')),
				);
			}),
			missing.length ? e('div', { key: 'miss', style: { fontSize: 11, color: QP_C.warn, marginTop: 6 } }, '缺少必填值：' + missing.join('、')) : null
		], { marginBottom: 16 }),

		e('div', { style: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 } },
			e('strong', { style: { fontSize: 11, letterSpacing: .8, color: QP_C.text2 } }, '原始模板'),
			e('span', { style: { flex: 1 } }),
			qpIconBtn('\u270E', function () {
				if (editingTemplate) { patch({ content: draftContent }); setEditingTemplate(false); }
				else { setDraftContent(p.content); setEditingTemplate(true); }
			}, editingTemplate ? '保存模板' : '编辑模板')
		),
	editingTemplate
		? qpTemplateEditor(draftContent, setDraftContent, '原始模板', {
			maxRows: 12, style: { minHeight: 140 },
			variables: p.variables,
			onCreateVariable: function (name) {
				var clean = String(name == null ? '' : name).trim();
				if (!clean) return;
				var lower = clean.toLowerCase();
				if (p.variables.some(function (v) { return String(v.name).toLowerCase() === lower; })) return;
				patch({
					variables: p.variables.concat([{
						name: clean, type: 'text', value: '', defaultValue: '', required: false, description: ''
					}])
				});
				setToast('已新建变量 {{' + clean + '}}');
			}
		})
		: e('pre', { style: { whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, lineHeight: 1.8, margin: 0, padding: 12, borderRadius: 'var(--dsw-radius-sm)', background: QP_C.bg, border: '0.5px solid ' + QP_C.border, color: QP_C.text } }, qpHightlightTemplate(p.content)),
		toast ? e('div', { style: { marginTop: 10, fontSize: 11, color: QP_C.success } }, toast) : null
	);
}

/* ---------------------------------------------------------------------------
 * Prompt list + toolbar + fixed pagination footer
 * -------------------------------------------------------------------------*/
function PromptsView(props) {
	var store = props.store;
	var state = store.getState();
	var prefs = state.prefs;
	var [query, setQuery] = useState('');
	var [category, setCategory] = useState(prefs.filterCategory || 'all');
	var [fav, setFav] = useState(!!prefs.filterFavorites);
	var [pin, setPin] = useState(!!prefs.filterPinned);
	var [sort, setSort] = useState(prefs.sort || 'updated-desc');
	var [pageSize, setPageSize] = useState(prefs.pageSize || 20);
	var [page, setPage] = useState(1);
	var narrow = props.narrow;

	var cats = state.categories.filter(function (c) { return !c.deletedAt; });
	var found = qpSearchPrompts(state.prompts, {
		query: query, categoryId: category, favoritesOnly: fav, pinnedOnly: pin
	});
	var sorted = qpSortPrompts(found, sort);
	var pg = qpPaginate(sorted, page, pageSize);
	var windowPages = qpPageWindow(pg.page, pg.pageCount);

	function reset() { setPage(1); }
	function persistPrefs(patch) {
		store.update(function (draft) { Object.assign(draft.prefs, patch); });
	}
	function toggleFav() { var v = !fav; setFav(v); persistPrefs({ filterFavorites: v }); reset(); }
	function togglePin() { var v = !pin; setPin(v); persistPrefs({ filterPinned: v }); reset(); }
	function changeCategory(v) { setCategory(v); persistPrefs({ filterCategory: v }); reset(); }
	function changeSort(v) { setSort(v); persistPrefs({ sort: v }); reset(); }
	function changePageSize(v) { var n = Number(v); setPageSize(n); persistPrefs({ pageSize: n }); reset(); }

	var catName = {};
	cats.forEach(function (c) { catName[c.id] = c.name; });

	var listRows = pg.rows.map(function (p) {
		var selected = props.selectedId === p.id;
		return e('div', {
			key: p.id, className: 'qp-row', role: 'button', tabIndex: 0,
			onClick: function () { props.onSelect(p.id); },
			onKeyDown: function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); props.onSelect(p.id); } },
			style: {
				display: 'flex', alignItems: 'center', gap: 8, padding: '9px 12px',
				borderBottom: '0.5px solid ' + QP_C.borderL1,
				background: selected ? QP_C.active : 'transparent'
			}
		},
			qpIconBtn(p.favorite ? '\u2605' : '\u2606', function () {
				store.update(function (d) { d.prompts.forEach(function (x) { if (x.id === p.id) x.favorite = !x.favorite; }); });
			}, p.favorite ? '取消收藏' : '收藏'),
			qpIconBtn(qpPinIcon(p.pinned), function () {
				store.update(function (d) { d.prompts.forEach(function (x) { if (x.id === p.id) x.pinned = !x.pinned; }); });
			}, p.pinned ? '取消置顶' : '置顶'),
			e('div', { style: { flex: 1, minWidth: 0 } },
				e('div', { style: { fontSize: 12, fontWeight: 600, color: QP_C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } },
					p.title || '未命名 Prompt'),
				e('div', { style: { fontSize: 10, color: QP_C.text3, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } },
					(catName[p.categoryId] || '未分类') + ' · ' + qpFormatTime(p.updatedAt))
			),
			qpIconBtn('\u270E', function () { props.onEdit(p.id); }, '编辑'),
			qpIconBtn('\u2398', function () {
				var r = null;
				store.update(function (d) { r = qpDuplicatePrompt(d, p.id); });
				props.onToast(r && r.prompt ? '已复制为「' + r.prompt.title + '」' : (r && r.error) || '复制失败');
			}, '复制整条 Prompt（含变量）'),
			qpIconBtn('\u2715', function () { props.onDelete(p.id); }, '删除', { danger: true })
		);
	});

	var footer = e('div', {
		style: {
			flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
			padding: '9px 12px', borderTop: '0.5px solid ' + QP_C.border,
			background: QP_C.layer1, fontSize: 11, color: QP_C.text2
		}
	},
		e('span', null, pg.total === 0 ? '共 0 条' : ('第 ' + pg.from + '–' + pg.to + ' 条 · 共 ' + pg.total + ' 条')),
		e('span', { style: { flex: 1 } }),
		e('div', { style: { width: 116 } }, qpSelect(String(pageSize), changePageSize,
			QP_PAGE_SIZES.map(function (n) { return { value: String(n), label: '每页 ' + n + ' 条' }; }))),
		pg.pageCount > 1 ? e('div', { style: { display: 'flex', alignItems: 'center', gap: 3 } },
			qpIconBtn('\u2039', function () { setPage(Math.max(1, pg.page - 1)); }, '上一页'),
			windowPages.map(function (n, i) {
				var prev = i > 0 ? windowPages[i - 1] : 0;
				return e('span', { key: n, style: { display: 'inline-flex', alignItems: 'center', gap: 3 } },
					n - prev > 1 ? e('span', { style: { color: QP_C.text3 } }, '…') : null,
					qpIconBtn(String(n), function () { setPage(n); }, '第 ' + n + ' 页')
				);
			}),
			qpIconBtn('\u203A', function () { setPage(Math.min(pg.pageCount, pg.page + 1)); }, '下一页')
		) : null
	);

	var listPane = e('div', { style: { display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1, borderRight: narrow ? 'none' : '0.5px solid ' + QP_C.border } },
		e('div', { style: { padding: '10px 12px', borderBottom: '0.5px solid ' + QP_C.border, display: 'flex', gap: 8, flexWrap: 'wrap' } },
			e('div', { style: { flex: 1, minWidth: 140 } }, qpInput(query, function (v) { setQuery(v); reset(); }, '搜索标题 / 内容…')),
			e('div', { style: { width: 130 } }, qpSelect(category, changeCategory,
				[{ value: 'all', label: '全部分类' }].concat(cats.map(function (c) { return { value: c.id, label: c.name }; })))),
			e('div', { style: { width: 130 } }, qpSelect(sort, changeSort, [
				{ value: 'updated-desc', label: '最近更新' }, { value: 'created-desc', label: '最近创建' },
				{ value: 'title-asc', label: '标题 A→Z' }, { value: 'title-desc', label: '标题 Z→A' }
			]))
		),
		e('div', { style: { display: 'flex', gap: 6, padding: '8px 12px', borderBottom: '0.5px solid ' + QP_C.border, flexWrap: 'wrap' } },
			qpChip('收藏', fav, toggleFav), qpChip('置顶', pin, togglePin),
			e('span', { style: { flex: 1 } }),
			qpBtn('分类管理', props.onCategories, { quiet: true })
		),
		e('div', { className: 'qp-scroll', style: { flex: 1, overflow: 'auto', minHeight: 0 } },
			listRows.length ? listRows : qpEmpty('没有匹配的 Prompt', '调整搜索词 / 筛选条件，或新建一条 Prompt。', qpBtn('+ 新建 Prompt', props.onNew, { primary: true }))
		),
		footer
	);

	if (narrow) {
		return e('div', { style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } },
			props.selectedId && props.showDetail
				? e('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } },
					e('div', { style: { padding: '8px 12px', borderBottom: '0.5px solid ' + QP_C.border } },
						qpBtn('\u2039 返回列表', props.onBack, { quiet: true })),
					e('div', { style: { flex: 1, minHeight: 0 } },
						e(PromptDetail, { store: store, promptId: props.selectedId, onEdit: props.onEdit, onDelete: props.onDelete }))
				)
				: listPane
		);
	}
	return e('div', { style: { display: 'flex', height: '100%', minHeight: 0 } },
		listPane,
		e('div', { style: { width: '46%', minWidth: 300, maxWidth: 620, minHeight: 0 } },
			e(PromptDetail, { store: store, promptId: props.selectedId, onEdit: props.onEdit, onDelete: props.onDelete })
		)
	);
}
/* ============================================================================
 * QuickPrompt · Tasks / Categories / Backup / Command palette / Main panel
 * Depends on declarations in core.js and ui-widgets.js (concatenated order).
 * ==========================================================================*/

function useStore(store) {
	var [, force] = useState(0);
	useEffect(function () {
		return store.subscribe(function () { force(function (n) { return n + 1; }); });
	}, [store]);
	return store;
}

/* ---------------------------------------------------------------------------
 * Task form: recurrence editor + occurrence preview
 * -------------------------------------------------------------------------*/
function TaskForm(props) {
	var store = props.store;
	var state = store.getState();
	var editing = props.taskId ? state.tasks.filter(function (t) { return t.id === props.taskId && !t.deletedAt; })[0] : null;
	var [title, setTitle] = useState(editing ? editing.title : '');
	var [color, setColor] = useState(editing ? editing.color : 'brand');
	var [dueTime, setDueTime] = useState(editing ? editing.dueTime : '09:00');
	var [rule, setRule] = useState(editing ? qpClone(editing.rule) : {
		kind: 'none', interval: 1, weekdays: [1], monthDay: 1, lastDay: false,
		monthEndPolicy: 'lastDay', startDate: props.startDate || qpYmd(new Date()), endDate: null
	});
	var [error, setError] = useState('');
	var weekNames = ['一', '二', '三', '四', '五', '六', '日'];

	function patch(p) { setRule(Object.assign({}, rule, p)); }
	function toggleWeekday(w) {
		var has = rule.weekdays.indexOf(w) >= 0;
		var next = has ? rule.weekdays.filter(function (x) { return x !== w; }) : rule.weekdays.concat([w]).sort();
		patch({ weekdays: next });
	}
	function submit() {
		if (!title.trim()) { setError('待办名称不能为空'); return; }
		if (!qpParseYmd(rule.startDate)) { setError('开始日期无效'); return; }
		if (rule.kind === 'weekly' && !rule.weekdays.length) { setError('请至少选择一个星期'); return; }
		var id = editing ? editing.id : qpUid('task');
		var rec = {
			id: id, title: title.trim(), color: color, dueTime: dueTime,
			rule: Object.assign({}, rule, { interval: Math.max(1, Number(rule.interval) || 1) }),
			exceptions: editing ? editing.exceptions : [],
			completions: editing ? editing.completions : [],
			createdAt: editing ? editing.createdAt : qpNow(), deletedAt: null
		};
		store.update(function (draft) {
			if (editing) {
				for (var i = 0; i < draft.tasks.length; i++) if (draft.tasks[i].id === id) { draft.tasks[i] = rec; break; }
			} else draft.tasks.unshift(rec);
		});
		props.onDone();
	}

	var previewSeries = { id: 'preview', title: title, color: color, dueTime: dueTime, rule: rule, exceptions: [], completions: [] };
	var preview = qpExpandOccurrences(previewSeries, qpYmd(new Date()), qpAddDays(qpYmd(new Date()), 400)).slice(0, 5);

	return e('div', { className: 'qp-scroll', style: { boxSizing: 'border-box', height: '100%', overflow: 'auto', padding: '22px 26px 90px' } },
		e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text, marginBottom: 18 } }, editing ? '编辑待办' : '新建待办'),
		e('div', { style: { maxWidth: 720 } },
			e('div', { style: { marginBottom: 16 } }, qpLabel('待办名称'), qpInput(title, function (v) { setTitle(v); setError(''); }, '要做什么？')),
			e('div', { style: { display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' } },
				e('div', { style: { flex: 1, minWidth: 150 } }, qpLabel('提醒日期'), qpInput(rule.startDate, function (v) { patch({ startDate: v || qpYmd(new Date()) }); }, '', { type: 'date' })),
				e('div', { style: { width: 110 } }, qpLabel('提醒时间'), qpInput(dueTime, setDueTime, '', { type: 'time' })),
				e('div', { style: { minWidth: 190 } },
					qpLabel('颜色'),
					e('div', { style: { display: 'flex', gap: 6 } }, QP_TASK_COLOR_KEYS.map(function (k) {
						return e('button', {
							key: k, type: 'button', title: k,
							onClick: function () { setColor(k); },
							style: {
								width: 22, height: 22, borderRadius: '50%', cursor: 'pointer',
								background: QP_ALIAS[k], border: color === k ? '2px solid ' + QP_C.text : '0.5px solid ' + QP_C.border
							}
						});
					}))
				)
			),
			e('div', { style: { marginBottom: 16 } },
				qpLabel('循环规则'),
				e('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 } },
					[['none', '不循环'], ['daily', '每天'], ['weekly', '每周'], ['monthly', '每月']].map(function (kv) {
						return qpChip(kv[1], rule.kind === kv[0], function () { patch({ kind: kv[0] }); });
					})
				),
				rule.kind !== 'none' ? qpCard([
					e('div', { key: 'iv', style: { display: 'flex', gap: 12, alignItems: 'center', marginBottom: 12, flexWrap: 'wrap' } },
						e('span', { style: { fontSize: 11, color: QP_C.text2 } }, '间隔'),
						e('div', { style: { width: 80 } }, qpInput(String(rule.interval), function (v) { patch({ interval: Math.max(1, Number(v) || 1) }); }, '1')),
						e('span', { style: { fontSize: 11, color: QP_C.text3 } },
							rule.kind === 'daily' ? '天' : rule.kind === 'weekly' ? '周' : '个月'),
						e('span', { style: { flex: 1 } }),
						e('span', { style: { fontSize: 11, color: QP_C.text3 } }, '结束日期（可选）'),
						e('div', { style: { width: 150 } }, qpInput(rule.endDate || '', function (v) { patch({ endDate: v || null }); }, '', { type: 'date' }))
					),
					rule.kind === 'weekly' ? e('div', { key: 'wk', style: { marginBottom: 10 } },
						e('div', { style: { fontSize: 11, color: QP_C.text2, marginBottom: 6 } }, '星期（可多选，多选项 = 每周多次发生）'),
						e('div', { style: { display: 'flex', gap: 5, flexWrap: 'wrap' } }, weekNames.map(function (n, i) {
							return qpChip('周' + n, rule.weekdays.indexOf(i + 1) >= 0, function () { toggleWeekday(i + 1); });
						}))
					) : null,
					rule.kind === 'monthly' ? e('div', { key: 'mo', style: { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' } },
						e('label', { style: { display: 'flex', gap: 5, alignItems: 'center', fontSize: 11, color: QP_C.text2 } },
							e('input', { type: 'checkbox', checked: !!rule.lastDay, onChange: function (ev) { patch({ lastDay: ev.target.checked }); } }), '月末'),
						!rule.lastDay ? e('div', { style: { width: 90 } },
							qpInput(String(rule.monthDay), function (v) { patch({ monthDay: Math.max(1, Math.min(31, Number(v) || 1)) }); }, '1–31')) : null,
						e('div', { style: { width: 170 } }, qpSelect(rule.monthEndPolicy, function (v) { patch({ monthEndPolicy: v }); }, [
							{ value: 'lastDay', label: '小月取当月最后一天' }, { value: 'skip', label: '小月跳过该月' }
						]))
					) : null
				]) : null
			),
			e('div', { style: { marginBottom: 16 } },
				qpLabel('接下来 5 次发生 · ' + qpRuleSummary(rule)),
				preview.length
					? e('div', { style: { fontSize: 12, color: QP_C.text2, lineHeight: 1.9 } },
						preview.map(function (o) { return e('div', { key: o.key }, o.date + '  ' + (o.dueTime || '—') + '  ' + o.title); }))
					: e('div', { style: { fontSize: 12, color: QP_C.text3 } }, '当前规则在此窗口内没有发生。')
			),
			error ? e('div', { style: { fontSize: 12, color: QP_C.danger, marginBottom: 12 } }, error) : null,
			e('div', { style: { display: 'flex', gap: 8, paddingTop: 8, borderTop: '0.5px solid ' + QP_C.border } },
				qpBtn(editing ? '保存修改' : '创建任务', submit, { primary: true, disabled: !title.trim() }),
				qpBtn('取消', props.onCancel, { quiet: true })
			)
		)
	);
}

/* ---------------------------------------------------------------------------
 * Tasks view: Today (expanded occurrences) / All (series) / Completed (history)
 * -------------------------------------------------------------------------*/
function TasksView(props) {
	var store = props.store;
	var state = store.getState();
	var today = qpYmd(new Date());
	var narrow = !!props.narrow;
	/* 今天 was merged into 日历 (left grid + right day list); a persisted
	 * 'today' from an older build must land on 日历, not a dead tab. */
	var [view, setView] = useState((function () {
		var v = state.prefs.taskView;
		return (!v || v === 'today') ? 'calendar' : v;
	})());
	var [repeatOnly, setRepeatOnly] = useState(false);
	var [checked, setChecked] = useState([]);
	var [undo, setUndo] = useState(null);
	/* Calendar state is kept as plain 'YYYY-MM-DD' strings so the grid is a pure
	 * derivation of render input (no Date objects in state, no drift). */
	var [calMonth, setCalMonth] = useState(today.slice(0, 8) + '01');
	var [calDay, setCalDay] = useState(today);

	function changeView(v) {
		setView(v); setChecked([]);
		store.update(function (d) { d.prefs.taskView = v; });
	}
	var live = state.tasks.filter(function (t) { return !t.deletedAt; });

	var taskById = {};
	live.forEach(function (t) { taskById[t.id] = t; });

	var allRows = live.filter(function (t) { return !repeatOnly || t.rule.kind !== 'none'; });

	var completedRows = [];
	live.forEach(function (t) {
		(t.completions || []).forEach(function (c) {
			completedRows.push({
				key: t.id + '@' + c.occurrenceDate, seriesId: t.id, date: c.occurrenceDate,
				title: t.title, color: t.color, completedAt: c.completedAt
			});
		});
	});
	completedRows.sort(function (a, b) { return b.completedAt - a.completedAt; });

	function complete(occ) {
		store.update(function (d) {
			var t = d.tasks.filter(function (x) { return x.id === occ.seriesId; })[0];
			if (t) qpCompleteOccurrence(t, occ.date, qpNow());
		});
	}
	function reopen(occ) {
		store.update(function (d) {
			var t = d.tasks.filter(function (x) { return x.id === occ.seriesId; })[0];
			if (t) qpReopenOccurrence(t, occ.date);
		});
	}
	function bulkDelete() {
		if (!checked.length) return;
		var removed = null;
		store.update(function (d) { removed = qpBulkDeleteCompletions(d, checked); });
		setUndo(removed);
		setChecked([]);
		props.onToast('已清除 ' + (removed ? removed.length : 0) + ' 条完成记录（循环规则继续生效）');
	}
	function doUndo() {
		if (!undo || !undo.length) return;
		var rows = undo;
		store.update(function (d) { qpRestoreCompletions(d, rows); });
		setUndo(null); props.onToast('已撤销');
	}

	/* Row renderer shared by 今天 and 日历 so both stay visually identical. */
	function occurrenceRow(o, opts) {
		var o2 = opts || {};
		var series = taskById[o.seriesId];
		return e('div', { key: o.key, className: 'qp-row', style: { display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderBottom: '0.5px solid ' + QP_C.borderL1 } },
			e('input', {
				type: 'checkbox', checked: !!o.completed,
				onChange: function () { o.completed ? reopen(o) : complete(o); }
			}),
			e('span', { style: { width: 9, height: 9, borderRadius: '50%', background: QP_ALIAS[o.color] || QP_ALIAS.brand, flexShrink: 0 } }),
			e('span', { style: { flex: 1, minWidth: 0, fontSize: 12, color: o.completed ? QP_C.text3 : QP_C.text, textDecoration: o.completed ? 'line-through' : 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, o.title),
			e('span', { style: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 } },
				o2.overdue ? e('span', {
					style: {
						fontSize: 10, color: QP_C.danger, border: '0.5px solid ' + QP_C.border,
						borderRadius: 'var(--dsw-radius-xs)', padding: '1px 6px', whiteSpace: 'nowrap'
					}
				}, '逾期') : null,
				o.repeating && series ? e('span', {
					style: {
						fontSize: 10, color: QP_C.brand, border: '0.5px solid ' + QP_C.border,
						borderRadius: 'var(--dsw-radius-xs)', padding: '1px 6px', whiteSpace: 'nowrap'
					}
				}, qpRuleSummary(series.rule)) : null,
				e('span', {
					style: {
						fontSize: 11, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
						color: o2.overdue ? QP_C.danger : QP_C.text2
					}
				}, (o2.showDate ? o.date.slice(5) + ' ' : '') + (o.dueTime || '—')),
			qpIconBtn('\u270E', function () { props.onEdit(o.seriesId); }, '编辑待办'),
			qpIconBtn('\u2715', function () { props.onDelete(o.seriesId, o.date, o.title); }, '删除待办', { danger: true })
			)
		);
	}

	/* Calendar = left month grid + right day list (the old 今天 tab is merged
	 * in here). Grid and per-day bucketing come from core so the month is a pure
	 * derivation; the whole pane is built lazily, i.e. only on the 日历 tab. */
	function calendarPane() {
		var calBase = qpParseYmd(calMonth) || qpParseYmd(today);
		var calYear = calBase.getFullYear();
		var calMonIdx = calBase.getMonth();
		var calCells = qpCalendarCells(qpYmd(calBase));
		if (!calCells.length) calCells = [today];
		var calByDay = qpOccurrencesByDay(live, calCells[0], calCells[calCells.length - 1]);
		var monKey = calMonth.slice(0, 7);
		var calMonthCount = Object.keys(calByDay).reduce(function (n, k) {
			return k.slice(0, 7) === monKey ? n + calByDay[k].length : n;
		}, 0);
		var calRows = calByDay[calDay] || [];
		var dayDate = qpParseYmd(calDay) || new Date();
		var dayLabel = (dayDate.getMonth() + 1) + ' 月 ' + dayDate.getDate() + ' 日 · ' +
			qpWeekdayLabel(calDay);

		function calGo(delta) { setCalMonth(qpYmd(new Date(calYear, calMonIdx + delta, 1))); }
		function calGoToday() { setCalMonth(today.slice(0, 8) + '01'); setCalDay(today); }

		/* Day number sits in a fixed 26x26 circle centred in the cell, so it lines
		 * up with the centred weekday header above; today gets the accent outline,
		 * the selected day fills the whole cell (Fluent MonthPicker). */
		function calCell(ymd) {
			var d = qpParseYmd(ymd);
			var inMonth = ymd.slice(0, 7) === monKey;
			var isToday = ymd === today;
			var isSel = ymd === calDay;
			var rows = calByDay[ymd] || [];
			var rest = rows.length - 3;
			return e('button', {
				key: ymd, type: 'button',
				className: 'qp-cal-cell' + (isSel ? ' qp-cal-sel' : ''),
				/* Clicking a leading/trailing day follows Fluent: the month moves to
				 * that day's month instead of leaving the selection in a dimmed cell. */
				onClick: function () {
					if (!inMonth) setCalMonth(ymd.slice(0, 7) + '-01');
					setCalDay(ymd);
				},
				title: ymd + (rows.length ? ' · ' + rows.length + ' 项待办' : ' · 无待办'),
				'aria-label': ymd + (rows.length ? '，' + rows.length + ' 项待办' : '，无待办'),
				'aria-pressed': isSel ? 'true' : 'false',
				style: {
					display: 'flex', flexDirection: 'column', alignItems: 'center',
					justifyContent: 'center', gap: 2,
					minHeight: 46, padding: '3px 2px',
					border: '1px solid transparent',
					borderRadius: 'var(--dsw-radius-sm)',
					background: isSel ? QP_C.active : 'transparent',
					color: inMonth ? QP_C.text : QP_C.text3,
					opacity: inMonth ? 1 : .5
				}
			},
				e('span', {
					style: {
						display: 'flex', alignItems: 'center', justifyContent: 'center',
						width: 26, height: 26, borderRadius: '50%',
						fontSize: 13, lineHeight: 1, fontVariantNumeric: 'tabular-nums',
						fontWeight: isToday || isSel ? 700 : 500,
						border: '1px solid ' + (isToday ? QP_C.brand : 'transparent')
					}
				}, String(d.getDate())),
				e('span', {
					style: {
						display: 'flex', alignItems: 'center', justifyContent: 'center',
						gap: 2, height: 6, width: '100%'
					}
				},
					rows.slice(0, 3).map(function (o, i) {
						return e('span', {
							key: 'dot' + i,
							style: {
								width: 5, height: 5, borderRadius: '50%',
								background: o.completed ? QP_C.text3 : (QP_ALIAS[o.color] || QP_ALIAS.brand),
								opacity: o.completed ? .5 : 1
							}
						});
					}),
					rest > 0 ? e('span', { style: { fontSize: 9, lineHeight: 1, opacity: .85 } }, '+' + rest) : null
				)
			);
		}

		var monthHeader = e('div', {
			style: {
				display: 'flex', alignItems: 'center', gap: 4,
				padding: '10px 10px 2px', flexWrap: 'wrap'
			}
		},
			qpIconBtn('\u2039', function () { calGo(-1); }, '上个月'),
			e('span', {
				style: {
					fontSize: 13, fontWeight: 600, color: QP_C.text, minWidth: 96,
					textAlign: 'center', fontVariantNumeric: 'tabular-nums'
				}
			}, calYear + ' 年 ' + (calMonIdx + 1) + ' 月'),
			qpIconBtn('\u203A', function () { calGo(1); }, '下个月'),
			e('span', { style: { flex: 1 } }),
			e('span', { style: { fontSize: 11, color: QP_C.text3, whiteSpace: 'nowrap' } },
				calMonthCount ? '本月 ' + calMonthCount + ' 项' : '本月无待办'),
			qpBtn('今天', calGoToday, { quiet: true })
		);

		var gridPane = e('div', {
			style: {
				display: 'flex', flexDirection: 'column', minWidth: 0,
				flex: narrow ? '0 0 auto' : '1 1 56%',
				borderRight: narrow ? 'none' : '0.5px solid ' + QP_C.border
			}
		},
			monthHeader,
			e('div', { style: { padding: '2px 10px 10px' } },
				e('div', {
					style: {
						display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))',
						gap: 2, alignItems: 'end'
					}
				},
					['一', '二', '三', '四', '五', '六', '日'].map(function (w, wi) {
						return e('span', {
							key: w,
							style: {
								textAlign: 'center', fontSize: 11, fontWeight: 600,
								letterSpacing: .5, padding: '2px 0 4px',
								color: wi >= 5 ? QP_C.text3 : QP_C.text2
							}
						}, w);
					})
				),
				e('div', {
					style: {
						display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))',
						gap: 2
					}
				}, calCells.map(function (ymd) { return calCell(ymd); }))
			)
		);

		var dayPane = e('div', {
			style: {
				display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0,
				flex: narrow ? '1 1 auto' : '1 1 44%',
				borderTop: narrow ? '0.5px solid ' + QP_C.border : 'none'
			}
		},
			e('div', {
				style: {
					display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap',
					padding: '10px 12px', borderBottom: '0.5px solid ' + QP_C.border,
					background: QP_C.layer1
				}
			},
				e('span', {
					style: {
						fontSize: 12, fontWeight: 600, color: QP_C.text,
						fontVariantNumeric: 'tabular-nums'
					}
				}, dayLabel),
				calDay === today ? e('span', {
					style: {
						fontSize: 10, color: QP_C.brand, border: '0.5px solid ' + QP_C.border,
						borderRadius: 'var(--dsw-radius-xs)', padding: '1px 6px'
					}
				}, '今天') : null,
				e('span', { style: { fontSize: 11, color: QP_C.text3 } },
					calRows.length ? calRows.length + ' 项' : '无待办'),
				e('span', { style: { flex: 1 } }),
				qpBtn('+ 新建', function () { props.onNew(calDay); }, { quiet: true })
			),
			e('div', { className: 'qp-scroll', style: { flex: 1, overflow: 'auto', minHeight: 0 } },
				calRows.length
					? calRows.map(function (o) { return occurrenceRow(o); })
					: qpEmpty('这一天没有待办', '点击其他日期查看，或用上方「+ 新建」添加。')
			)
		);

		return e('div', {
			style: {
				display: 'flex', flexDirection: narrow ? 'column' : 'row',
				height: '100%', minHeight: 0
			}
		}, gridPane, dayPane);
	}

	/* 未完成 pane is lazy for the same reason as the calendar: it expands up to
	 * 427 days per series (60 back for overdue + 366 forward). */
	function pendingPane() {
		var rows = qpPendingOccurrences(live, today);
		if (!rows.length) return qpEmpty('没有未完成的待办', '新建待办，或在「已完成」里把某条重开。');
		return [
			e('div', {
				key: 'pending-hint',
				style: { padding: '8px 14px 4px', fontSize: 10, color: QP_C.text3, lineHeight: 1.6 }
			}, '按提醒日期排序 · 每个待办只列出最早一条未完成 · 逾期标红'),
			e('div', { key: 'pending-list' }, rows.map(function (o) {
				return occurrenceRow(o, { showDate: true, overdue: o.date < today });
			}))
		];
	}

	return e('div', { style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } },
		e('div', { style: { padding: '10px 14px', borderBottom: '0.5px solid ' + QP_C.border, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
			[['calendar', '日历'], ['pending', '未完成'], ['all', '全部'], ['completed', '已完成']].map(function (kv) {
				return qpChip(kv[1], view === kv[0], function () { changeView(kv[0]); });
			}),
			view === 'all' ? qpChip('仅循环', repeatOnly, function () { setRepeatOnly(!repeatOnly); }) : null,
			e('span', { style: { flex: 1 } }),
			view === 'completed' && undo && undo.length ? qpBtn('撤销上次删除', doUndo) : null,
			view === 'completed' ? qpBtn('批量删除已完成', bulkDelete, { danger: true, disabled: !checked.length }) : null
		),
		e('div', {
			className: 'qp-scroll',
			style: {
				flex: 1, minHeight: 0,
				overflow: view === 'calendar' ? 'hidden' : 'auto',
				padding: view === 'calendar' ? 0 : '6px 0'
			}
		},
			view === 'calendar' ? calendarPane() : view === 'pending' ? pendingPane() : view === 'all' ? (
				allRows.length ? allRows.map(function (t) {
					return e('div', { key: t.id, className: 'qp-row', style: { display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderBottom: '0.5px solid ' + QP_C.borderL1 } },
						e('span', { style: { width: 9, height: 9, borderRadius: '50%', background: QP_ALIAS[t.color] || QP_ALIAS.brand, flexShrink: 0 } }),
						e('div', { style: { flex: 1, minWidth: 0 } },
							e('div', { style: { fontSize: 12, fontWeight: 600, color: QP_C.text } }, t.title),
							e('div', { style: { fontSize: 10, color: QP_C.text3, marginTop: 3 } },
								t.rule.kind === 'none'
								? '提醒 ' + t.rule.startDate + ' ' + qpWeekdayLabel(t.rule.startDate)
								: '起始 ' + t.rule.startDate + ' · 下次 ' + (qpNextOccurrence(t, today) || '—'))
						),
						e('span', { style: { display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 } },
							e('span', {
								style: {
									fontSize: 10, color: QP_C.brand, border: '0.5px solid ' + QP_C.border,
									borderRadius: 'var(--dsw-radius-xs)', padding: '1px 6px', whiteSpace: 'nowrap'
								}
							}, qpRuleSummary(t.rule)),
							e('span', { style: { fontSize: 11, color: QP_C.text2, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } }, t.dueTime || '—'),
							qpIconBtn('\u270E', function () { props.onEdit(t.id); }, '编辑待办'),
							qpIconBtn('\u2715', function () { props.onDelete(t.id); }, '删除待办（含完成历史）', { danger: true })
						)
					);
				}) : qpEmpty('没有任务', repeatOnly ? '没有循环任务，关闭「仅循环」过滤看看。' : '新建一条待办开始使用。', qpBtn('+ 新建待办', props.onNew, { primary: true }))
			) : (
				completedRows.length ? completedRows.map(function (r) {
					return e('div', { key: r.key, className: 'qp-row', style: { display: 'flex', alignItems: 'center', gap: 10, padding: '9px 14px', borderBottom: '0.5px solid ' + QP_C.borderL1 } },
						e('input', {
							type: 'checkbox', checked: checked.indexOf(r.key) >= 0,
							onChange: function (ev) {
								setChecked(ev.target.checked ? checked.concat([r.key]) : checked.filter(function (k) { return k !== r.key; }));
							}
						}),
						e('span', { style: { width: 9, height: 9, borderRadius: '50%', background: QP_ALIAS[r.color] || QP_ALIAS.brand } }),
						e('div', { style: { flex: 1 } },
							e('div', { style: { fontSize: 12, color: QP_C.text } }, r.title),
							e('div', { style: { fontSize: 10, color: QP_C.text3, marginTop: 3 } }, '提醒 ' + r.date + ' ' + qpWeekdayLabel(r.date) + ' · 完成于 ' + qpFormatTime(r.completedAt))
						),
						qpIconBtn('\u21BA', function () { reopen({ seriesId: r.seriesId, date: r.date }); }, '重开本次发生')
					);
				}) : qpEmpty('没有完成记录', '在「日历」里勾选任务后，完成历史会出现在这里。')
			)
		),
		e('div', { style: { flexShrink: 0, padding: '8px 14px', borderTop: '0.5px solid ' + QP_C.border, fontSize: 10, color: QP_C.text3, lineHeight: 1.7 } },
			'勾选完成的是「本次发生」；循环规则保持生效，下次到点会自动排入。批量删除只清完成记录，停循环请删除整个系列。日历左侧看整月密度，右侧看选中当天的明细。无优先级 / 提醒。'
		)
	);
}

/* ---------------------------------------------------------------------------
 * Category management
 * -------------------------------------------------------------------------*/
/* ---------------------------------------------------------------------------
 * Category batch form — one name per line; each non-blank line becomes a
 * category. Duplicates are skipped with a summary instead of failing all.
 * -------------------------------------------------------------------------*/
function CategoryForm(props) {
	var store = props.store;
	var state = store.getState();
	var [text, setText] = useState('');
	var [error, setError] = useState('');
	var [notice, setNotice] = useState('');

	var lines = String(text || '').split(/\r?\n/).filter(function (x) { return x.trim() !== ''; });

	function submit() {
		if (!lines.length) { setError('请至少输入一个分类名称'); return; }
		var created = 0, skipped = [];
		store.update(function (d) {
			var r = qpCreateCategories(d, text);
			created = r.created.length;
			skipped = r.skipped;
		});
		if (!created) {
			setError('没有创建任何分类' + (skipped.length ? '：' + skipped.map(function (s) { return '「' + s.name + '」' + s.reason; }).join('；') : ''));
			setNotice('');
			return;
		}
		setError('');
		setNotice('已创建 ' + created + ' 个分类' + (skipped.length ? '；跳过 ' + skipped.length + ' 个（' + skipped.map(function (s) { return '「' + s.name + '」' + s.reason; }).join('；') + '）' : ''));
		setText('');
	}

	return e('div', { className: 'qp-scroll', style: { boxSizing: 'border-box', height: '100%', overflow: 'auto', padding: '22px 26px 90px' } },
		e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text, marginBottom: 6 } }, '新建分类'),
		e('div', { style: { fontSize: 11, color: QP_C.text3, lineHeight: 1.8, marginBottom: 16 } },
			'每行一个分类名称；输入多行即批量创建多个分类。空白行忽略，重名会跳过并提示。'),
		e('div', { style: { maxWidth: 560 } },
			qpLabel('分类名称（每行一个）'),
			qpTextarea(text, function (v) { setText(v); setError(''); setNotice(''); }, '例如：\n产品\n营销\n研发', { maxRows: 12, style: { minHeight: 140 } }),
			e('div', { style: { marginTop: 8, fontSize: 11, color: QP_C.text3 } },
				'将创建 ' + lines.length + ' 个分类'),
			error ? e('div', { style: { marginTop: 10, fontSize: 12, color: QP_C.danger } }, error) : null,
			notice ? e('div', { style: { marginTop: 10, fontSize: 12, color: QP_C.success } }, notice) : null,
			e('div', { style: { display: 'flex', gap: 8, marginTop: 18, paddingTop: 12, borderTop: '0.5px solid ' + QP_C.border } },
				qpBtn('创建', submit, { primary: true, disabled: !lines.length }),
				qpBtn('返回', props.onCancel, { quiet: true })
			)
		)
	);
}

function CategoriesView(props) {
	var store = props.store;
	var state = store.getState();
	var [error, setError] = useState('');
	var [editingId, setEditingId] = useState(null);
	var [editingName, setEditingName] = useState('');
	var cats = state.categories.filter(function (c) { return !c.deletedAt; });

	function saveRename(id) {
		var err = qpCategoryNameError(state.categories, editingName, id);
		if (err) { setError(err); return; }
		store.update(function (d) { qpRenameCategory(d, id, editingName); });
		setEditingId(null); setEditingName(''); setError('');
	}

	return e('div', { className: 'qp-scroll', style: { boxSizing: 'border-box', height: '100%', overflow: 'auto', padding: '20px 24px 60px' } },
		e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text, marginBottom: 6 } }, '分类管理'),
		e('div', { style: { fontSize: 11, color: QP_C.text3, lineHeight: 1.8, marginBottom: 18 } },
			'分类是 Prompt 的主组织维度。默认「未分类」由系统创建，不可改名或删除；删除分类时其下 Prompt 自动归入「未分类」，不会丢失记录。点击右上角「+ 新建分类」可批量创建（每行一个名称）。'),
		error ? e('div', { style: { fontSize: 12, color: QP_C.danger, marginBottom: 12 } }, error) : null,
		e('div', { style: { maxWidth: 720, border: '1px solid ' + QP_C.border, borderRadius: 'var(--dsw-radius-sm)', overflow: 'hidden' } },
			cats.map(function (c, i) {
				var count = qpCategoryUsage(state.prompts, c.id);
				return e('div', {
					key: c.id, style: {
						display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
						borderBottom: i < cats.length - 1 ? '0.5px solid ' + QP_C.borderL1 : 'none',
						background: i % 2 ? QP_C.layer1 : 'transparent'
					}
				},
					e('span', { style: { width: 8, height: 8, borderRadius: '50%', background: c.system ? QP_C.text3 : QP_C.brand } }),
					editingId === c.id
						? e('div', { style: { flex: 1, display: 'flex', gap: 8 } },
							qpInput(editingName, setEditingName, '新名称'),
							qpBtn('保存', function () { saveRename(c.id); }, { primary: true }),
							qpBtn('取消', function () { setEditingId(null); setError(''); }, { quiet: true }))
						: e('div', { style: { flex: 1, fontSize: 12, color: QP_C.text } },
							c.name + (c.system ? '  ·  系统默认' : '')),
					e('span', { style: { fontSize: 11, color: QP_C.text3 } }, count + ' 条'),
					c.system ? e('span', { style: { fontSize: 10, color: QP_C.text3, width: 96, textAlign: 'center' } }, '不可编辑') : e('div', { style: { display: 'flex', gap: 2 } },
						qpIconBtn('\u2191', function () { store.update(function (d) { qpMoveCategory(d, c.id, -1); }); }, '上移'),
						qpIconBtn('\u2193', function () { store.update(function (d) { qpMoveCategory(d, c.id, 1); }); }, '下移'),
						qpIconBtn('\u270E', function () { setEditingId(c.id); setEditingName(c.name); setError(''); }, '重命名'),
						qpIconBtn('\u2715', function () {
							props.onConfirm({
								title: '删除分类「' + c.name + '」',
								message: '该分类下的 ' + count + ' 条 Prompt 将归入「未分类」，不会删除任何 Prompt。此操作不可撤销。',
								confirmText: '删除分类', danger: true,
								onConfirm: function () { store.update(function (d) { qpDeleteCategory(d, c.id); }); }
							});
						}, '删除分类', { danger: true })
					)
				);
			})
		)
	);
}

/* ---------------------------------------------------------------------------
 * Backup view: exact Fetch route for export, Host-side validated import.
 * -------------------------------------------------------------------------*/
function BackupView(props) {
	var store = props.store;
	var [text, setText] = useState('');
	var [parsed, setParsed] = useState(null);
	var [error, setError] = useState('');
	var [message, setMessage] = useState('');
	var [mode, setMode] = useState('merge');
	var status = store.getStatus();

	function download(payload) {
		try {
			var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
			var url = URL.createObjectURL(blob);
			var a = document.createElement('a');
			a.href = url; a.download = 'quickprompt-backup-' + qpYmd(new Date()) + '.json';
			document.body.appendChild(a); a.click(); document.body.removeChild(a);
			setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
			setMessage('已导出 JSON 备份文件');
		} catch (err) { setError('导出失败：' + String(err && err.message ? err.message : err)); }
	}
	function doExport() {
		fetch('/_dsh/quickprompt/export').then(function (r) {
			if (!r.ok) throw new Error('HTTP ' + r.status);
			return r.json();
		}).then(download).catch(function (err) { setError('导出失败：' + String(err && err.message ? err.message : err)); });
	}
	function parse(textValue) {
		var r = qpParseBackup(textValue);
		if (!r.ok) { setParsed(null); setError(r.error); return; }
		setParsed(r.payload); setError('');
	}
	function doImport() {
		if (!parsed) return;
		var payload = qpExportPayload(parsed);
		fetch('/_dsh/quickprompt/import', {
			method: 'POST', headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ mode: mode, payload: payload })
		}).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, json: j }; }); })
			.then(function (res) {
				if (!res.ok || !res.json.ok) throw new Error((res.json.error && res.json.error.message) || '导入被拒绝');
				return store.reload().then(function () {
					setMessage('导入完成（' + (mode === 'overwrite' ? '覆盖' : '合并') + '）'); setParsed(null); setText('');
				});
			}).catch(function (err) { setError('导入失败：' + String(err && err.message ? err.message : err)); });
	}
	function onFile(ev) {
		var f = ev.target.files && ev.target.files[0];
		if (!f) return;
		var reader = new FileReader();
		reader.onload = function () { var v = String(reader.result || ''); setText(v); parse(v); };
		reader.onerror = function () { setError('文件读取失败'); };
		reader.readAsText(f, 'utf8');
	}

	return e('div', { className: 'qp-scroll', style: { boxSizing: 'border-box', height: '100%', overflow: 'auto', padding: '20px 24px 60px' } },
		e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text, marginBottom: 16 } }, '备份与恢复'),
		e('div', { style: { maxWidth: 760, display: 'flex', flexDirection: 'column', gap: 16 } },
			qpCard([
				e('div', { key: 'h', style: { fontSize: 13, fontWeight: 600, color: QP_C.text, marginBottom: 6 } }, '存储状态'),
				e('div', { key: 'b', style: { fontSize: 11, color: QP_C.text2, lineHeight: 1.9 } },
					'权威数据：DSH Host 侧 ~/.dsh/storages/quickprompt.json（Host 唯一持有，浏览器不存第二份）',
					e('br'),
					'连接：' + (status.readOnly ? '只读（' + (status.error || 'Host 不可达') + '）' : status.saving ? '保存中…' : '已连接') +
					' · 数据版本 ' + QP_SCHEMA_VERSION +
					' · 上次保存 ' + (status.lastSavedAt ? qpFormatTime(status.lastSavedAt) : '—'),
					e('br'),
					'每次写入前自动生成 .bak 上一版本；写入用临时文件 + 原子替换。',
					e('br'),
					'注意：加载失败时插件进入只读模式，绝不把空数据写回覆盖既有记录。'
				)
			]),
			qpCard([
				e('div', { key: 'h', style: { fontSize: 13, fontWeight: 600, color: QP_C.text, marginBottom: 8 } }, '导出 JSON'),
				e('div', { key: 'd', style: { fontSize: 11, color: QP_C.text2, lineHeight: 1.8, marginBottom: 12 } },
					'通过插件自有的下载接口从 Host 取出全量快照，包含分类、Prompt（含变量与换行）、待办（含循环规则与完成历史）与视图偏好。'),
				e('div', { key: 'a', style: { display: 'flex', gap: 8 } },
					qpBtn('下载 JSON 备份', doExport, { primary: true }),
					qpBtn('复制 JSON', function () {
						fetch('/_dsh/quickprompt/export').then(function (r) { return r.json(); }).then(function (j) {
							qpCopy(JSON.stringify(j, null, 2), function () { setMessage('已复制 JSON'); }, function () { setError('复制失败'); });
						});
					})
				)
			]),
			qpCard([
				e('div', { key: 'h', style: { fontSize: 13, fontWeight: 600, color: QP_C.text, marginBottom: 8 } }, '导入 JSON'),
				e('div', { key: 'd', style: { fontSize: 11, color: QP_C.text2, lineHeight: 1.8, marginBottom: 10 } },
					'选择文件或粘贴备份内容 → 预览 → 选择合并方式 → 提交。Host 侧独立校验完整 schema 后才落盘；合并模式默认保留现有记录（同 id 不覆盖）。'),
				e('input', { key: 'f', type: 'file', accept: '.json,application/json', onChange: onFile,
					style: { fontSize: 11, color: QP_C.text2, marginBottom: 10, display: 'block' } }),
				qpTextarea(text, function (v) { setText(v); if (v) parse(v); else { setParsed(null); setError(''); } }, '或直接粘贴备份 JSON…', { maxRows: 8, style: { minHeight: 100 } }),
				parsed ? e('div', { key: 'p', style: { marginTop: 12, padding: 12, borderRadius: 'var(--dsw-radius-sm)', background: QP_C.layer2, fontSize: 11, color: QP_C.text2, lineHeight: 1.9 } },
					e('div', { style: { fontWeight: 600, color: QP_C.text, marginBottom: 4 } }, '导入预览'),
					'Prompt ' + parsed.prompts.length + ' 条 · 分类 ' + parsed.categories.length + ' 个 · 待办 ' + parsed.tasks.length + ' 条',
					e('div', { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 } },
						e('div', { style: { width: 190 } }, qpSelect(mode, setMode, [
							{ value: 'merge', label: '合并（保留现有）' }, { value: 'overwrite', label: '覆盖（替换全部）' }
						])),
						qpBtn('确认导入', function () {
							if (mode === 'overwrite') {
								props.onConfirm({
									title: '确认覆盖全部数据', danger: true, confirmText: '覆盖',
									message: '当前所有 Prompt、分类与 Task 将被备份内容替换。建议先导出一份当前数据。',
									onConfirm: doImport
								});
							} else doImport();
						}, { primary: true, danger: mode === 'overwrite' })
					)
				) : null
			]),
			error ? e('div', { style: { fontSize: 12, color: QP_C.danger } }, error) : null,
			message ? e('div', { style: { fontSize: 12, color: QP_C.success } }, message) : null
		)
	);
}

/* ---------------------------------------------------------------------------
 * Command palette — registered into shell.overlay (list / root / additive).
 * The outer layer is click-through; only the inner surface takes pointer events.
 * -------------------------------------------------------------------------*/
function CommandPalette(props) {
	var store = props.store;
	useStore(store);
	/* Hooks before the early return: opening / closing the palette must not
	 * change the hook sequence, otherwise React throws and the overlay dies. */
	var [query, setQuery] = useState('');
	var [cursor, setCursor] = useState(0);
	if (!store.getPaletteOpen()) return null;
	var state = store.getState();
	var q = query.trim().toLowerCase();

	function match(s) { return !q || String(s || '').toLowerCase().indexOf(q) >= 0; }
	var groups = [
		{ label: 'Prompt', rows: state.prompts.filter(function (p) {
			return !p.deletedAt && (match(p.title) || match(p.content) || match(p.description));
		}).slice(0, 8).map(function (p) {
			return { key: 'p-' + p.id, title: p.title, sub: (state.categories.filter(function (c) { return c.id === p.categoryId; })[0] || {}).name || '未分类',
				action: function () { store.navigate('prompts', p.id); store.setPaletteOpen(false); },
				copy: p.content };
		}) },
		{ label: '待办', rows: state.tasks.filter(function (t) { return !t.deletedAt && match(t.title); }).slice(0, 6).map(function (t) {
			return { key: 't-' + t.id, title: t.title, sub: qpRuleSummary(t.rule),
				action: function () { store.navigate('tasks'); store.setPaletteOpen(false); } };
		}) },
		{ label: '分类', rows: state.categories.filter(function (c) { return !c.deletedAt && match(c.name); }).slice(0, 6).map(function (c) {
			return { key: 'c-' + c.id, title: c.name, sub: '分类 · ' + qpCategoryUsage(state.prompts, c.id) + ' 条',
				action: function () { store.navigate('categories'); store.setPaletteOpen(false); } };
		}) }
	];
	var flat = [];
	groups.forEach(function (g) { g.rows.forEach(function (r) { flat.push(r); }); });
	var at = Math.min(cursor, Math.max(0, flat.length - 1));

	function onKey(ev) {
		if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); store.setPaletteOpen(false); }
		else if (ev.key === 'ArrowDown') { ev.preventDefault(); setCursor(Math.min(flat.length - 1, at + 1)); }
		else if (ev.key === 'ArrowUp') { ev.preventDefault(); setCursor(Math.max(0, at - 1)); }
		else if (ev.key === 'Enter' && flat[at]) { ev.preventDefault(); flat[at].action(); }
	}

	return e('div', {
		style: { position: 'fixed', inset: 0, zIndex: 60, pointerEvents: 'none' }
	},
		e('div', {
			onClick: function () { store.setPaletteOpen(false); },
			style: { position: 'absolute', inset: 0, pointerEvents: 'auto', background: 'var(--dsw-alias-bg-mask-drop)' }
		}),
		e('div', {
			style: {
				position: 'relative', pointerEvents: 'auto', boxSizing: 'border-box',
				width: 'min(620px, 92vw)', maxHeight: '70vh', margin: '12vh auto 0',
				display: 'flex', flexDirection: 'column', borderRadius: 'var(--dsw-radius-md)', overflow: 'hidden',
				background: QP_C.layer1, border: '0.5px solid ' + QP_C.border,
				boxShadow: 'var(--dsw-elevation-prominent)'
			}
		},
			e('div', { style: { padding: 12, borderBottom: '0.5px solid ' + QP_C.border } },
				qpInput(query, function (v) { setQuery(v); setCursor(0); }, '搜索 Prompt / 待办 / 分类…'),
				e('div', { style: { fontSize: 10, color: QP_C.text3, marginTop: 6 } }, '↑↓ 选择 · Enter 打开 · Esc 关闭 · 点击遮罩关闭')
			),
			e('div', {
				tabIndex: 0, onKeyDown: onKey, className: 'qp-scroll',
				style: { flex: 1, overflow: 'auto', minHeight: 0, outline: 'none' }
			},
				flat.length ? groups.map(function (g) {
					if (!g.rows.length) return null;
					return e('div', { key: g.label },
						e('div', { style: { padding: '8px 14px 4px', fontSize: 10, letterSpacing: .8, color: QP_C.text3 } }, g.label),
						g.rows.map(function (r) {
							var idx = flat.indexOf(r);
							return e('div', {
								key: r.key, className: 'qp-row', onClick: r.action,
								style: { display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', background: idx === at ? QP_C.active : 'transparent' }
							},
								e('div', { style: { flex: 1, minWidth: 0 } },
									e('div', { style: { fontSize: 12, color: QP_C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } }, r.title),
									e('div', { style: { fontSize: 10, color: QP_C.text3, marginTop: 2 } }, r.sub)
								),
								r.copy ? qpIconBtn('\u2398', function (ev) { qpCopy(r.copy, function () { store.setPaletteOpen(false); }, function () {}); }, '复制原始模板') : null
							);
						})
					);
				}) : e('div', { style: { padding: 24, textAlign: 'center', fontSize: 12, color: QP_C.text3 } }, '没有匹配结果')
			)
		)
	);
}

/* ---------------------------------------------------------------------------
 * Main panel — the keyed `main` occupant. Owns view state and never sees ctx.
 * -------------------------------------------------------------------------*/
function MainPanel(props) {
	var store = props.store;
	useStore(store);
	var [view, setView] = useState('prompts');
	var [form, setForm] = useState(null);
	var [selectedId, setSelectedId] = useState(null);
	var [showDetail, setShowDetail] = useState(false);
	var [confirm, setConfirm] = useState(null);
	var [toast, setToast] = useState('');
	var [width, setWidth] = useState(900);
	var rootRef = useRef(null);
	var navRef = useRef(null);
	navRef.current = function (v, id) {
		setView(v); setForm(null);
		if (v === 'prompts' && id) { setSelectedId(id); setShowDetail(true); }
	};
	store.setNavigate(function (v, id) { navRef.current(v, id); });

	useEffect(function () {
		qpInstallStyles();
		store.load().catch(function () {});
	}, [store]);

	useEffect(function () {
		var el = rootRef.current;
		if (!el || typeof ResizeObserver === 'undefined') return;
		var ro = new ResizeObserver(function (entries) {
			if (entries && entries[0]) setWidth(entries[0].contentRect.width);
		});
		ro.observe(el);
		return function () { ro.disconnect(); };
	}, []);

	/* Global keyboard handling MUST be scoped and consumed.
	 * The previous version listened on window for `Escape` and called
	 * setPaletteOpen(false) without stopping propagation: the native event then
	 * reached DSH's own global Escape handler, which treats Escape as "close the
	 * plugin panel" and switched the main slot back to the last conversation.
	 * That is the reported "sometimes jumps back to the latest session" bug.
	 * Fix: capture phase, handle only what we own, and stopPropagation when we
	 * do consume a key so DSH never sees it. */
	useEffect(function () {
		function onKey(ev) {
			var paletteOpen = store.getPaletteOpen();
			var el = rootRef.current;
			var inside = !!(el && ev.target && el.contains(ev.target));
			var isCombo = (ev.metaKey || ev.ctrlKey) && ev.shiftKey && ev.key === ',';
			if (isCombo) {
				ev.preventDefault(); ev.stopPropagation();
				store.setPaletteOpen(!paletteOpen);
				return;
			}
			if (ev.key !== 'Escape') return;
			/* An open variable autocomplete owns Escape: close only the popup and
			 * consume the key, otherwise DSH closes the whole plugin panel. */
			if (QP_AC.close) {
				var closeAc = QP_AC.close;
				QP_AC.close = null;
				ev.preventDefault(); ev.stopPropagation();
				closeAc();
				return;
			}
			/* Consume Escape whenever the palette is open or focus is inside our
			 * panel, so DSH never interprets it as "close the plugin panel" and
			 * navigates back to the last conversation. Exception: native
			 * select / date / time controls use Escape to close their own popup,
			 * so those keep default behaviour. */
			var tag = (ev.target && ev.target.tagName || '').toLowerCase();
			var inputType = (tag === 'input' && ev.target.type || '').toLowerCase();
			var needsNativeEsc = tag === 'select' || inputType === 'date' || inputType === 'time' || inputType === 'datetime-local';
			if (!paletteOpen && !(inside && !needsNativeEsc)) return;
			ev.preventDefault(); ev.stopPropagation();
			if (paletteOpen) store.setPaletteOpen(false);
		}
		window.addEventListener('keydown', onKey, true);
		return function () { window.removeEventListener('keydown', onKey, true); };
	}, [store]);

	var narrow = width < 768;
	var veryNarrow = width < 400;
	var status = store.getStatus();
	var state = store.getState();
	var livePrompts = state ? state.prompts.filter(function (p) { return !p.deletedAt; }) : [];
	var firstId = selectedId || (livePrompts.length ? livePrompts[0].id : null);

	function toastMsg(msg) { setToast(msg); setTimeout(function () { setToast(''); }, 2600); }
	function askDeletePrompt(id) {
		var p = state.prompts.filter(function (x) { return x.id === id; })[0];
		setConfirm({
			title: '删除 Prompt', danger: true, confirmText: '删除',
			message: '「' + (p ? p.title : id) + '」将被软删除并从列表移除。',
			onConfirm: function () {
				store.update(function (d) {
					d.prompts.forEach(function (x) { if (x.id === id) { x.deletedAt = qpNow(); x.updatedAt = qpNow(); } });
				});
				if (selectedId === id) setSelectedId(null);
			}
		});
	}
	function askDeleteTask(id, occurrenceDate, occurrenceTitle) {
		var t = state.tasks.filter(function (x) { return x.id === id; })[0];
		var title = occurrenceTitle || (t ? t.title : id);
		var isRecurring = !!(t && t.rule && t.rule.kind && t.rule.kind !== 'none');
		if (isRecurring && occurrenceDate) {
			/* A recurring occurrence was deleted from a dated row (calendar day
			 * list / pending). Three explicit choices; cancel does nothing. */
			setConfirm({
				title: '删除循环待办',
				message: '「' + title + '」是循环待办（' + qpRuleSummary(t.rule) + '）。\n当前操作日期：' + occurrenceDate + ' ' + qpWeekdayLabel(occurrenceDate) + '。',
				actions: [
					{ label: '取消', onClick: function () {}, quiet: true },
					{ label: '删除全部循环日期', onClick: function () {
						store.update(function (d) {
							d.tasks.forEach(function (x) { if (x.id === id) x.deletedAt = qpNow(); });
						});
					}, danger: true },
					{ label: '仅删除当前日期', onClick: function () {
						store.update(function (d) {
							var x = d.tasks.filter(function (y) { return y.id === id; })[0];
							if (x) qpSkipOccurrence(x, occurrenceDate);
						});
					}, primary: true }
				]
			});
			return;
		}
		setConfirm({
			title: '删除任务系列', danger: true, confirmText: '删除系列',
			message: '「' + (t ? t.title : id) + '」及其全部完成历史将被删除，循环规则停止生成。\n若只想清除已完成记录，请到「已完成」使用批量删除。',
			onConfirm: function () {
				store.update(function (d) {
					d.tasks.forEach(function (x) { if (x.id === id) x.deletedAt = qpNow(); });
				});
			}
		});
	}

	var body;
	if (!state || !status.loaded) body = qpEmpty('正在载入…', '正在从 DSH Host 读取 QuickPrompt 数据。');
	else if (form && form.kind === 'prompt') body = e(PromptForm, {
		key: 'prompt-form-' + (form.id || 'new'), store: store, promptId: form.id,
		onDone: function (id) { setForm(null); setSelectedId(id); setShowDetail(true); setView('prompts'); toastMsg('已保存 Prompt'); },
		onCancel: function () { setForm(null); }
	});
	else if (form && form.kind === 'task') body = e(TaskForm, {
		key: 'task-form-' + (form.id || form.date || 'new'), store: store, taskId: form.id,
		startDate: form.date || null,
		onDone: function () { setForm(null); setView('tasks'); toastMsg('已保存任务'); },
		onCancel: function () { setForm(null); }
	});
	else if (form && form.kind === 'category') body = e(CategoryForm, {
		key: 'category-form', store: store,
		onCancel: function () { setForm(null); }
	});
	else if (view === 'prompts') body = e(PromptsView, {
		store: store, narrow: narrow, selectedId: firstId, showDetail: showDetail,
		onSelect: function (id) { setSelectedId(id); setShowDetail(true); },
		onBack: function () { setShowDetail(false); },
		onNew: function () { setForm({ kind: 'prompt' }); },
		onEdit: function (id) { setForm({ kind: 'prompt', id: id }); },
		onDelete: askDeletePrompt, onCategories: function () { setView('categories'); },
		onToast: toastMsg
	});
	else if (view === 'tasks') body = e(TasksView, {
		store: store, narrow: narrow, onNew: function (date) { setForm({ kind: 'task', date: date || null }); },
		onEdit: function (id) { setForm({ kind: 'task', id: id }); },
		onDelete: askDeleteTask, onToast: toastMsg
	});
	else if (view === 'categories') body = e(CategoriesView, { store: store, onConfirm: setConfirm });
	else body = e(BackupView, { store: store, onConfirm: setConfirm });

	return e('div', {
		ref: rootRef,
		style: {
			position: 'relative', boxSizing: 'border-box', width: '100%', height: '100%',
			display: 'flex', flexDirection: 'column', overflow: 'hidden',
			background: QP_C.bg, color: QP_C.text,
			fontFamily: 'inherit', fontSize: 14
		}
	},
		e('div', { style: { flexShrink: 0, padding: veryNarrow ? '10px 12px' : '12px 20px', borderBottom: '0.5px solid ' + QP_C.border, background: QP_C.layer1 } },
			e('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
				e('div', { style: { fontSize: 16, fontWeight: 700, letterSpacing: .2, color: QP_C.text } }, 'QuickPrompt'),
				e('span', { style: { fontSize: 10, color: QP_C.text3, border: '0.5px solid ' + QP_C.border, borderRadius: 'var(--dsw-radius-xs)', padding: '1px 6px' } }, 'v0.2.8'),
				e('span', { style: { flex: 1 } }),
				e('span', { style: { fontSize: 10, color: status.readOnly ? QP_C.danger : QP_C.text3 } },
					status.readOnly ? '只读 · ' + (status.error || 'Host 不可达') : status.saving ? '保存中…' : 'Host 已连接'),
				qpBtn('\u2315 搜索', function () { store.setPaletteOpen(true); }, { quiet: true, title: '全局搜索（Mod+Shift+,）' }),
				qpBtn(view === 'tasks' ? '+ 新建待办' : view === 'categories' ? '+ 新建分类' : '+ 新建 Prompt', function () {
					setForm({ kind: view === 'tasks' ? 'task' : view === 'categories' ? 'category' : 'prompt' });
				}, { primary: true })
			),
			e('div', { style: { display: 'flex', gap: 4, marginTop: 10, flexWrap: 'wrap' } },
				[['prompts', 'Prompts'], ['tasks', '待办'], ['categories', '分类'], ['backup', '备份']].map(function (kv) {
					return e('button', {
						key: kv[0], type: 'button', onClick: function () { setView(kv[0]); setForm(null); },
						className: 'qp-btn qp-btn-quiet',
						style: {
							fontWeight: view === kv[0] ? 600 : 400,
							color: view === kv[0] ? QP_C.brand : QP_C.text2,
							borderBottom: view === kv[0] ? '2px solid ' + QP_C.brand : '2px solid transparent',
							borderRadius: 0, padding: '4px 10px'
						}
					}, kv[1]);
				})
			)
		),
		e('div', { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } }, body),
		qpConfirm(confirm, function () { setConfirm(null); }),
		toast ? e('div', {
			style: {
				position: 'absolute', bottom: 18, left: '50%', transform: 'translateX(-50%)',
				padding: '10px 14px', borderRadius: 'var(--dsw-radius-sm)', fontSize: 12, zIndex: 50,
				background: QP_C.toastBg, color: QP_C.toastText,
				boxShadow: 'var(--dsw-elevation-panel)', border: 'none', maxWidth: '80%'
			}
		}, toast) : null
	);
}
/* ============================================================================
 * QuickPrompt · Client plugin entry (apply closure / store / slot wiring)
 * Concatenated last, just before _tail.part.js.
 * ==========================================================================*/

/* The store lives only in the apply closure. Components receive JSON data and
 * callbacks, never ctx and never a transport object. */
function qpCreateStore() {
	var listeners = [];
	var data = qpDefaultState();
	var status = {
		loaded: false, readOnly: false, saving: false,
		error: null, source: 'host-http', lastSavedAt: 0
	};
	var paletteOpen = false;
	var navigateFn = null;
	var saveTimer = null;
	var saveChain = Promise.resolve();

	function notify() {
		for (var i = 0; i < listeners.length; i++) {
			try { listeners[i](); } catch (err) {}
		}
	}
	function subscribe(fn) {
		listeners.push(fn);
		return function () {
			var i = listeners.indexOf(fn);
			if (i >= 0) listeners.splice(i, 1);
		};
	}
	function getState() { return data; }
	function getStatus() { return status; }

	function load() {
		if (typeof fetch === 'undefined') {
			status.loaded = true; status.readOnly = true; status.error = 'fetch unavailable';
			DIAG.host = status.error; note('host load failed - ' + status.error);
			notify();
			return Promise.reject(new Error(status.error));
		}
		return fetch(ROUTE + '/state', { headers: { accept: 'application/json' } })
			.then(function (r) {
				if (!r.ok) throw new Error('HTTP ' + r.status);
				return r.json();
			})
			.then(function (j) {
				if (!j || !j.ok || !j.value) throw new Error('unexpected host payload');
				data = qpNormalizeState(j.value);
				status.loaded = true;
				status.readOnly = !!j.value._loadWarning;
				status.error = j.value._loadWarning || null;
				DIAG.host = status.readOnly ? 'degraded: ' + status.error : 'ok';
				note('host state loaded (prompts=' + data.prompts.length + ')');
				notify();
				return data;
			})
			.catch(function (err) {
				/* Never write an empty state back over possibly-good Host data. */
				status.loaded = true;
				status.readOnly = true;
				status.error = String(err && err.message ? err.message : err);
				data = qpDefaultState();
				DIAG.host = status.error;
				note('host load failed - read-only mode - ' + status.error);
				notify();
				throw err;
			});
	}

	function flush() {
		if (!data || status.readOnly) return Promise.resolve(false);
		var snapshot = qpClone(data);
		status.saving = true;
		notify();
		saveChain = saveChain.then(function () {
			return fetch(ROUTE + '/state', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ state: snapshot })
			}).then(function (r) {
				return r.json().then(function (j) { return { ok: r.ok, json: j }; });
			}).then(function (res) {
				if (!res.ok || !res.json.ok)
					throw new Error((res.json.error && res.json.error.message) || 'save rejected');
				status.lastSavedAt = qpNow();
				status.error = null;
				DIAG.host = 'saved';
			});
		}).catch(function (err) {
			status.error = 'save: ' + String(err && err.message ? err.message : err);
			DIAG.host = status.error;
			note('host save failed - ' + status.error);
		}).then(function () {
			status.saving = false;
			notify();
			return true;
		});
		return saveChain;
	}

	function update(mutator) {
		if (status.readOnly) { note('update blocked: read-only'); return false; }
		var draft = qpClone(data);
		try { mutator(draft); }
		catch (err) { note('mutation failed - ' + String(err && err.message ? err.message : err)); return false; }
		data = qpNormalizeState(draft);
		notify();                       /* optimistic UI */
		if (saveTimer) clearTimeout(saveTimer);
		saveTimer = setTimeout(flush, 220);
		return true;
	}

	function setPaletteOpen(v) { paletteOpen = !!v; notify(); }
	function getPaletteOpen() { return paletteOpen; }
	function setNavigate(fn) { navigateFn = fn; }
	function navigate(view, id) { if (typeof navigateFn === 'function') navigateFn(view, id); }

	return {
		getState: getState, getStatus: getStatus, subscribe: subscribe,
		load: load, reload: load, update: update, flush: flush,
		setPaletteOpen: setPaletteOpen, getPaletteOpen: getPaletteOpen,
		setNavigate: setNavigate, navigate: navigate
	};
}

/* Official shape from slot-catalog.ts example. `slots.inject` is mandatory:
 * a slot exists only while its declaring owner is mounted, and registering
 * into an undeclared slot throws. There is deliberately NO direct-register
 * fallback and NO priority. inject() re-runs on each declaration epoch. */
function contribute(ctx, slot, options, Component, tag) {
	DIAG.injections.push(slot);
	note('slots.inject(' + slot + ') armed');
	return ctx.slots.inject(slot, function () {
		var dispose;
		try {
			dispose = ctx.slots.register(options, Component);
		} catch (err) {
			var msg = slot + ': ' + String(err && err.message ? err.message : err);
			DIAG.errors.push(msg);
			note('registration failed - ' + msg);
			throw err;
		}
		DIAG.registered[tag] = true;
		note(slot + ' registered');
		return function () {
			DIAG.registered[tag] = false;
			if (typeof dispose === 'function') dispose();
		};
	});
}

function apply(ctx) {
	DIAG.applied = true;
	note('apply called');
	var store = qpCreateStore();

	contribute(ctx, 'sidebar.panellist',
		{ name: 'sidebar.panellist', id: PANEL_ID, order: 100, label: 'QuickPrompt' },
		SidebarIcon, 'sidebar');

	contribute(ctx, 'main',
		{ name: 'main', key: PANEL_ID },
		function () { return e(MainPanel, { store: store }); }, 'main');

	contribute(ctx, 'shell.overlay',
		{ name: 'shell.overlay', id: PANEL_ID + '-palette', order: 100, label: 'QuickPrompt search' },
		function () { return e(CommandPalette, { store: store }); }, 'palette');
}

/* Cordis plugin object. `inject` MUST be a static service array:
 * Inject.resolve() turns a function into an empty declaration map, after which
 * the guard denies every undeclared service read (verified in app.asar). */
var inject = ['slots'];

exports.name = PANEL_ID;
exports.apply = apply;
exports.inject = inject;
/* Read-only test surface. factory-local functions are otherwise unreachable
 * from outside the ModuleLoader closure; tools/verify.cjs uses these to
 * exercise the store and components in a VM. Never read by Cordis. */
exports.__core = QP_CORE;
exports.__test__ = {
	qpCreateStore: qpCreateStore,
	qpConfirm: qpConfirm,
	SidebarIcon: SidebarIcon,
	MainPanel: MainPanel,
	CommandPalette: CommandPalette,
	PromptForm: PromptForm,
	PromptDetail: PromptDetail,
	QpTextarea: QpTextarea,
	QpTemplateEditor: QpTemplateEditor,
	TasksView: TasksView
};
		return module.exports;
	},
});
