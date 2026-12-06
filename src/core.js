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
