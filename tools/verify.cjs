/* QuickPrompt · full offline verification
 *
 *   node tools/verify.cjs
 *
 * Covers: source/manifest shape, token aliases, pure business logic,
 * Host HTTP bridge (real ESM import, isolated DSH_HOME), Client ModuleLoader
 * simulation with both slot-declaration timings, and the live profile wiring.
 * No DSH process is started or stopped; profile files are read only.
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const os = require('node:os');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '..');
const PROFILE = 'C:/Users/Andy/.dsh/profiles/desktop';
const r = (p) => path.join(ROOT, p);
const read = (p) => fs.readFileSync(p, 'utf8');

let passed = 0, failed = 0, skipped = 0;
const failures = [];
/* A check may declare itself not applicable to THIS checkout (e.g. the live DSH
 * profile only links the development workspace, never a clone or a release
 * copy). Such a check is skipped, not failed — otherwise `npm test` on a fresh
 * clone would be red for reasons the user cannot act on. */
const SKIP = Symbol('skip');
function skip(label, reason) {
	skipped++;
	console.log('  SKIP  ' + label + '  -> ' + reason);
	return SKIP;
}
function check(label, fn) {
	try {
		if (fn() === SKIP) return;
		passed++; console.log('  PASS  ' + label);
	} catch (err) { failed++; failures.push(label + ' :: ' + err.message); console.log('  FAIL  ' + label + '  -> ' + err.message); }
}
async function checkAsync(label, fn) {
	try {
		if (await fn() === SKIP) return;
		passed++; console.log('  PASS  ' + label);
	} catch (err) {
		failed++; failures.push(label + ' :: ' + err.message);
		console.log('  FAIL  ' + label + '  -> ' + err.message);
		if (process.env.QP_STACK) console.error(err.stack);
	}
}

/* True only in the development workspace: the local DSH profile has this exact
 * checkout linked as a bundle. */
function profileLinksHere() {
	try {
		const pkg = JSON.parse(read(path.join(PROFILE, 'package.json')));
		return !!pkg.dependencies && pkg.dependencies.quickprompt === 'link:' + ROOT.replace(/\\/g, '/');
	} catch (err) { return false; }
}
const section = (s) => console.log('\n--- ' + s + ' ---');

/* Aliases proven to exist (defined > 0) in the shipped token sheets. */
const ALIAS_WHITELIST = new Set([
	'--dsw-alias-bg-base', '--dsw-alias-bg-layer-1', '--dsw-alias-bg-layer-2',
	'--dsw-alias-bg-layer-3', '--dsw-alias-bg-mask-drop', '--dsw-alias-bg-overlay',
	'--dsw-alias-border-l1', '--dsw-alias-border-l2', '--dsw-alias-border-l3',
	'--dsw-alias-border-l4', '--dsw-alias-border-selected', '--dsw-alias-brand-primary',
	'--dsw-alias-label-primary', '--dsw-alias-label-primary-inverted',
	'--dsw-alias-label-secondary', '--dsw-alias-label-tertiary',
	'--dsw-alias-label-caption', '--dsw-alias-label-dimmed', '--dsw-alias-label-on-color',
	'--dsw-alias-state-business-primary', '--dsw-alias-state-success-primary',
	'--dsw-alias-state-warn-primary', '--dsw-alias-state-error-primary',
	'--dsw-alias-state-error-secondary', '--dsw-alias-interactive-bg-hover',
	'--dsw-alias-interactive-bg-active', '--dsw-alias-interactive-bg-hover-danger',
	'--dsw-alias-interactive-bg-hover-accent', '--dsw-alias-button-primary-fill',
	'--dsw-alias-button-primary-hover', '--dsw-alias-button-elevated-fill',
	'--dsw-alias-button-ghost-active-fill', '--dsw-alias-toast-bg',
	'--dsw-alias-toast-label', '--dsw-alias-scrollbar-bg-l2',
	'--dsw-alias-scrollbar-hover-l2', '--dsw-alias-card-fill',
	'--dsw-alias-card-fill-hover'
]);

const clientSrc = read(r('lib/client.js'));
const hostSrc = read(r('lib/index.js'));
const storeSrc = read(r('lib/host-store.js'));
const coreSrc = read(r('src/core.js'));
const pkg = JSON.parse(read(r('package.json')));

/* ------------------------------------------------------------------ */
async function main() {
	section('1. Source / manifest shape');
	check('package name is quickprompt', () => assert.equal(pkg.name, 'quickprompt'));
	check('version 0.2.34', () => assert.equal(pkg.version, '0.2.34'));
	check('exports["./client"] -> lib/client.js', () => assert.equal(pkg.exports['./client'], './lib/client.js'));
	check('exports["."] -> lib/index.js (Host ESM)', () => assert.equal(pkg.exports['.'], './lib/index.js'));
	check('dsh.client is the minimal proven manifest', () => assert.deepEqual(pkg.dsh.client, { platform: 'web' }));
	check('cordis.patch.yml has one quickprompt row', () => {
		const y = read(r('cordis.patch.yml'));
		assert.match(y, /id: quickprompt/);
		assert.match(y, /name: 'quickprompt'/);
		assert.equal(/dsh-productivity-hub/.test(y), false);
	});
	check('client.js is valid UTF-8 without BOM', () => {
		const b = fs.readFileSync(r('lib/client.js'));
		assert.notEqual(b[0], 0xEF);
		assert.equal(b.toString('utf8').includes('\uFFFD'), false);
	});
	check('no legacy bundle id anywhere in the bundle', () => {
		for (const f of ['package.json', 'cordis.patch.yml', 'lib/client.js', 'lib/index.js', 'lib/host-store.js', 'README.md']) {
			if (fs.existsSync(r(f))) assert.equal(/dsh-productivity-hub|Productivity Hub/i.test(read(r(f))), false, 'residue in ' + f);
		}
	});
	check('single ModuleLoader / static inject / no priority / no fallback', () => {
		assert.equal((clientSrc.match(/window\.__ModuleLoader__\.load\(/g) || []).length, 1);
		assert.match(clientSrc, /var inject = \['slots'\];/);
		assert.equal(/\bpriority\s*:/.test(clientSrc), false);
		assert.equal((clientSrc.match(/ctx\.slots\.register\(/g) || []).length, 1);
		assert.equal(/ctx\.effect\s*\(/.test(clientSrc), false);
	});
	check('Host entry declares only webServer and registers one prefix route', () => {
		assert.match(hostSrc, /export const inject = \['webServer'\];/);
		assert.match(hostSrc, /export const name = 'quickprompt';/);
		assert.match(hostSrc, /ctx\.effect\(\(\) => ctx\.webServer\.register/);
		assert.match(hostSrc, /kind: 'prefix', path: ROUTE_PREFIX/);
	});
	check('Host store uses only node: built-ins', () => {
		assert.match(storeSrc, /from 'node:fs'/);
		assert.equal(/from ['"](?!node:)/.test(storeSrc), false);
	});

	section('2. Theme token contract');
	const usedAliases = [...new Set((clientSrc.match(/--dsw-alias-[a-z0-9-]+/g) || []))];
	check('every --dsw-alias-* used is defined in the shipped token sheets', () => {
		const bad = usedAliases.filter((a) => !ALIAS_WHITELIST.has(a));
		assert.deepEqual(bad, [], 'unknown aliases: ' + bad.join(', '));
	});
	check('no literal hex / rgb / named colour', () => {
		assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(clientSrc), false);
		assert.equal(/\brgba?\(/.test(clientSrc), false);
		/* `white-space` is a CSS property, not a colour value. */
		assert.equal(/:\s*(white|black)\s*[;}]/.test(clientSrc), false);
	});
	check('no invented border-base alias', () => assert.equal(/--dsw-alias-border-base/.test(clientSrc), false));
	check('placeholder highlight uses a semantic state alias', () =>
		assert.match(clientSrc, /placeholder: 'var\(--dsw-alias-state-error-primary\)'/));
	check('no IndexedDB / Dexie / browser storage as authority', () =>
		assert.equal(/indexedDB|localStorage|sessionStorage|Dexie/i.test(clientSrc), false));
	check('shell.overlay outer layer is click-through', () =>
		assert.match(clientSrc, /zIndex: 60, pointerEvents: 'none'/));

	/* ------------------------------------------------------------------ */
	section('3. Pure business logic (core.js in an isolated VM)');
	const sandbox = { module: { exports: {} }, console, Date, Math, JSON, Promise, RegExp, Object, Array, String, Number, Boolean, Set, Buffer };
	sandbox.globalThis = sandbox;
	vm.createContext(sandbox);
	vm.runInContext(coreSrc, sandbox, { filename: 'core.js' });
	const C = sandbox.module.exports;
	check('core exports a complete test surface', () => assert.ok(C.qpPaginate && C.qpRuleMatches && C.qpRenderTemplate));

	check('default state has the immutable 未分类 category', () => {
		const s = C.qpDefaultState();
		assert.equal(s.categories.length, 1);
		assert.equal(s.categories[0].system, true);
		assert.equal(C.qpValidateState(s).length, 0);
	});
	check('normalise repairs dangling categoryId and forces type:text', () => {
		const s = C.qpNormalizeState({
			categories: [], prompts: [{ id: 'p1', title: 'x', content: 'y', categoryId: 'ghost', variables: [{ name: 'a', type: 'number', value: 3 }] }], tasks: []
		});
		assert.equal(s.prompts[0].categoryId, C.QP_DEFAULT_CATEGORY_ID);
		assert.equal(s.prompts[0].variables[0].type, 'text');
		assert.equal(s.prompts[0].variables[0].value, '');
		assert.equal(s.categories[0].name, '未分类');
	});
	check('category validation: empty / duplicate / protected default', () => {
		const s = C.qpDefaultState();
		assert.equal(C.qpCategoryNameError(s.categories, '  '), '分类名称不能为空');
		const c = C.qpCreateCategory(s, 'Work');
		assert.ok(c.category);
		s.categories.push(c.category);
		assert.equal(C.qpCategoryNameError(s.categories, 'work'), '分类名称已存在');
		assert.ok(C.qpRenameCategory(s, C.QP_DEFAULT_CATEGORY_ID, 'x').error);
		assert.ok(C.qpDeleteCategory(s, C.QP_DEFAULT_CATEGORY_ID).error);
	});
	check('batch category creation: one per line, blanks ignored, dupes skipped', () => {
		const s = C.qpDefaultState();
		const r = C.qpCreateCategories(s, 'Product\n\n  Marketing  \n研发\nProduct\n');
		assert.equal(r.created.length, 3, 'three unique non-blank names');
		assert.deepEqual(Array.from(r.created.map((c) => c.name)), ['Product', 'Marketing', '研发']);
		assert.equal(r.skipped.length, 1, 'duplicate line skipped');
		assert.equal(r.skipped[0].reason, '分类名称已存在');
		assert.equal(s.categories.length, 4, 'default + 3 created');
		/* order is sequential after the default category */
		const orders = Array.from(r.created.map((c) => c.order));
		assert.deepEqual(orders, [1, 2, 3]);
	});
	check('batch creation with only blanks creates nothing', () => {
		const s = C.qpDefaultState();
		const r = C.qpCreateCategories(s, '\n\n   \n');
		assert.equal(r.created.length, 0);
		assert.equal(r.skipped.length, 0);
		assert.equal(s.categories.length, 1);
	});
	check('deleting a category moves its prompts to 未分类', () => {
		const s = C.qpDefaultState();
		const c = C.qpCreateCategory(s, 'Work').category;
		s.categories.push(c);
		s.prompts.push({ id: 'p1', title: 'a', content: 'b', categoryId: c.id, variables: [], tags: [], favorite: false, pinned: false, createdAt: 0, updatedAt: 0, deletedAt: null });
		const res = C.qpDeleteCategory(s, c.id);
		assert.equal(res.moved, 1);
		assert.equal(s.prompts[0].categoryId, C.QP_DEFAULT_CATEGORY_ID);
		assert.equal(C.qpCategoryUsage(s.prompts, C.QP_DEFAULT_CATEGORY_ID), 1);
	});
	check('text variables preserve newlines / whitespace verbatim', () => {
		const tpl = 'A {{x}}\nB {{x}}';
		const val = '  line1\n\nline3  ';
		assert.equal(C.qpRenderTemplate(tpl, [{ name: 'x', value: val }]), 'A   line1\n\nline3  \nB   line1\n\nline3  ');
		assert.deepEqual(Array.from(C.qpExtractPlaceholders(tpl)), ['x']);
		assert.equal(C.qpRenderTemplate(tpl, [{ name: 'y', value: 'z' }]).includes('{{x}}'), true);
	});
	check('rendered copy falls back to the persisted default when value is empty', () => {
		const tpl = 'Hi {{who}}!';
		/* value wins */
		assert.equal(C.qpRenderTemplate(tpl, [{ name: 'who', value: 'A', defaultValue: 'D' }]), 'Hi A!');
		/* empty value -> persisted default */
		assert.equal(C.qpRenderTemplate(tpl, [{ name: 'who', value: '', defaultValue: 'D' }]), 'Hi D!');
		/* neither -> placeholder retained */
		assert.equal(C.qpRenderTemplate(tpl, [{ name: 'who', value: '', defaultValue: '' }]), 'Hi {{who}}!');
	});
	check('copy-original substitutes only persisted defaults, keeps other placeholders', () => {
		const tpl = 'A={{a}} B={{b}}';
		const vars = [{ name: 'a', value: 'live', defaultValue: 'saved' }, { name: 'b', value: 'only-live', defaultValue: '' }];
		/* defaults only: live value must NOT leak into 复制原始模板 */
		assert.equal(C.qpRenderWithDefaults(tpl, vars), 'A=saved B={{b}}');
		assert.equal(C.qpRenderWithDefaults(tpl, []), 'A={{a}} B={{b}}');
	});
	check('unused / undeclared variable detection', () => {
		assert.deepEqual(Array.from(C.qpUnusedVariables('a {{x}}', [{ name: 'x' }, { name: 'y' }])), ['y']);
		assert.deepEqual(Array.from(C.qpUndeclaredPlaceholders('a {{x}} {{z}}', [{ name: 'x' }])), ['z']);
		assert.deepEqual(Array.from(C.qpMissingValues([{ name: 'x', required: true, value: '   ' }])), ['x']);
	});
	check('pagination slices the RESULT set, clamps out-of-range, hides single page', () => {
		const rows = Array.from({ length: 128 }, (_, i) => ({ id: i, updatedAt: i, title: 't' + i, pinned: false }));
		const p = C.qpPaginate(rows, 7, 20);
		assert.equal(p.pageCount, 7); assert.equal(p.rows.length, 8); assert.equal(p.from, 121); assert.equal(p.to, 128);
		assert.equal(C.qpPaginate(rows, 999, 20).page, 7);
		assert.equal(C.qpPaginate(rows.slice(0, 5), 3, 20).pageCount, 1);
		assert.equal(C.qpPaginate([], 1, 20).from, 0);
	});
	check('pinned is a sort weight, never repeated across pages', () => {
		const rows = Array.from({ length: 25 }, (_, i) => ({ id: i, updatedAt: i, title: 't' + i, pinned: i === 24 }));
		const s = C.qpSortPrompts(rows, 'updated-desc');
		assert.equal(s[0].id, 24);
		const all = C.qpPaginate(s, 1, 10).rows.concat(C.qpPaginate(s, 2, 10).rows, C.qpPaginate(s, 3, 10).rows);
		assert.equal(all.filter((x) => x.pinned).length, 1);
	});
	check('duplicate prompt: new id, deep copy, independent variables', () => {
		const s = C.qpDefaultState();
		s.prompts = [{
			id: 'orig', title: 'Report', description: 'd', content: 'Hi {{who}}',
			categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: ['t1'], favorite: true, pinned: true,
			variables: [{ name: 'who', type: 'text', value: 'A', required: true }],
			createdAt: 1, updatedAt: 1, deletedAt: null
		}];
		const r = C.qpDuplicatePrompt(s, 'orig');
		assert.ok(r.prompt, 'duplicate should return the copy');
		const c = r.prompt;
		assert.notEqual(c.id, 'orig');
		assert.equal(c.title, 'Report - 1');
		assert.equal(c.content, 'Hi {{who}}');
		assert.equal(c.description, 'd');
		assert.equal(c.categoryId, C.QP_DEFAULT_CATEGORY_ID);
		assert.deepEqual(Array.from(c.tags), ['t1']);
		assert.deepEqual(Array.from(c.variables), [{ name: 'who', type: 'text', value: 'A', required: true }]);
		assert.ok(c.createdAt >= 1);
		/* deep copy: mutating the clone must not touch the source */
		c.variables[0].value = 'B'; c.tags.push('t2');
		assert.equal(s.prompts.filter((p) => p.id === 'orig')[0].variables[0].value, 'A');
		assert.equal(s.prompts.filter((p) => p.id === 'orig')[0].tags.length, 1);
		assert.equal(s.prompts.length, 2);
	});
	check('duplicate prompt: title suffix climbs -1 -2 -3 and skips deleted', () => {
		const s = C.qpDefaultState();
		s.prompts = [{ id: 'a', title: 'X', content: '', variables: [], tags: [], favorite: false, pinned: false, createdAt: 1, updatedAt: 1, deletedAt: null }];
		assert.equal(C.qpDuplicatePrompt(s, 'a').prompt.title, 'X - 1');
		assert.equal(C.qpDuplicatePrompt(s, 'a').prompt.title, 'X - 2');
		assert.equal(C.qpDuplicatePrompt(s, 'a').prompt.title, 'X - 3');
		assert.equal(C.qpDuplicatePrompt(s, 'missing').error, '未找到要复制的 Prompt');
	});
	check('search matches title / content / tags and honours category + chips', () => {
		const s = C.qpDefaultState();
		const cat = C.qpCreateCategory(s, 'Work').category; s.categories.push(cat);
		s.prompts = [
			{ id: '1', title: 'Alpha', content: 'body', categoryId: cat.id, tags: ['x'], favorite: true, pinned: false, deletedAt: null },
			{ id: '2', title: 'Beta', content: 'zzz', categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: [], favorite: false, pinned: false, deletedAt: null }
		];
		assert.equal(C.qpSearchPrompts(s.prompts, { query: 'alpha' }).length, 1);
		assert.equal(C.qpSearchPrompts(s.prompts, { query: 'body' }).length, 1);
		assert.equal(C.qpSearchPrompts(s.prompts, { query: 'x' }).length, 1);
		assert.equal(C.qpSearchPrompts(s.prompts, { categoryId: cat.id }).length, 1);
		assert.equal(C.qpSearchPrompts(s.prompts, { favoritesOnly: true }).length, 1);
	});

	section('4. Recurrence rules');
	check('daily interval N', () => {
		const rule = { kind: 'daily', interval: 3, startDate: '2026-01-01', endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' };
		assert.equal(C.qpRuleMatches(rule, '2026-01-01'), true);
		assert.equal(C.qpRuleMatches(rule, '2026-01-04'), true);
		assert.equal(C.qpRuleMatches(rule, '2026-01-03'), false);
	});
	check('weekly multi-select = multiple occurrences per week (not every 2 weeks)', () => {
		const rule = { kind: 'weekly', interval: 1, weekdays: [1, 2], startDate: '2026-01-05', endDate: null, monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' };
		const occ = C.qpExpandOccurrences({ id: 's', title: 't', color: 'brand', dueTime: '09:00', rule, exceptions: [], completions: [] }, '2026-01-05', '2026-01-18');
		assert.equal(occ.length, 4, 'Mon/Tue of two weeks');
		assert.deepEqual(Array.from(occ.map((o) => o.date)), ['2026-01-05', '2026-01-06', '2026-01-12', '2026-01-13']);
	});
	check('weekly interval 2 skips the in-between week', () => {
		const rule = { kind: 'weekly', interval: 2, weekdays: [1], startDate: '2026-01-05', endDate: null, monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' };
		assert.equal(C.qpRuleMatches(rule, '2026-01-12'), false);
		assert.equal(C.qpRuleMatches(rule, '2026-01-19'), true);
	});
	check('monthly 31 clamps to Feb 28/29; skip policy skips short months', () => {
		const base = { kind: 'monthly', interval: 1, startDate: '2026-01-31', monthDay: 31, endDate: null, weekdays: [], monthEndPolicy: 'lastDay', lastDay: false };
		assert.equal(C.qpRuleMatches(base, '2026-02-28'), true);
		assert.equal(C.qpRuleMatches(base, '2026-02-27'), false);
		assert.equal(C.qpRuleMatches(base, '2026-03-31'), true);
		assert.equal(C.qpRuleMatches(Object.assign({}, base, { monthEndPolicy: 'skip' }), '2026-02-28'), false);
		assert.equal(C.qpRuleMatches(Object.assign({}, base, { lastDay: true }), '2026-04-30'), true);
	});
	check('leap year Feb 29', () => {
		const rule = { kind: 'monthly', interval: 1, startDate: '2028-01-31', monthDay: 31, endDate: null, weekdays: [], monthEndPolicy: 'lastDay', lastDay: false };
		assert.equal(C.qpRuleMatches(rule, '2028-02-29'), true);
	});
	check('exceptions can skip or override one occurrence without touching the rule', () => {
		const rule = { kind: 'daily', interval: 1, startDate: '2026-03-01', endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' };
		const series = { id: 's', title: 'orig', color: 'brand', dueTime: '09:00', rule,
			exceptions: [{ occurrenceDate: '2026-03-02', skipped: true }, { occurrenceDate: '2026-03-03', override: { title: 'moved' } }], completions: [] };
		const occ = C.qpExpandOccurrences(series, '2026-03-01', '2026-03-04');
		assert.deepEqual(Array.from(occ.map((o) => o.date)), ['2026-03-01', '2026-03-03', '2026-03-04']);
		assert.equal(occ[1].title, 'moved');
		assert.equal(rule.kind, 'daily');
	});
	check('completing ONE occurrence keeps the series generating', () => {
		const rule = { kind: 'daily', interval: 1, startDate: '2026-03-01', endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' };
		const s = { id: 's', title: 't', color: 'brand', dueTime: '', rule, exceptions: [], completions: [] };
		C.qpCompleteOccurrence(s, '2026-03-01', 1);
		assert.equal(s.completions.length, 1);
		assert.equal(C.qpExpandOccurrences(s, '2026-03-01', '2026-03-03')[1].completed, false);
		C.qpReopenOccurrence(s, '2026-03-01');
		assert.equal(s.completions.length, 0);
	});
	check('bulk delete removes only completion records and can be undone', () => {
		const st = C.qpDefaultState();
		st.tasks = [{ id: 't1', title: 'x', color: 'brand', dueTime: '',
			rule: { kind: 'daily', interval: 1, startDate: '2026-03-01', endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' },
			exceptions: [], completions: [{ occurrenceDate: '2026-03-01', completedAt: 1 }, { occurrenceDate: '2026-03-02', completedAt: 2 }], createdAt: 0, deletedAt: null }];
		const removed = C.qpBulkDeleteCompletions(st, ['t1@2026-03-01']);
		assert.equal(removed.length, 1);
		assert.equal(st.tasks[0].completions.length, 1);
		assert.equal(st.tasks[0].rule.kind, 'daily');
		C.qpRestoreCompletions(st, removed);
		assert.equal(st.tasks[0].completions.length, 2);
	});

	/* Calendar view (v0.2.14): the weekday offset is the classic off-by-one, so
	 * the grid is asserted structurally instead of by eyeballing the panel. */
	check('calendar grid is Monday-first, 42 consecutive cells, 6 fixed rows', () => {
		const ymdParts = (s) => [Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))];
		const wd = (s) => new Date(...ymdParts(s)).getDay();
		const diff = (a, b) => Math.round((new Date(...ymdParts(b)) - new Date(...ymdParts(a))) / 86400000);
		['2026-12-01', '2026-03-01', '2028-02-01', '2027-02-01', '2026-06-01'].forEach((month) => {
			const cells = C.qpCalendarCells(month);
			assert.equal(cells.length, 42);
			assert.equal(wd(cells[0]), 1, 'grid must start on a Monday');
			assert.equal(cells.indexOf(month), (wd(month) + 6) % 7, 'the 1st sits under its own weekday column');
			for (let i = 1; i < 42; i++) assert.equal(diff(cells[i - 1], cells[i]), 1, 'cells are consecutive days');
			for (let i = 0; i < 42; i++) assert.equal(wd(cells[i]), i % 7 === 6 ? 0 : (i % 7) + 1);
		});
		assert.deepEqual(Array.from(C.qpCalendarCells('not-a-date')), []);
	});
	check('weekday label agrees with the calendar column layout', () => {
		assert.equal(C.qpWeekdayLabel('2026-12-05'), '周六');
		assert.equal(C.qpWeekdayLabel('2026-12-06'), '周日');
		assert.equal(C.qpWeekdayLabel('2026-12-07'), '周一');
		assert.equal(C.qpWeekdayLabel(''), '');
		assert.equal(C.qpWeekdayLabel('2026-02-30'), '', 'invalid dates yield an empty suffix');
		const heads = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
		C.qpCalendarCells('2026-12-01').forEach((c, i) => {
			assert.equal(C.qpWeekdayLabel(c), heads[i % 7], 'column i must be ' + heads[i % 7]);
		});
	});
	check('calendar buckets occurrences per day, sorted by due time, deleted skipped', () => {
		const mk = (id, title, color, dueTime, rule, extra) => Object.assign({
			id, title, color, dueTime, rule, exceptions: [], completions: []
		}, extra || {});
		const daily = mk('a', 'A', 'brand', '09:00',
			{ kind: 'daily', interval: 1, startDate: '2026-12-01', endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' });
		const monthly = mk('b', 'B', 'success', '08:00',
			{ kind: 'monthly', interval: 1, startDate: '2026-12-15', endDate: null, monthDay: 15, lastDay: false, monthEndPolicy: 'lastDay' });
		const map = C.qpOccurrencesByDay([daily, monthly], '2026-12-01', '2026-12-31');
		assert.equal(map['2026-12-01'].length, 1);
		assert.equal(map['2026-12-15'].length, 2);
		assert.equal(map['2026-12-15'][0].title, 'B', 'earlier dueTime sorts first');
		assert.equal(map['2026-12-31'].length, 1);
		assert.equal(map['2026-12-01'][0].repeating, true);
		const onlyMonthly = C.qpOccurrencesByDay([monthly], '2026-12-01', '2026-12-31');
		assert.equal(onlyMonthly['2026-12-16'], undefined, 'empty days stay absent');
		assert.equal(Object.keys(onlyMonthly).length, 1, 'one month, one occurrence');
		assert.deepEqual(Array.from(Object.keys(C.qpOccurrencesByDay([mk('gone', 'G', 'brand', '', daily.rule, { deletedAt: 1 })], '2026-12-01', '2026-12-31'))), []);
	});

	section('5. Backup / import');
	check('export payload is versioned and parses back', () => {
		const s = C.qpDefaultState();
		const p = C.qpExportPayload(s);
		assert.equal(p.app, 'quickprompt');
		assert.equal(p.schemaVersion, 1);
		const parsed = C.qpParseBackup(JSON.stringify(p));
		assert.equal(parsed.ok, true);
	});
	check('rejects wrong app / future schemaVersion / broken JSON', () => {
		assert.equal(C.qpParseBackup('{').ok, false);
		assert.equal(C.qpParseBackup('{"app":"other","schemaVersion":1,"data":{"prompts":[]}}').ok, false);
		assert.equal(C.qpParseBackup('{"app":"quickprompt","schemaVersion":99,"data":{"prompts":[]}}').ok, false);
	});
	check('merge preserves existing ids; overwrite replaces', () => {
		const cur = C.qpDefaultState();
		cur.prompts = [{ id: 'keep', title: 'original', content: 'c', categoryId: C.QP_DEFAULT_CATEGORY_ID, variables: [], tags: [], favorite: false, pinned: false, createdAt: 1, updatedAt: 1, deletedAt: null }];
		const incoming = C.qpNormalizeState({ prompts: [
			{ id: 'keep', title: 'HACKED', content: 'c' },
			{ id: 'new', title: 'new', content: 'c' }
		] });
		const merged = C.qpMergeImport(cur, incoming, 'merge');
		assert.equal(merged.report.addedPrompts, 1);
		assert.equal(merged.state.prompts.filter((p) => p.id === 'keep')[0].title, 'original');
		const over = C.qpMergeImport(cur, incoming, 'overwrite');
		assert.equal(over.report.replaced, true);
		assert.equal(over.state.prompts.filter((p) => p.id === 'keep')[0].title, 'HACKED');
	});

	/* ------------------------------------------------------------------ */
	section('6. Host HTTP bridge (real ESM import, isolated DSH_HOME)');
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'qp-host-'));
	process.env.DSH_HOME = tmpHome;
	const esmUrl = (rel) => 'file:///' + r(rel).replace(/\\/g, '/');
	const H = await import(esmUrl('lib/host-store.js'));
	const HI = await import(esmUrl('lib/index.js'));

	check('Host validateState rejects non-text variables', () => {
		const s = H.defaultState();
		s.prompts.push({ id: 'p', title: 'x', content: 'y', categoryId: H.QP_DEFAULT_CATEGORY_ID, variables: [{ name: 'a', type: 'number', value: '1' }], tags: [] });
		assert.ok(H.validateState(s).some((x) => x.includes('non-text')));
	});
	check('Host validateState rejects dangling categoryId and duplicate ids', () => {
		const s = H.defaultState();
		s.prompts.push({ id: 'p', title: 'x', content: 'y', categoryId: 'ghost', variables: [], tags: [] });
		assert.ok(H.validateState(s).some((x) => x.includes('dangling')));
		const t = H.defaultState();
		t.prompts.push({ id: 'p', title: 'x', content: 'y', categoryId: H.QP_DEFAULT_CATEGORY_ID, variables: [], tags: [] });
		t.prompts.push({ id: 'p', title: 'x', content: 'y', categoryId: H.QP_DEFAULT_CATEGORY_ID, variables: [], tags: [] });
		assert.ok(H.validateState(t).some((x) => x.includes('duplicate')));
	});
	await checkAsync('Host saveState writes an atomic JSON file + .bak on second write', async () => {
		const s = H.defaultState();
		await H.saveState(s);
		const f = path.join(tmpHome, 'storages', 'quickprompt.json');
		assert.equal(fs.existsSync(f), true);
		assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).prompts.length, 0);
		s.prompts.push({ id: 'p1', title: 'a', content: 'b', categoryId: H.QP_DEFAULT_CATEGORY_ID, variables: [], tags: [] });
		await H.saveState(s);
		assert.equal(fs.existsSync(f + '.bak'), true);
		assert.equal(JSON.parse(fs.readFileSync(f, 'utf8')).prompts.length, 1);
	});
	await checkAsync('Host saveState refuses invalid state', async () => {
		await assert.rejects(() => H.saveState({ schemaVersion: 1, categories: [], prompts: [], tasks: [] }));
	});

	let route = null;
	const ctx = {
		webServer: { register: (x) => { route = x; return () => {}; } },
		effect: (fn) => fn()
	};
	HI.apply(ctx);
	check('Host registers one prefix route at /_dsh/quickprompt', () => {
		assert.ok(route);
		assert.equal(route.kind, 'prefix');
		assert.equal(route.path, '/_dsh/quickprompt');
		assert.equal(typeof route.handler, 'function');
	});

	function req(method, url, headers, body) {
		return {
			method, url, headers: headers || { host: '127.0.0.1:9877' },
			async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(body, 'utf8'); }
		};
	}
	function res() { return { statusCode: 0, body: '', writeHead() {}, end(s) { this.body = s; } }; }
	async function call(method, url, headers, body) {
		const rr = res();
		await route.handler(req(method, url, headers, body), rr);
		return { status: rr.statusCode, json: JSON.parse(rr.body) };
	}

	await checkAsync('GET /state returns the authoritative snapshot', async () => {
		const a = await call('GET', '/_dsh/quickprompt/state');
		assert.equal(a.status, 200);
		assert.equal(a.json.ok, true);
		assert.equal(a.json.value.prompts.length, 1);
	});
	await checkAsync('POST /state validates then persists', async () => {
		const s = H.defaultState();
		s.tasks.push({ id: 't1', title: 'task', color: 'brand', dueTime: '',
			rule: { kind: 'weekly', interval: 1, weekdays: [1, 2], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay', startDate: '2026-01-05', endDate: null },
			exceptions: [], completions: [], createdAt: 0, deletedAt: null });
		const a = await call('POST', '/_dsh/quickprompt/state', null, JSON.stringify({ state: s }));
		assert.equal(a.json.ok, true);
		const b = await call('GET', '/_dsh/quickprompt/state');
		assert.equal(b.json.value.tasks.length, 1);
	});
	await checkAsync('GET /export returns a versioned backup payload', async () => {
		const a = await call('GET', '/_dsh/quickprompt/export');
		assert.equal(a.json.app, 'quickprompt');
		assert.equal(a.json.schemaVersion, 1);
		assert.ok(Array.isArray(a.json.data.prompts));
	});
	await checkAsync('POST /import validates and merges (existing ids preserved)', async () => {
		const payload = {
			app: 'quickprompt', schemaVersion: 1, exportedAt: 1,
			data: { categories: [], prompts: [{ id: 'fresh', title: 'new', content: 'c', categoryId: H.QP_DEFAULT_CATEGORY_ID, variables: [], tags: [] }], tasks: [], prefs: {} }
		};
		const a = await call('POST', '/_dsh/quickprompt/import', null, JSON.stringify({ mode: 'merge', payload }));
		assert.equal(a.json.ok, true);
		const b = await call('GET', '/_dsh/quickprompt/state');
		assert.ok(b.json.value.prompts.some((p) => p.id === 'fresh'));
	});
	await checkAsync('POST /import rejects an incompatible payload', async () => {
		const a = await call('POST', '/_dsh/quickprompt/import', null, JSON.stringify({ mode: 'merge', payload: { app: 'other', schemaVersion: 1, data: {} } }));
		assert.equal(a.status, 400);
	});
	await checkAsync('same-origin fence rejects cross-site / non-loopback requests', async () => {
		const a = await call('GET', '/_dsh/quickprompt/state', { host: 'evil.example.com' });
		assert.equal(a.status, 403);
		const b = await call('GET', '/_dsh/quickprompt/state', { host: '127.0.0.1:9877', 'sec-fetch-site': 'cross-site' });
		assert.equal(b.status, 403);
	});
	await checkAsync('unknown endpoint returns 404', async () => {
		const a = await call('GET', '/_dsh/quickprompt/nope');
		assert.equal(a.status, 404);
	});

	/* ------------------------------------------------------------------ */
	section('7. Client ModuleLoader simulation');
	function simulate(fetchImpl, fireImmediately) {
		const registered = [];
		const declarations = [];
		const winConsole = { info() {}, log() {}, warn() {}, error() {} };
		const win = { console: winConsole, addEventListener() {}, removeEventListener() {} };
		const react = {
			createElement: (type, props, ...children) => ({ type, props, children }),
			useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
			useEffect: () => {},
			useRef: () => ({ current: null })
		};
		let exported = null;
		const sb = {
			window: win, console: winConsole,
			document: { head: { appendChild() {} }, getElementById: () => null, createElement: () => ({ style: {} }), body: { appendChild() {}, removeChild() {} } },
			navigator: { clipboard: null },
			fetch: fetchImpl,
			setTimeout, clearTimeout, Promise, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Error, Symbol,
			URL, Buffer, ResizeObserver: undefined,
			__ModuleLoader__: {
				load(reg) {
					const req = (name) => { if (name === 'react') return react; throw new Error('unknown seed module ' + name); };
					exported = reg.factory(req);
					return exported;
				}
			},
			slots: {
				inject(key, cb) {
					const row = { key, cb, dispose: undefined };
					declarations.push(row);
					if (fireImmediately) row.dispose = cb();
					return () => { if (row.dispose) row.dispose(); };
				},
				register(options, Component) {
					registered.push({ options, Component });
					return () => {};
				}
			}
		};
		sb.globalThis = sb;
		win.__ModuleLoader__ = sb.__ModuleLoader__;
		vm.createContext(sb);
		vm.runInContext(clientSrc, sb, { filename: 'lib/client.js' });
		const diag = win.__DSH_QUICKPROMPT__;
		const pluginCtx = { slots: sb.slots };
		exported.apply(pluginCtx);
		return {
			sb, win, diag, exported, registered, declarations,
			fire() {
				for (const row of declarations) if (row.dispose === undefined) row.dispose = row.cb();
				return declarations.length;
			},
			store: () => exported.__test__.qpCreateStore()
		};
	}
	const okFetch = (url, init) => Promise.resolve({
		ok: true, status: 200,
		json: () => Promise.resolve(init && init.method === 'POST' ? { ok: true, value: {} } : { ok: true, value: C.qpDefaultState() })
	});
	const A = simulate(okFetch, true);
	check('beacon records load + apply', () => {
		assert.equal(A.diag.loaded, true);
		assert.equal(A.diag.applied, true);
		assert.deepEqual(Array.from(A.diag.errors), []);
	});
	check('plugin object declares inject:["slots"] statically', () => {
		assert.ok(Array.isArray(A.exported.inject));
		assert.deepEqual(Array.from(A.exported.inject), ['slots']);
		assert.equal(A.exported.name, 'quickprompt');
		assert.equal(typeof A.exported.apply, 'function');
	});
	check('three slots armed via slots.inject (no direct register)', () => {
		assert.deepEqual(Array.from(A.diag.injections), ['sidebar.panellist', 'main', 'shell.overlay']);
		assert.equal(A.registered.length, 3);
	});
	check('sidebar.panellist options match the official example', () => {
		const o = A.registered[0].options;
		assert.equal(o.name, 'sidebar.panellist');
		assert.equal(o.id, 'quickprompt');
		assert.equal(o.order, 100);
		assert.equal(o.label, 'QuickPrompt');
		assert.equal('priority' in o, false);
	});
	check('main key equals the sidebar id and is NOT conversation', () => {
		const o = A.registered[1].options;
		assert.deepEqual(Object.keys(o).sort(), ['key', 'name']);
		assert.equal(o.key, 'quickprompt');
		assert.equal(o.name, 'main');
	});
	check('shell.overlay uses a fresh additive id', () => {
		const o = A.registered[2].options;
		assert.equal(o.name, 'shell.overlay');
		assert.equal(o.id, 'quickprompt-palette');
		assert.notEqual(o.id, 'quickprompt');
	});
	check('all three seats marked registered after owner declaration', () =>
		assert.deepEqual({ ...A.diag.registered }, { sidebar: true, main: true, palette: true }));
	check('sidebar icon and main panel components construct without ctx', () => {
		const icon = A.registered[0].Component({ size: 18, active: true });
		assert.ok(icon && icon.type === 'span');
		assert.equal(icon.props.title, 'QuickPrompt');
		const page = A.registered[1].Component();
		assert.ok(page && page.type === A.exported.__test__.MainPanel);
		assert.ok(page.props.store);
		assert.equal('ctx' in page.props, false);
	});
	check('command palette is inert (null) until explicitly opened', () => {
		const s = A.store();
		assert.equal(A.exported.__test__.CommandPalette({ store: s }), null);
		s.setPaletteOpen(true);
		assert.ok(A.exported.__test__.CommandPalette({ store: s }));
	});
	const B = simulate(okFetch, false);
	check('timing B: undeclared slots do NOT register early', () => {
		assert.deepEqual(Array.from(B.diag.injections), ['sidebar.panellist', 'main', 'shell.overlay']);
		assert.equal(B.registered.length, 0);
		assert.deepEqual({ ...B.diag.registered }, { sidebar: false, main: false, palette: false });
	});
	check('timing B: declaration epoch registers exactly three seats', () => {
		assert.equal(B.fire(), 3);
		assert.equal(B.registered.length, 3);
		assert.deepEqual({ ...B.diag.registered }, { sidebar: true, main: true, palette: true });
		assert.deepEqual(Array.from(B.diag.errors), []);
	});

	/* ------------------------------------------------------------------ */
	section('7B. Hook-order stability (white-screen regression)');

	/* Stateful React stub: hook state lives in slots indexed by call order,
	 * exactly like React's fiber. Adding / removing a hook between renders is
	 * what makes React throw "Rendered more hooks than during the previous
	 * render" and unmount the whole panel. The stateless stub in §7 cannot
	 * detect this class of bug, which is why the 67-check suite missed it. */
	function hookRuntime(src) {
		const slots = [];
		let idx = 0, seq = [];
		const winConsole = { info() {}, log() {}, warn() {}, error() {} };
		const win = { console: winConsole, addEventListener() {}, removeEventListener() {} };
		const react = {
			createElement: (type, props, ...children) => ({ type, props, children }),
			useState(init) {
				const i = idx++; seq.push('useState');
				if (!(i in slots)) slots[i] = typeof init === 'function' ? init() : init;
				return [slots[i], (v) => { slots[i] = typeof v === 'function' ? v(slots[i]) : v; }];
			},
			useEffect() { seq.push('useEffect'); },
			useRef(init) {
				const i = idx++; seq.push('useRef');
				if (!(i in slots)) slots[i] = { current: typeof init === 'function' ? init() : init };
				return slots[i];
			}
		};
		let exported = null;
		const sb = {
			window: win, console: winConsole,
			document: { head: { appendChild() {} }, getElementById: () => null,
				createElement: () => ({ style: {} }), body: { appendChild() {}, removeChild() {} } },
			navigator: { clipboard: null }, fetch: okFetch,
			setTimeout, clearTimeout, Promise, Date, Math, JSON, Object, Array, String,
			Number, Boolean, RegExp, Error, Symbol, URL, Buffer, ResizeObserver: undefined,
			__ModuleLoader__: {
				load(reg) {
					const req = (n) => { if (n === 'react') return react; throw new Error('unknown seed ' + n); };
					exported = reg.factory(req);
					return exported;
				}
			},
			slots: { inject() { return () => {}; }, register() { return () => {}; } }
		};
		sb.globalThis = sb;
		win.__ModuleLoader__ = sb.__ModuleLoader__;
		vm.createContext(sb);
		vm.runInContext(src || clientSrc, sb, { filename: 'lib/client.js' });
		exported.apply({ slots: sb.slots });
		return {
			exported,
			reset() { slots.length = 0; idx = 0; seq = []; },
			render(fn, props) { idx = 0; seq = []; const tree = fn(props); return { tree, seq: seq.slice() }; },
			/* qpCopy prefers navigator.clipboard; inside this sandbox it is null,
			 * so every copy falls through to execCommand (absent) and fails. Give
			 * tests a stub that records the text and resolves like the real API. */
			stubClipboard(record) {
				sb.navigator.clipboard = record === null ? null : {
					writeText(text) { record.push(text); return Promise.resolve(); }
				};
			}
		};
	}
	function walk(node, visit) {
		if (!node || typeof node !== 'object') return;
		if (Array.isArray(node)) { node.forEach((n) => walk(n, visit)); return; }
		visit(node);
		if (node.children) node.children.forEach((n) => walk(n, visit));
		if (node.props && node.props.children) walk(node.props.children, visit);
	}
	function textOf(node) {
		let s = '';
		walk(node, (n) => {
			(n.children || []).forEach((c) => { if (typeof c === 'string') s += c; });
		});
		return s;
	}
	function click(root, label) {
		let hit = null;
		walk(root, (n) => { if (!hit && n.type === 'button' && textOf(n) === label) hit = n; });
		assert.ok(hit, 'button not found: ' + label);
		assert.equal(typeof hit.props.onClick, 'function', 'no onClick on ' + label);
		hit.props.onClick({ stopPropagation() {} });
	}

	const HR = hookRuntime();
	const HT = HR.exported.__test__;
	const hookState = C.qpDefaultState();
	let paletteOpen = false;
	const fakeStore = {
		getState: () => hookState,
		getStatus: () => ({ loaded: true, saving: false, readOnly: false, lastSavedAt: 0, error: null }),
		subscribe: () => () => {},
		update: (fn) => { fn(hookState); },
		setNavigate: () => {},
		getPaletteOpen: () => paletteOpen,
		setPaletteOpen: (v) => { paletteOpen = !!v; },
		load: () => Promise.resolve()
	};
	const formProps = { store: fakeStore, onDone() {}, onCancel() {} };
	let baseSeq = [], lastTree = null;

	check('QpTextarea owns useRef + useEffect as a standalone component', () => {
		HR.reset();
		const q1 = HR.render(HT.QpTextarea, { value: 'a', onChange() {}, opts: {} });
		assert.deepEqual(q1.seq, ['useRef', 'useEffect']);
		const q2 = HR.render(HT.QpTextarea, { value: 'a\nb', onChange() {}, opts: {} });
		assert.deepEqual(q2.seq, q1.seq);
	});
	check('PromptForm: initial render establishes the hook sequence', () => {
		HR.reset();
		const r = HR.render(HT.PromptForm, formProps);
		baseSeq = r.seq; lastTree = r.tree;
		assert.ok(baseSeq.length >= 9, 'unexpectedly few hooks: ' + baseSeq.length);
		assert.ok(r.tree);
	});
	check('PromptForm: variable editor is always visible (no enable chips)', () => {
		const r = HR.render(HT.PromptForm, formProps);
		lastTree = r.tree;
		assert.deepEqual(r.seq, baseSeq);
		let found = false;
		walk(r.tree, (n) => { if (n.type === 'button' && textOf(n) === '添加变量') found = true; });
		assert.ok(found, 'add-variable button must be present without any toggle');
	});
	check('PromptForm: Add variable does NOT change hook order (white-screen regression)', () => {
		click(lastTree, '添加变量');
		const r = HR.render(HT.PromptForm, formProps);
		lastTree = r.tree;
		assert.deepEqual(r.seq, baseSeq);
		assert.ok(r.tree);
	});
	check('PromptForm: adding a 2nd and 3rd variable keeps hook order', () => {
		click(lastTree, '添加变量');
		const r2 = HR.render(HT.PromptForm, formProps);
		assert.deepEqual(r2.seq, baseSeq);
		click(r2.tree, '添加变量');
		const r3 = HR.render(HT.PromptForm, formProps);
		assert.deepEqual(r3.seq, baseSeq);
		lastTree = r3.tree;
	});
	check('PromptForm: editing a variable name keeps the row mounted (focus-loss regression)', () => {
		/* A name-based React key changes on every keystroke, so React swaps the
		 * row subtree and the focused <input> is destroyed mid-typing. The key
		 * must therefore be positional ('var-<i>'). */
		const prevPrompts = hookState.prompts;
		hookState.prompts = [{
			id: 'pf-focus', title: 'T', description: '', content: 'hi {{a}}',
			categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: [], favorite: false, pinned: false,
			variables: [{ name: 'a', type: 'text', value: '', defaultValue: '', required: false, description: '' }],
			createdAt: 1, updatedAt: 1, deletedAt: null
		}];
		const props = { store: fakeStore, promptId: 'pf-focus', onDone() {}, onCancel() {} };
		const rowKeys = (tree) => {
			const out = [];
			walk(tree, (n) => {
				if (n.props && typeof n.props.key === 'string' && n.props.key.indexOf('var-') === 0) out.push(n.props.key);
			});
			return out;
		};
		const nameInput = (tree) => {
			let hit = null;
			walk(tree, (n) => { if (!hit && n.type === 'input' && n.props && n.props.placeholder === '变量名') hit = n; });
			return hit;
		};
		HR.reset();
		const r1 = HR.render(HT.PromptForm, props);
		assert.deepEqual(rowKeys(r1.tree), ['var-0'], 'variable row must be keyed by position');
		const inp = nameInput(r1.tree);
		assert.ok(inp, 'variable-name input not found');
		/* Type one character: state updates, same key must come back. */
		inp.props.onChange({ target: { value: 'ab' } });
		const r2 = HR.render(HT.PromptForm, props);
		assert.deepEqual(rowKeys(r2.tree), ['var-0'], 'key must not change when the name changes');
		assert.equal(nameInput(r2.tree).props.value, 'ab', 'controlled input shows the typed value');
		/* Same rule applies to the detail panel's variable list. */
		HR.reset();
		const d = HR.render(HT.PromptDetail, { store: fakeStore, promptId: 'pf-focus', onBack() {}, onEdit() {}, onDelete() {}, onToast() {} });
		assert.deepEqual(rowKeys(d.tree), ['var-0'], 'detail rows are positional too');
		hookState.prompts = prevPrompts;
	});
	check('template editor is single-layer: plain text, caret on real glyphs', () => {
		const value = '\u4f60\u597d {{name}}\uff0c\u5171 {{n}} \u9879';
		const collect = (tree) => {
			const spans = [], areas = [], backs = [], mirrors = [];
			walk(tree, (n) => {
				const cls = n.props && n.props.className;
				if (typeof cls === 'string' && cls.indexOf('qp-ph') === 0) spans.push(textOf(n));
				if (n.type === 'textarea') areas.push(n);
				if (n.props && n.props['data-qp-role'] === 'highlight') backs.push(n);
				if (n.props && n.props['data-qp-role'] === 'mirror') mirrors.push(n);
			});
			return { spans, areas, backs, mirrors };
		};
		HR.reset();
		const r1 = HR.render(HT.QpTemplateEditor, {
			value, onChange() {}, placeholder: 'p', opts: {}
		});
		const s1 = collect(r1.tree);
		/* The whole point of this build: NO coloured twin layer may exist, because a
		 * backdrop under a transparent textarea can never keep the caret and the
		 * glyphs pixel-identical (reported as "the caret is always half a character
		 * to the left"). The editor renders plain text instead. */
		assert.deepEqual(s1.spans, [], 'no placeholder spans inside the editor');
		assert.deepEqual(s1.backs, [], 'no highlight backdrop layer anywhere');
		assert.equal(s1.areas.length, 1, 'exactly one textarea');
		assert.equal(s1.mirrors.length, 1, 'the invisible caret mirror is the only helper layer');
		assert.equal(s1.mirrors[0].props.style.visibility, 'hidden', 'the mirror must never be visible');
		assert.equal(s1.areas[0].props.style.color, 'var(--dsw-alias-label-primary)',
			'textarea text must be visible: the caret is drawn on real glyphs');
		assert.equal(s1.areas[0].props.style.caretColor, 'var(--dsw-alias-label-primary)');
		assert.equal(s1.areas[0].props.value, value, 'plain text is rendered as-is');

		/* IME: text never changes colour, so composing is always readable. */
		s1.areas[0].props.onCompositionStart();
		const s2 = collect(HR.render(HT.QpTemplateEditor, { value, onChange() {}, placeholder: 'p', opts: {} }).tree);
		assert.equal(s2.areas[0].props.style.color, 'var(--dsw-alias-label-primary)', 'text stays visible during composition');
		s2.areas[0].props.onCompositionEnd({ target: { value, selectionStart: value.length } });
		const s3 = collect(HR.render(HT.QpTemplateEditor, { value, onChange() {}, placeholder: 'p', opts: {} }).tree);
		assert.equal(s3.areas[0].props.style.color, 'var(--dsw-alias-label-primary)', 'text stays visible after composition');

		/* The detail view is read-only, has no caret, and still shows red. */
		const prevPrompts = hookState.prompts;
		hookState.prompts = [{
			id: 'pf-editor', title: 'T', description: '', content: value,
			categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: [], favorite: false, pinned: false,
			variables: [{ name: 'name', type: 'text', value: '', defaultValue: '', required: false, description: '' }],
			createdAt: 1, updatedAt: 1, deletedAt: null
		}];
		HR.reset();
		const f = HR.render(HT.PromptForm, { store: fakeStore, promptId: 'pf-editor', onDone() {}, onCancel() {} });
		let usesEditor = false;
		walk(f.tree, (n) => { if (n.type === HT.QpTemplateEditor) usesEditor = true; });
		assert.ok(usesEditor, 'PromptForm must use QpTemplateEditor for \u539f\u59cb\u6a21\u677f');

		HR.reset();
		const detail = HR.render(HT.PromptDetail, { store: fakeStore, promptId: 'pf-editor', onEdit() {}, onDelete() {} });
		const d = collect(detail.tree);
		assert.deepEqual(d.spans, ['{{name}}', '{{n}}'],
			'the read-only detail view still renders coloured placeholders');
		hookState.prompts = prevPrompts;
	});

	check('qpRenameVariableOccurrences: exact token, never a substring', () => {
		const r = C.qpRenameVariableOccurrences('x {{a}} y {{a}}', 'a', 'b');
		assert.equal(r.content, 'x {{b}} y {{b}}');
		assert.equal(r.count, 2);
		/* {{ab}} must survive a rename of a — a naive substring replace corrupts it. */
		const r2 = C.qpRenameVariableOccurrences('{{ab}} {{a}}', 'a', 'name');
		assert.equal(r2.content, '{{ab}} {{name}}');
		assert.equal(r2.count, 1);
		/* No-ops: empty target (mid-edit), unchanged name, missing occurrences.
		 * Field-by-field because the helper runs inside the VM realm. */
		const noTarget = C.qpRenameVariableOccurrences('{{a}}', 'a', '');
		assert.equal(noTarget.content, '{{a}}');
		assert.equal(noTarget.count, 0);
		const sameName = C.qpRenameVariableOccurrences('{{a}}', 'a', 'a');
		assert.equal(sameName.content, '{{a}}');
		assert.equal(sameName.count, 0);
		assert.equal(C.qpRenameVariableOccurrences('no vars', 'a', 'b').count, 0);
		/* Newlines and surrounding whitespace are preserved verbatim. */
		const r3 = C.qpRenameVariableOccurrences('line1\n  {{a}}  \nline3', 'a', 'b');
		assert.equal(r3.content, 'line1\n  {{b}}  \nline3');
	});

	check('PromptForm: renaming a variable rewrites the template immediately', () => {
		const prevPrompts = hookState.prompts;
		hookState.prompts = [{
			id: 'pf-rename', title: 'T', description: '', content: '你好 {{a}}，还有 {{ab}} 和 {{a}}',
			categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: [], favorite: false, pinned: false,
			variables: [{ name: 'a', type: 'text', value: '', defaultValue: '', required: false, description: '' }],
			createdAt: 1, updatedAt: 1, deletedAt: null
		}];
		const props = { store: fakeStore, promptId: 'pf-rename', onDone() {}, onCancel() {} };
		const findNameInput = (tree) => {
			let hit = null;
			walk(tree, (n) => { if (!hit && n.type === 'input' && n.props && n.props.placeholder === '变量名') hit = n; });
			return hit;
		};
		const templateValue = (tree) => {
			let v = null;
			walk(tree, (n) => { if (n.type === HT.QpTemplateEditor) v = n.props.value; });
			return v;
		};
		HR.reset();
		const r1 = HR.render(HT.PromptForm, props);
		assert.equal(templateValue(r1.tree), '你好 {{a}}，还有 {{ab}} 和 {{a}}');
		/* One keystroke: a -> ab is exactly the dangerous case ({{ab}} exists). */
		findNameInput(r1.tree).props.onChange({ target: { value: 'ab' } });
		const r2 = HR.render(HT.PromptForm, props);
		assert.equal(templateValue(r2.tree), '你好 {{ab}}，还有 {{ab}} 和 {{ab}}',
			'both {{a}} occurrences follow the new name');
		let noticeText = '';
		walk(r2.tree, (n) => { (n.children || []).forEach((c) => { if (typeof c === 'string') noticeText += c; }); });
		assert.ok(noticeText.indexOf('已同步模板中 2 处') >= 0, 'user is told how many occurrences were rewritten');

		/* Clearing the name must NOT rewrite the template to {{}} */
		const r3 = HR.render(HT.PromptForm, props);
		findNameInput(r3.tree).props.onChange({ target: { value: '' } });
		const r4 = HR.render(HT.PromptForm, props);
		assert.equal(templateValue(r4.tree), '你好 {{ab}}，还有 {{ab}} 和 {{ab}}', 'empty name leaves the template alone');
		hookState.prompts = prevPrompts;
	});
	check('qpRemoveVariableOccurrences: exact token, no collateral damage', () => {
		const r = C.qpRemoveVariableOccurrences('a {{x}} b {{x}}', 'x');
		assert.equal(r.content, 'a  b ');
		assert.equal(r.count, 2);
		/* {{xy}} must survive deleting x. */
		const r2 = C.qpRemoveVariableOccurrences('{{xy}} {{x}}', 'x');
		assert.equal(r2.content, '{{xy}} ');
		assert.equal(r2.count, 1);
		assert.equal(C.qpRemoveVariableOccurrences('{{x}}', '').count, 0);
		assert.equal(C.qpRemoveVariableOccurrences('plain text', 'x').count, 0);
		/* Newlines / spacing around the token are left exactly as they were. */
		assert.equal(C.qpRemoveVariableOccurrences('l1\n  {{x}}  \nl3', 'x').content, 'l1\n    \nl3');
	});

	check('PromptForm: deleting a variable also removes its {{placeholders}}', () => {
		const prevPrompts = hookState.prompts;
		hookState.prompts = [{
			id: 'pf-del', title: 'T', description: '', content: 'A {{a}} B {{ab}} C {{a}}',
			categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: [], favorite: false, pinned: false,
			variables: [
				{ name: 'a', type: 'text', value: '', defaultValue: '', required: false, description: '' },
				{ name: 'ab', type: 'text', value: '', defaultValue: '', required: false, description: '' }
			],
			createdAt: 1, updatedAt: 1, deletedAt: null
		}];
		const props = { store: fakeStore, promptId: 'pf-del', onDone() {}, onCancel() {} };
		const deleteButtons = (tree) => {
			const out = [];
			walk(tree, (n) => {
				if (n.type === 'button' && n.props && typeof n.props.title === 'string' &&
					n.props.title.indexOf('删除变量') === 0) out.push(n);
			});
			return out;
		};
		const templateValue = (tree) => {
			let v = null;
			walk(tree, (n) => { if (n.type === HT.QpTemplateEditor) v = n.props.value; });
			return v;
		};
		const nameValues = (tree) => {
			const out = [];
			walk(tree, (n) => {
				if (n.type === 'input' && n.props && n.props.placeholder === '变量名') out.push(n.props.value);
			});
			return out;
		};
		HR.reset();
		const r1 = HR.render(HT.PromptForm, props);
		assert.equal(deleteButtons(r1.tree).length, 2, 'one delete button per variable');
		/* Delete the first variable (a) — its two references must go, {{ab}} stays. */
		deleteButtons(r1.tree)[0].props.onClick({ stopPropagation() {} });
		const r2 = HR.render(HT.PromptForm, props);
		assert.equal(templateValue(r2.tree), 'A  B {{ab}} C ',
			'both {{a}} occurrences removed and {{ab}} untouched');
		assert.deepEqual(nameValues(r2.tree), ['ab'], 'only the other variable remains');
		let noticeText = '';
		walk(r2.tree, (n) => { (n.children || []).forEach((c) => { if (typeof c === 'string') noticeText += c; }); });
		assert.ok(noticeText.indexOf('已从模板中删除 2 处 {{a}}') >= 0, 'user is told what was removed');
		hookState.prompts = prevPrompts;
	});

	check('PromptDetail: deleting a variable patches the template too', () => {
		const prevPrompts = hookState.prompts;
		hookState.prompts = [{
			id: 'pd-del', title: 'T', description: '', content: 'x {{a}} y {{ab}}',
			categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: [], favorite: false, pinned: false,
			variables: [
				{ name: 'a', type: 'text', value: '', defaultValue: '', required: false, description: '' },
				{ name: 'ab', type: 'text', value: '', defaultValue: '', required: false, description: '' }
			],
			createdAt: 1, updatedAt: 1, deletedAt: null
		}];
		HR.reset();
		const tree = HR.render(HT.PromptDetail, {
			store: fakeStore, promptId: 'pd-del', onBack() {}, onEdit() {}, onDelete() {}, onToast() {}
		}).tree;
		const btns = [];
		walk(tree, (n) => {
			if (n.type === 'button' && n.props && typeof n.props.title === 'string' &&
				n.props.title.indexOf('删除变量') === 0) btns.push(n);
		});
		assert.equal(btns.length, 2);
		btns[0].props.onClick({ stopPropagation() {} });
		const saved = hookState.prompts[0];
		assert.equal(saved.content, 'x  y {{ab}}', 'detail delete rewrites stored content');
		assert.equal(saved.variables.length, 1);
		assert.equal(saved.variables[0].name, 'ab');
		hookState.prompts = prevPrompts;
	});
	/* Must be awaited: an un-awaited async body yields at its first await, and the
	 * later store tests then swap hookState out from under it. */
	await checkAsync('PromptDetail: both copy buttons clear the variable inputs, keep defaults', async () => {
		const prev = hookState.prompts;
		hookState.prompts = [{
			id: 'pd-clear', title: 'T', description: '', content: 'hi {{a}} {{b}}',
			categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: [], favorite: false, pinned: false,
			variables: [
				{ name: 'a', type: 'text', value: 'AAA', defaultValue: 'Adef', required: false, description: '' },
				{ name: 'b', type: 'text', value: '', defaultValue: 'Bdef', required: false, description: '' }
			],
			createdAt: 1, updatedAt: 1, deletedAt: null
		}];
		const copied = [];
		HR.stubClipboard(copied);
		HR.reset();
		const props = { store: fakeStore, promptId: 'pd-clear', onEdit() {}, onDelete() {} };

		/* 复制变量内容: the text is computed from the LIVE values, then the
		 * fields are cleared, so the next copy starts from empty inputs. */
		click(HR.render(HT.PromptDetail, props).tree, '复制变量内容');
		await Promise.resolve(); await Promise.resolve();
		assert.equal(copied[0], 'hi AAA Bdef', 'copy used the value typed in the field');
		const after = hookState.prompts[0].variables;
		assert.equal(after[0].value, '', 'live input must be cleared after copying');
		assert.equal(after[1].value, '');
		assert.equal(after[0].defaultValue, 'Adef', 'default must survive so repeats still produce text');
		assert.equal(after[1].defaultValue, 'Bdef');

		const r2 = HR.render(HT.PromptDetail, props);
		assert.ok(textOf(r2.tree).indexOf('变量值已清空') >= 0,
			'the toast must say the inputs were cleared, not silently drop them');

		/* 复制原始模板 clears too; with nothing left to clear the toast is plain. */
		click(r2.tree, '复制原始模板');
		await Promise.resolve(); await Promise.resolve();
		assert.equal(copied[1], 'hi Adef Bdef', 'original-template copy uses persisted defaults');
		const r3 = HR.render(HT.PromptDetail, props);
		const toastNow = textOf(r3.tree);
		assert.ok(toastNow.indexOf('已复制原始模板') >= 0, 'copy-original toast missing');
		assert.equal(toastNow.indexOf('变量值已清空'), -1,
			'no clear notice when there was nothing to clear');
		assert.equal(hookState.prompts[0].variables[0].value, '', 'still empty');

		HR.stubClipboard(null);
		hookState.prompts = prev;
	});
	check('qpAutocompleteContext: half + full width trigger, closed tokens rejected', () => {
		const half = C.qpAutocompleteContext('hi {{na', 7);
		assert.equal(half.start, 3);
		assert.equal(half.query, 'na');
		assert.equal(half.caret, 7);
		const wide = C.qpAutocompleteContext('hi ｛｛na', 7);
		assert.equal(wide.start, 3, 'full-width braces trigger too');
		assert.equal(wide.query, 'na');
		assert.equal(C.qpAutocompleteContext('{{name}}', 8), null, 'closed token must not re-open');
		assert.equal(C.qpAutocompleteContext('{{\na', 4), null, 'newline ends the trigger');
		assert.equal(C.qpAutocompleteContext('{{a b', 5), null, 'whitespace ends the trigger');
		assert.equal(C.qpAutocompleteContext('hello', 5), null);
		assert.equal(C.qpAutocompleteContext('{{' + 'a'.repeat(61), 63), null, 'runaway length is ignored');
	});

	check('qpApplyVariableInsert normalises to half-width and reports the caret', () => {
		const ctx = C.qpAutocompleteContext('x {{na', 6);
		const r = C.qpApplyVariableInsert('x {{na', 6, ctx, 'name');
		assert.equal(r.content, 'x {{name}}');
		assert.equal(r.caret, 10);
		/* Full-width opener is replaced by the canonical {{name}} grammar. */
		const wctx = C.qpAutocompleteContext('x ｛｛na', 6);
		assert.equal(C.qpApplyVariableInsert('x ｛｛na', 6, wctx, 'name').content, 'x {{name}}');
		/* Empty name is a no-op. */
		assert.equal(C.qpApplyVariableInsert('a {{b', 5, ctx, '  ').content, 'a {{b');
	});

	check('qpVariableMatches filters by contains and offers create only when new', () => {
		const vars = [{ name: 'name' }, { name: 'count' }];
		const rows = C.qpVariableMatches(vars, 'na', 8);
		assert.equal(rows.length, 2, 'one match + one create row');
		assert.equal(rows[0].name, 'name');
		assert.equal(rows[0].create, false);
		assert.equal(rows[1].name, 'na');
		assert.equal(rows[1].create, true);
		/* Exact match suppresses the create row. */
		const exact = C.qpVariableMatches(vars, 'name', 8);
		assert.equal(exact.length, 1);
		assert.equal(exact[0].create, false);
		/* Empty query lists existing variables only. */
		const all = C.qpVariableMatches(vars, '', 8);
		assert.equal(all.length, 2);
		assert.ok(all.every((r) => r.create === false));
	});

	check('QpTemplateEditor: "{{" opens a caret popup, Enter inserts, Esc closes', () => {
		let value = '';
		const created = [];
		const render = () => HR.render(HT.QpTemplateEditor, {
			value, onChange: (v) => { value = v; }, placeholder: '', opts: {},
			variables: [{ name: 'name' }, { name: 'count' }],
			onCreateVariable: (n) => { created.push(n); }
		});
		const popup = (tree) => {
			let box = null;
			walk(tree, (n) => { if (n.props && n.props.role === 'listbox') box = n; });
			return box;
		};
		const options = (tree) => {
			const out = [];
			walk(tree, (n) => { if (n.props && n.props.role === 'option') out.push(textOf(n)); });
			return out;
		};
		const area = (tree) => {
			let ta = null;
			walk(tree, (n) => { if (n.type === 'textarea') ta = n; });
			return ta;
		};
		const key = (tree, k) => area(tree).props.onKeyDown({
			key: k, target: { selectionStart: value.length },
			preventDefault() {}, stopPropagation() {}
		});

		HR.reset();
		const typeInto = (tree, next) => area(tree).props.onChange({
			target: { value: next, selectionStart: next.length }
		});
		render();
		/* Typing is one character per event: the first brace does nothing, the
		 * second one opens the popup (a paste of "{{" deliberately does not). */
		typeInto(render().tree, '{');
		const rA = render();
		assert.equal(popup(rA.tree), null, 'a single brace must not open the popup');
		typeInto(rA.tree, '{{');
		const r1 = render();
		assert.ok(popup(r1.tree), 'popup must open on {{');
		assert.equal(options(r1.tree).length, 2, 'both variables listed');

		/* Typing narrows the list; an unknown name offers a create row. */
		typeInto(r1.tree, '{{c');
		typeInto(render().tree, '{{co');
		const r2 = render();
		assert.equal(options(r2.tree).length, 2, 'count + create co');
		assert.ok(textOf(popup(r2.tree)).indexOf('新建变量') >= 0);

		/* ArrowDown moves onto the create row, Enter accepts it. */
		key(r2.tree, 'ArrowDown');
		const r2b = render();
		key(r2b.tree, 'Enter');
		const r3 = render();
		assert.deepEqual(created, ['co'], 'unknown name becomes a real variable');
		assert.equal(value, '{{co}}');
		assert.equal(popup(r3.tree), null, 'popup closes after insert');

		/* Escape closes without inserting. */
		typeInto(r3.tree, '{{co}}{');
		typeInto(render().tree, '{{co}}{{');
		typeInto(render().tree, '{{co}}{{n');
		const r4 = render();
		assert.ok(popup(r4.tree), 'reopened on the second token');
		key(r4.tree, 'Escape');
		const r5 = render();
		assert.equal(popup(r5.tree), null, 'Esc closes the popup');
		assert.equal(value, '{{co}}{{n', 'Esc must not modify the text');
	});
	check('QpTemplateEditor: "{{" always reacts, even with zero variables', () => {
		/* Reported bug: on a brand-new prompt there are no variables yet, so the
		 * candidate list was empty and the code stayed silent — indistinguishable
		 * from a broken trigger. The popup must open and explain what to do. */
		let value = '';
		const created = [];
		const render = () => HR.render(HT.QpTemplateEditor, {
			value, onChange: (v) => { value = v; }, placeholder: '', opts: {},
			variables: [],
			onCreateVariable: (n) => { created.push(n); }
		});
		const popup = (tree) => {
			let box = null;
			walk(tree, (n) => { if (n.props && n.props.role === 'listbox') box = n; });
			return box;
		};
		const area = (tree) => {
			let ta = null;
			walk(tree, (n) => { if (n.type === 'textarea') ta = n; });
			return ta;
		};
		const typeInto = (tree, next) => area(tree).props.onChange({
			target: { value: next, selectionStart: next.length }
		});

		HR.reset();
		render();
		/* One event writing both braces (paste / IME commit) must also open. */
		area(render().tree).props.onChange({ target: { value: '{{', selectionStart: 2 } });
		const r1 = render();
		assert.ok(popup(r1.tree), 'popup must open for "{{" with an empty variable list');
		assert.ok(textOf(popup(r1.tree)).indexOf('输入变量名') >= 0, 'a hint row explains the next step');

		/* Typing a name turns the hint into a create row. */
		typeInto(r1.tree, '{{t');
		typeInto(render().tree, '{{ti');
		const r2 = render();
		const box = popup(r2.tree);
		assert.ok(box, 'popup stays open while typing a name');
		assert.ok(textOf(box).indexOf('{{ti}}') >= 0, 'create row mirrors the typed name');
		assert.ok(textOf(box).indexOf('新建变量') >= 0);

		area(r2.tree).props.onKeyDown({
			key: 'Enter', target: { selectionStart: value.length },
			preventDefault() {}, stopPropagation() {}
		});
		const r3 = render();
		assert.deepEqual(created, ['ti'], 'Enter creates the variable without confirmation');
		assert.equal(value, '{{ti}}');
		assert.equal(popup(r3.tree), null, 'popup closed after insert');
	});
	check('QpTemplateEditor: IME-composed "{{" opens the list after composition ends', () => {
		/* Reported bug: with a Chinese IME the braces arrive inside a composition
		 * event, so the change fires while `composing` is true. The old delta-based
		 * trigger skipped it and never re-checked — the list never opened. */
		let value = '';
		const render = () => HR.render(HT.QpTemplateEditor, {
			value, onChange: (v) => { value = v; }, placeholder: '', opts: {},
			variables: [{ name: 'name' }], onCreateVariable: () => {}
		});
		const popup = (tree) => {
			let box = null;
			walk(tree, (n) => { if (n.props && n.props.role === 'listbox') box = n; });
			return box;
		};
		const area = (tree) => {
			let ta = null;
			walk(tree, (n) => { if (n.type === 'textarea') ta = n; });
			return ta;
		};

		HR.reset();
		render();
		const ta0 = area(render().tree);
		ta0.props.onCompositionStart();
		ta0.props.onChange({ target: { value: '{{', selectionStart: 2 } });
		const r1 = render();
		assert.equal(popup(r1.tree), null, 'no popup while the IME is still composing');
		area(r1.tree).props.onCompositionEnd({ target: { value: '{{', selectionStart: 2 } });
		const r2 = render();
		assert.ok(popup(r2.tree), 'committing "{{" through the IME must open the list');
		assert.ok(textOf(popup(r2.tree)).indexOf('{{name}}') >= 0, 'existing variable is offered');

		/* A real paste must stay silent. */
		const ta2 = area(r2.tree);
		ta2.props.onPaste();
		ta2.props.onChange({ target: { value: 'text {{na', selectionStart: 9 } });
		const r3 = render();
		assert.equal(popup(r3.tree), null, 'pasting text with {{ must not pop the list');
	});
	/* ----------------------------------------------------------------------
	 * v0.2.28 regression batch: interaction details that users hit immediately.
	 * -------------------------------------------------------------------- */
	check('qpCaretGate: a scheduled caret never wins a race against typing', () => {
		assert.equal(C.qpCaretGate('{{name}}', 8, 8), 8, 'unchanged value applies the caret');
		assert.equal(C.qpCaretGate('{{name}}x', 8, 8), null, 'user typed in between -> drop');
		assert.equal(C.qpCaretGate('ab', 8, 8), null, 'shorter value -> drop');
		assert.equal(C.qpCaretGate('ab', undefined, 2), 2, 'no expectation -> apply as-is');
		assert.equal(C.qpCaretGate('ab', 2, -1), null, 'negative offset is invalid');
		assert.equal(C.qpCaretGate('ab', 2, null), null);
	});

	check('qpVariableMatches: case-insensitive, capped, create respects exact match', () => {
		const vars = [{ name: 'Name' }, { name: 'count' }];
		const lower = C.qpVariableMatches(vars, 'na', 8);
		assert.equal(lower[0].name, 'Name', 'match is case-insensitive');
		assert.equal(lower[1].create, true);
		/* "NAME" equals Name ignoring case -> no duplicate-create row. */
		const upper = C.qpVariableMatches(vars, 'NAME', 8);
		assert.equal(upper.length, 1);
		assert.equal(upper[0].create, false);
		/* Cap keeps the popup shallow. */
		const many = [];
		for (let i = 0; i < 12; i++) many.push({ name: 'v' + i });
		assert.equal(C.qpVariableMatches(many, 'v', 8).length, 8);
	});

	check('QpTemplateEditor: "}}" dismisses, Tab inserts, arrows wrap', () => {
		let value = '';
		const render = () => HR.render(HT.QpTemplateEditor, {
			value, onChange: (v) => { value = v; }, placeholder: '', opts: {},
			variables: [{ name: 'name' }, { name: 'count' }], onCreateVariable: () => {}
		});
		const popup = (tree) => {
			let box = null;
			walk(tree, (n) => { if (n.props && n.props.role === 'listbox') box = n; });
			return box;
		};
		const area = (tree) => {
			let ta = null;
			walk(tree, (n) => { if (n.type === 'textarea') ta = n; });
			return ta;
		};
		const typeInto = (tree, next) => area(tree).props.onChange({
			target: { value: next, selectionStart: next.length }
		});
		const press = (tree, key) => area(tree).props.onKeyDown({
			key, target: { selectionStart: value.length },
			preventDefault() {}, stopPropagation() {}
		});

		HR.reset();
		render();
		typeInto(render().tree, '{');
		typeInto(render().tree, '{{');
		assert.ok(popup(render().tree), 'open');
		/* Typing the closing braces must dismiss without inserting anything. */
		typeInto(render().tree, '{{n');
		typeInto(render().tree, '{{n}');
		typeInto(render().tree, '{{n}}');
		assert.equal(popup(render().tree), null, 'closing braces dismiss the list');
		assert.equal(value, '{{n}}');

		/* Reopen and insert with Tab; ArrowUp wraps to the last item. */
		typeInto(render().tree, '{{n}}{{');
		const r = render();
		assert.ok(popup(r.tree));
		press(r.tree, 'ArrowUp');
		const r2 = render();
		press(r2.tree, 'Tab');
		const r3 = render();
		assert.equal(value, '{{n}}{{count}}', 'ArrowUp wrapped to the last item, Tab inserted it');
		assert.equal(popup(r3.tree), null);
	});

	check('QpTemplateEditor: no-match query shows a hint instead of silence', () => {
		let value = '';
		const render = () => HR.render(HT.QpTemplateEditor, {
			value, onChange: (v) => { value = v; }, placeholder: '', opts: {},
			variables: [{ name: 'name' }], onCreateVariable: null
		});
		const area = (tree) => {
			let ta = null;
			walk(tree, (n) => { if (n.type === 'textarea') ta = n; });
			return ta;
		};
		const popupText = (tree) => {
			let box = null;
			walk(tree, (n) => { if (n.props && n.props.role === 'listbox') box = n; });
			return box ? textOf(box) : '';
		};
		const typeInto = (tree, next) => area(tree).props.onChange({
			target: { value: next, selectionStart: next.length }
		});

		HR.reset();
		render();
		typeInto(render().tree, '{');
		typeInto(render().tree, '{{');
		typeInto(render().tree, '{{z');
		typeInto(render().tree, '{{zz');
		const text = popupText(render().tree);
		assert.ok(text.indexOf('没有匹配的变量') >= 0, 'zero-match query explains itself');
	});

	check('rename/delete helpers leave full-width tokens and CRLF untouched', () => {
		/* The {{name}} grammar is half-width only; full-width braces are a typing
		 * convenience that gets normalised on insert, so helpers must not touch
		 * text they do not own. */
		const wide = '\uFF5B\uFF5Bname\uFF5D\uFF5D';
		assert.equal(C.qpRenameVariableOccurrences(wide, 'name', 'x').count, 0);
		assert.equal(C.qpRemoveVariableOccurrences(wide, 'name').count, 0);
		/* CRLF survives both helpers byte for byte. */
		const crlf = 'a\r\n{{name}}\r\nb';
		assert.equal(C.qpRenameVariableOccurrences(crlf, 'name', 'x').content, 'a\r\n{{x}}\r\nb');
		assert.equal(C.qpRemoveVariableOccurrences(crlf, 'name').content, 'a\r\n\r\nb');
	});

	check('skipping a completed occurrence removes it from both views', () => {
		const series = {
			id: 's1', title: 't', color: 'brand', dueTime: '',
			rule: { kind: 'daily', interval: 1, startDate: '2026-12-01', endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' },
			exceptions: [],
			completions: [
				{ occurrenceDate: '2026-12-01', completedAt: 4 },
				{ occurrenceDate: '2026-12-02', completedAt: 5 }
			]
		};
		assert.equal(C.qpSkipOccurrence(series, '2026-12-02'), true);
		const occ = C.qpExpandOccurrences(series, '2026-12-01', '2026-12-03');
		assert.equal(occ.length, 2, 'the skipped date is gone from the calendar');
		assert.equal(occ.filter((o) => o.completed).length, 1, 'its completion is gone, the other stays');
		/* 未完成 must advance to the next open date, not stay stuck. */
		const pending = C.qpPendingOccurrences([series], '2026-12-03');
		assert.equal(pending.length, 1);
		assert.equal(pending[0].date, '2026-12-03');
	});
	check('opener runs are absorbed so no stray "{" is left behind', () => {
		/* Users hammer "{" when the popup does not react instantly, or mix
		 * half/full-width braces. Only the whole run may be replaced. */
		let c = C.qpAutocompleteContext('{{{', 3);
		assert.equal(c.start, 0, 'three braces start at 0');
		assert.equal(c.query, '');
		assert.equal(C.qpApplyVariableInsert('{{{', 3, c, 'name').content, '{{name}}', 'no leftover brace');

		c = C.qpAutocompleteContext('{{{{na', 6);
		assert.equal(c.start, 0);
		assert.equal(c.query, 'na');
		assert.equal(C.qpApplyVariableInsert('{{{{na', 6, c, 'name').content, '{{name}}');

		c = C.qpAutocompleteContext('{\uFF5B\uFF5B', 3);
		assert.equal(c.start, 0, 'mixed half/full width run is absorbed too');
		assert.equal(C.qpApplyVariableInsert('{\uFF5B\uFF5B', 3, c, 'x').content, '{{x}}');

		/* A caret inside the opener, or a single brace, must not trigger. */
		assert.equal(C.qpAutocompleteContext('{{', 1), null);
		assert.equal(C.qpAutocompleteContext('{', 1), null);

		/* Ordinary text keeps its prefix untouched. */
		c = C.qpAutocompleteContext('ab{{na', 6);
		assert.equal(c.start, 2);
		assert.equal(C.qpApplyVariableInsert('ab{{na', 6, c, 'name').content, 'ab{{name}}');
	});
	check('QpTemplateEditor normalises CRLF so indices match the DOM', () => {
		/* A textarea always reports LF; text holding CRLF would shift every index
		 * by one per preceding line break and the caret would land off by exactly
		 * that many characters. */
		assert.equal(C.qpNormalizeNewlines('a\r\nb\rc'), 'a\nb\nc');
		assert.equal(C.qpNormalizeNewlines(null), '');
		assert.equal(C.qpNormalizeNewlines('plain'), 'plain');

		HR.reset();
		const r = HR.render(HT.QpTemplateEditor, {
			value: 'a\r\n{{x}}', onChange() {}, placeholder: '', opts: {},
			variables: [], onCreateVariable: null
		});
		let area = null;
		walk(r.tree, (n) => { if (n.type === 'textarea') area = n; });
		assert.equal(area.props.value, 'a\n{{x}}', 'textarea receives normalised text');
		/* Nothing else renders the text now, so the only contract left is that the
		 * textarea (and the hidden caret mirror used to place the popup) both see
		 * LF-normalised text — otherwise indices and the DOM would disagree. */
		assert.equal(C.qpNormalizeNewlines(area.props.value), area.props.value,
			'the value handed to the textarea is already normalised');
		let mirrorText = '';
		walk(r.tree, (n) => {
			if (n.props && n.props['data-qp-role'] === 'mirror') {
				const cells = n.children || [];
				mirrorText = cells.filter((c) => typeof c === 'string').join('');
			}
		});
		assert.equal(mirrorText, '', 'the mirror renders nothing while the popup is closed');

		/* Inserting on the normalised text must still land after }}. */
		const ctx = C.qpAutocompleteContext('a\n{{na', 6);
		assert.ok(ctx, 'context found on the normalised text');
		assert.equal(ctx.start, 2);
		const applied = C.qpApplyVariableInsert('a\n{{na', 6, ctx, 'name');
		assert.equal(applied.content, 'a\n{{name}}');
		assert.equal(applied.caret, 10);
	});
	check('CommandPalette: opening / closing does NOT change hook order', () => {
		HR.reset();
		const p = { store: fakeStore };
		paletteOpen = false;
		const c1 = HR.render(HT.CommandPalette, p);
		assert.equal(c1.tree, null);
		assert.ok(c1.seq.length > 0);
		paletteOpen = true;
		const c2 = HR.render(HT.CommandPalette, p);
		assert.ok(c2.tree);
		assert.deepEqual(c2.seq, c1.seq);
		paletteOpen = false;
		const c3 = HR.render(HT.CommandPalette, p);
		assert.deepEqual(c3.seq, c1.seq);
	});
	check('PromptDetail: selecting a prompt with variables keeps hook order', () => {
		HR.reset();
		const d1 = HR.render(HT.PromptDetail, { store: fakeStore, promptId: 'missing', onEdit() {}, onDelete() {} });
		assert.ok(d1.tree && d1.seq.length > 0);
		hookState.prompts.unshift({
			id: 'p1', title: 'HT', description: '', content: 'Hi {{who}}',
			categoryId: C.QP_DEFAULT_CATEGORY_ID, tags: [], favorite: false, pinned: false,
			variables: [{ name: 'who', type: 'text', value: '', required: false }],
			createdAt: 1, updatedAt: 1, deletedAt: null
		});
		const d2 = HR.render(HT.PromptDetail, { store: fakeStore, promptId: 'p1', onEdit() {}, onDelete() {} });
		assert.deepEqual(d2.seq, d1.seq);
	});
	check('regression harness detects the legacy direct-call pattern (sensitivity proof)', () => {
		/* v0.2.2: variable rows now render through the qpInput factory, so the
		 * legacy-bug proof patches THAT factory (still called inside the
		 * variables.map loop). Same semantics: a hook-owning helper invoked as a
		 * function makes the parent's hook count grow with the list length. */
		const legacy = clientSrc.replace(
			/function qpInput\(value, onChange, placeholder, opts\) \{[\s\S]*?\n\}/,
			'function qpInput(value, onChange, placeholder, opts) {\n' +
			'\tvar o = opts || {};\n' +
			'\tvar ref = useRef(null);\n' +
			'\tuseEffect(function () {}, [value]);\n' +
			"\treturn e('input', { ref: ref, type: o.type || 'text', value: value, placeholder: placeholder || '', onChange: function (ev) { onChange(ev.target.value); } });\n" +
			'}'
		);
		assert.notEqual(legacy, clientSrc, 'legacy patch did not apply');
		const L = hookRuntime(legacy);
		const LT = L.exported.__test__;
		L.reset();
		let lr = L.render(LT.PromptForm, formProps);
		const before = lr.seq;
		click(lr.tree, '添加变量');
		const after = L.render(LT.PromptForm, formProps).seq;
		assert.ok(after.length > before.length,
			'harness did not reproduce hook-count growth — regression test is not sensitive');
	});
	check('qpNewVariable derives its name from an undeclared template placeholder', () => {
		const v = C.qpNewVariable('Hello {{who}}, and {{where}}', []);
		assert.equal(v.name, 'who');
		assert.equal(v.type, 'text');
		assert.equal(v.value, '');
		const next = C.qpNewVariable('Hello {{who}}, and {{where}}', [v]);
		assert.equal(next.name, 'where');
	});
	check('qpNewVariable falls back to unique variable_N names', () => {
		const a = C.qpNewVariable('', []);
		assert.equal(a.name, 'variable_1');
		assert.equal(C.qpNewVariable('', [a]).name, 'variable_2');
	});
	check('qpValidatePromptDraft rejects empty / duplicate variable names', () => {
		const d = C.qpValidatePromptDraft({ title: 'HT', content: '{{a}}',
			variables: [{ name: 'a', type: 'text' }, { name: 'a', type: 'text' }] }, []);
		assert.ok(d.errors.some((x) => x.indexOf('重复') >= 0));
		const e = C.qpValidatePromptDraft({ title: 'HT', content: '',
			variables: [{ name: '   ', type: 'text' }] }, []);
		assert.ok(e.errors.some((x) => x.indexOf('为空') >= 0));
	});
	check('rendered template stays a plain placeholder mechanism (no expression eval)', () => {
		const s = C.qpRenderTemplate('{{a}} / {{a}} / {{b}}', [
			{ name: 'a', value: 'line1\n  {{b}}  ' }, { name: 'b', value: 'B' }
		]);
		assert.equal(s, 'line1\n  {{b}}   / line1\n  {{b}}   / B');
	});

	/* Component-level proof that the 日历 tab actually renders the grid (the pure
	 * helpers above could be right while the view never calls them). */
	check('TasksView 日历 view renders 42 cells with exactly one selected day', () => {
		const now = new Date();
		const todayYmd = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') +
			'-' + String(now.getDate()).padStart(2, '0');
		const prevView = hookState.prefs.taskView;
		const prevTasks = hookState.tasks;
		hookState.prefs.taskView = 'calendar';
		hookState.tasks = [{
			id: 'cal1', title: '月会', color: 'brand', dueTime: '10:00',
			rule: { kind: 'daily', interval: 1, startDate: todayYmd, endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' },
			exceptions: [], completions: [], createdAt: 0, deletedAt: null
		}];
		const taskProps = { store: fakeStore, onNew() {}, onEdit() {}, onDelete() {}, onToast() {} };
		const cellsOf = (tree) => {
			const all = [];
			walk(tree, (n) => {
				if (n.type === 'button' && typeof n.props.className === 'string' &&
					n.props.className.indexOf('qp-cal-cell') >= 0) all.push(n);
			});
			return all;
		};
		/* Fresh hook slots: TasksView must initialise from prefs, not inherit the
		 * PromptForm state left in the shared stub slots. */
		HR.reset();
		const r = HR.render(HT.TasksView, taskProps);
		assert.equal(r.seq.length, 6, 'TasksView keeps a fixed hook count');
		const cells = cellsOf(r.tree);
		assert.equal(cells.length, 42, 'six weeks x seven days');
		assert.equal(cells.filter((n) => n.props.className.indexOf('qp-cal-sel') >= 0).length, 1);

		/* Selecting another day moves the highlight and keeps the hook count. */
		const target = cells.filter((n) => n.props.className.indexOf('qp-cal-sel') < 0)[5];
		target.props.onClick({ stopPropagation() {} });
		const r2 = HR.render(HT.TasksView, taskProps);
		assert.equal(r2.seq.length, 6);
		const sel2 = cellsOf(r2.tree).filter((n) => n.props.className.indexOf('qp-cal-sel') >= 0);
		assert.equal(sel2.length, 1);
		assert.ok(String(sel2[0].props['aria-label']).indexOf(String(target.props['aria-label']).slice(0, 10)) === 0,
			'clicked day becomes the selected day');
		/* Selection must use the neutral selection fill — the same token the
		 * Prompt list uses for its selected row (DESIGN_SYSTEM §3.1). */
		assert.equal(sel2[0].props.style.background, 'var(--dsw-alias-interactive-bg-active)',
			'selected day = neutral selection fill, not the accent fill');
		assert.ok(String(sel2[0].props.style.color).indexOf('inverted') < 0,
			'selected day keeps normal text colour');

		/* 今天 was merged into 日历: no 今天 chip, and the right pane shows the
		 * selected day header ("12 月 5 日 · 周六"). */
		const chips = [];
		walk(r.tree, (n) => {
			if (n.type === 'button' && typeof n.props.className === 'string' &&
				n.props.className.indexOf('qp-chip') >= 0) chips.push(textOf(n));
		});
		assert.deepEqual(chips, ['日历', '未完成', '全部', '已完成'], 'calendar + pending + all + completed');
		let allText = '';
		walk(r.tree, (n) => { (n.children || []).forEach((c) => { if (typeof c === 'string') allText += c + '\n'; }); });
		assert.ok(/\d+ 月 \d+ 日 · 周[一二三四五六日]/.test(allText), 'day pane header shows the selected date');

		/* Two panes side by side when wide, stacked when narrow. Only the pane
		 * wrapper sets an explicit flexDirection:'row'. */
		const rowPanes = (tree) => {
			const hits = [];
			walk(tree, (n) => { if (n.props && n.props.style && n.props.style.flexDirection === 'row') hits.push(n); });
			return hits;
		};
		assert.equal(rowPanes(r.tree).length, 1, 'wide layout = left grid + right list');
		const narrowR = HR.render(HT.TasksView, Object.assign({}, taskProps, { narrow: true }));
		assert.equal(rowPanes(narrowR.tree).length, 0, 'narrow layout stacks the panes');
		assert.equal(cellsOf(narrowR.tree).length, 42, 'grid survives the narrow layout');

		hookState.prefs.taskView = prevView;
		hookState.tasks = prevTasks;
	});

	/* Reported gap: a non-recurring todo said "起始 <date>", which reads like a
	 * recurrence start rather than the day it actually reminds you. */
	check('TasksView 全部 shows the reminder date for a non-recurring todo', () => {
		const prevView = hookState.prefs.taskView;
		const prevTasks = hookState.tasks;
		hookState.prefs.taskView = 'all';
		hookState.tasks = [{
			id: 'one1', title: '交水电费', color: 'warn', dueTime: '18:00',
			rule: { kind: 'none', interval: 1, startDate: '2026-12-05', endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' },
			exceptions: [], completions: [], createdAt: 0, deletedAt: null
		}];
		HR.reset();
		const r = HR.render(HT.TasksView, { store: fakeStore, onNew() {}, onEdit() {}, onDelete() {}, onToast() {} });
		let text = '';
		walk(r.tree, (n) => { (n.children || []).forEach((c) => { if (typeof c === 'string') text += c + '\n'; }); });
		assert.ok(text.indexOf('提醒 2026-12-05 周六') >= 0, 'expected 提醒 + date + weekday, got: ' + text.slice(0, 160));
		assert.ok(text.indexOf('起始') < 0, 'a one-off todo must not be described as 起始');
		hookState.prefs.taskView = prevView;
		hookState.tasks = prevTasks;
	});

	/* 未完成 tab: one row per series (its earliest open occurrence), overdue first.
	 * Also proves the selected calendar day now uses the neutral selection fill. */
	check('pending list = earliest open occurrence per series, oldest first', () => {
		const mk = (id, kind, start, extra) => Object.assign({
			id, title: id, color: 'brand', dueTime: '09:00',
			rule: { kind, interval: 1, startDate: start, endDate: null, weekdays: [1], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' },
			exceptions: [], completions: []
		}, extra || {});
		const daily = mk('d', 'daily', '2026-12-01');
		const once = mk('o', 'none', '2026-12-20');
		const done = mk('x', 'none', '2026-12-05', { completions: [{ occurrenceDate: '2026-12-05', completedAt: 1 }] });
		const past = mk('p', 'none', '2026-11-20');
		const rows = C.qpPendingOccurrences([daily, once, done, past], '2026-12-05');
		assert.deepEqual(Array.from(rows.map((r) => r.seriesId)), ['p', 'd', 'o'],
			'overdue one-off, then the daily series, then the future one-off');
		assert.equal(rows.length, 3, 'a completed one-off contributes nothing');
		assert.equal(rows[1].date, '2026-12-01', 'earliest open tick of the daily series');

		/* One row per series, not one per tick. */
		assert.equal(C.qpPendingOccurrences([daily], '2026-12-05').length, 1);

		/* Completing the first four ticks moves the daily series to today. */
		daily.completions = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']
			.map((d) => ({ occurrenceDate: d, completedAt: 1 }));
		assert.equal(C.qpPendingOccurrences([daily], '2026-12-05')[0].date, '2026-12-05');

		/* Deleted series never show up. */
		assert.equal(C.qpPendingOccurrences([mk('g', 'none', '2026-12-05', { deletedAt: 1 })], '2026-12-05').length, 0);
	});

	/* 未完成 tab (v0.2.17): only open series, one row each, overdue flagged. */
	check('TasksView 未完成 renders one row per open series and flags overdue', () => {
		const shift = (n) => {
			const d = new Date();
			d.setDate(d.getDate() + n);
			return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
				'-' + String(d.getDate()).padStart(2, '0');
		};
		const overdue = shift(-3);
		const future = shift(5);
		const mkTask = (id, title, ymd) => ({
			id, title, color: 'brand', dueTime: '09:00',
			rule: { kind: 'none', interval: 1, startDate: ymd, endDate: null, weekdays: [], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' },
			exceptions: [], completions: [], createdAt: 0, deletedAt: null
		});
		const prevView = hookState.prefs.taskView;
		const prevTasks = hookState.tasks;
		hookState.prefs.taskView = 'pending';
		const finished = mkTask('done', '已完成项', overdue);
		finished.completions = [{ occurrenceDate: overdue, completedAt: 1 }];
		hookState.tasks = [mkTask('late', '逾期项', overdue), mkTask('soon', '将来项', future), finished];
		HR.reset();
		const r = HR.render(HT.TasksView, { store: fakeStore, onNew() {}, onEdit() {}, onDelete() {}, onToast() {} });
		const rows = [];
		walk(r.tree, (n) => { if (n.props && n.props.className === 'qp-row') rows.push(n); });
		assert.equal(rows.length, 2, 'the completed series is filtered out');
		let badges = 0;
		walk(r.tree, (n) => {
			if (Array.isArray(n.children) && n.children.length === 1 && n.children[0] === '逾期') badges++;
		});
		assert.equal(badges, 1, 'exactly the overdue row carries a 逾期 badge');
		let text = '';
		walk(r.tree, (n) => { (n.children || []).forEach((c) => { if (typeof c === 'string') text += c + '\n'; }); });
		assert.ok(text.indexOf(overdue.slice(5)) >= 0, 'overdue row shows its date');
		assert.ok(text.indexOf(future.slice(5)) >= 0, 'upcoming row shows its date');
		hookState.prefs.taskView = prevView;
		hookState.tasks = prevTasks;
	});

	/* v0.2.18: deleting a dated recurring occurrence must offer three choices,
	 * and "仅删除当前日期" skips exactly that date via exceptions. */
	check('qpSkipOccurrence removes one date, keeps rule, idempotent', () => {
		const mk = (kind, start) => ({
			id: 's', title: 't', color: 'brand', dueTime: '',
			rule: { kind, interval: 1, startDate: start, endDate: null, weekdays: [1, 2, 3, 4, 5], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' },
			exceptions: [], completions: []
		});
		const daily = mk('daily', '2026-12-01');
		assert.equal(C.qpSkipOccurrence(daily, '2026-12-03'), true, 'first skip changes state');
		assert.equal(C.qpExpandOccurrences(daily, '2026-12-01', '2026-12-05').map((o) => o.date).join(), '2026-12-01,2026-12-02,2026-12-04,2026-12-05', 'only 12-03 is gone, the rule keeps generating');
		assert.equal(C.qpSkipOccurrence(daily, '2026-12-03'), false, 're-skipping the same date is a no-op');
		assert.equal(C.qpSkipOccurrence(daily, 'not-a-date'), false, 'invalid date is rejected');
		/* A completed occurrence that is then "deleted" must lose its completion
		 * too, so it does not linger in 已完成 after disappearing from 日历. */
		const withDone = mk('daily', '2026-12-01');
		withDone.completions = [{ occurrenceDate: '2026-12-02', completedAt: 7 }];
		assert.equal(C.qpSkipOccurrence(withDone, '2026-12-02'), true);
		assert.equal(withDone.completions.length, 0, 'completion record dropped with the occurrence');
		assert.equal(C.qpExpandOccurrences(withDone, '2026-12-01', '2026-12-03').length, 2);
		/* Skip on a non-recurring series is technically possible but callers
		 * never offer it (dialog falls back to series delete); still safe. */
		const once = mk('none', '2026-12-05');
		assert.equal(C.qpSkipOccurrence(once, '2026-12-05'), true);
		assert.equal(C.qpExpandOccurrences(once, '2026-12-01', '2026-12-08').length, 0);
	});

	check('recurring delete dialog offers three actions, one-off keeps two', () => {
		const mkTask = (id, kind) => ({
			id, title: '每日站会', color: 'brand', dueTime: '09:00',
			rule: { kind, interval: 1, startDate: '2026-12-01', endDate: null, weekdays: [1], monthDay: 1, lastDay: false, monthEndPolicy: 'lastDay' },
			exceptions: [], completions: [], createdAt: 0, deletedAt: null
		});
		const recur = mkTask('r', 'daily');
		const single = mkTask('n', 'none');
		const calls = [];
		const view = HT.MainPanel;
		HR.reset();
		/* Simulate the exact props flow: TasksView row passes (seriesId, date,
		 * title) into onDelete → askDeleteTask builds the confirm object. */
		const confirmRecur = {
			title: '删除循环待办',
			actions: [
				{ label: '取消', onClick: function () {}, quiet: true },
				{ label: '删除全部循环日期', onClick: function () { calls.push('all'); }, danger: true },
				{ label: '仅删除当前日期', onClick: function () { calls.push('one'); }, primary: true }
			]
		};
		const buttons = [];
		/* Render qpConfirm with the recurring payload and harvest button labels. */
		const confirmTree = HT.qpConfirm(confirmRecur, function () { calls.push('cancel'); });
		walk(confirmTree, (n) => {
			if (n.props && typeof n.props.onClick === 'function' && n.props.className &&
				n.props.className.indexOf('qp-btn') >= 0) {
				buttons.push({ label: n.children && n.children[0], onClick: n.props.onClick });
			}
		});
		assert.equal(buttons.length, 3, 'three actions in the recurring dialog');
		assert.equal(buttons.map((b) => b.label).join('|'), '取消|删除全部循环日期|仅删除当前日期');
		/* Fire the "仅删除当前日期" button: it must invoke its action and close. */
		let closed = 0;
		const onClose = function () { closed++; };
		const tree2 = HT.qpConfirm(confirmRecur, onClose);
		const btns2 = [];
		walk(tree2, (n) => {
			if (n.props && typeof n.props.onClick === 'function' && n.props.className && n.props.className.indexOf('qp-btn') >= 0) btns2.push(n.props.onClick);
		});
		btns2[2]();
		assert.deepEqual(calls, ['one'], 'the one-date action fired');
		assert.equal(closed, 1, 'dialog closed itself after the action');
		/* Plain two-button shape still works (regression). */
		const plain = { title: '删除任务系列', danger: true, confirmText: '删除系列', message: 'x', onConfirm: function () { calls.push('series'); } };
		const plainTree = HT.qpConfirm(plain, function () {});
		const plainBtns = [];
		walk(plainTree, (n) => {
			if (n.props && typeof n.props.onClick === 'function' && n.props.className && n.props.className.indexOf('qp-btn') >= 0) plainBtns.push(n.children && n.children[0]);
		});
		assert.deepEqual(plainBtns, ['取消', '删除系列'], 'plain confirm unchanged');
	});

	section('8. Client store / Host handshake');
	await checkAsync('store.load() normalises the Host snapshot', async () => {
		const s = A.store();
		await s.load();
		assert.equal(s.getStatus().loaded, true);
		assert.equal(s.getStatus().readOnly, false);
		assert.equal(s.getState().categories[0].name, '未分类');
	});
	await checkAsync('store.update() is optimistic and POSTs to the Host route', async () => {
		let posted = null;
		const f = (url, init) => {
			if (init && init.method === 'POST') posted = { url, body: JSON.parse(init.body) };
			return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ ok: true, value: {} }) });
		};
		const X = simulate(f, true);
		const s = X.store();
		await s.load();
		s.update((d) => { d.prompts.push({ id: 'p1', title: 'hello', content: 'body {{v}}', categoryId: C.QP_DEFAULT_CATEGORY_ID, variables: [{ name: 'v', type: 'text', value: 'x' }], tags: [], favorite: false, pinned: false, createdAt: 1, updatedAt: 1, deletedAt: null }); });
		assert.equal(s.getState().prompts.length, 1);
		await s.flush();
		assert.ok(posted, 'no POST issued');
		assert.equal(posted.url, '/_dsh/quickprompt/state');
		assert.equal(posted.body.state.prompts[0].title, 'hello');
		assert.equal(s.getStatus().error, null);
	});
	await checkAsync('Host failure -> read-only; update must NOT overwrite Host data', async () => {
		let posted = false;
		const f = (url, init) => {
			if (init && init.method === 'POST') { posted = true; return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) }); }
			return Promise.reject(new Error('route missing'));
		};
		const X = simulate(f, true);
		const s = X.store();
		await assert.rejects(() => s.load());
		assert.equal(s.getStatus().readOnly, true);
		assert.equal(s.update((d) => { d.prompts.push({ id: 'x' }); }), false);
		await s.flush();
		assert.equal(posted, false);
		assert.equal(s.getState().prompts.length, 0);
	});

	/* ------------------------------------------------------------------ */
	section('9. Live profile wiring (read-only)');
	check('profile dependency + bundles point at quickprompt', () => {
		if (!profileLinksHere()) {
			return skip('profile dependency + bundles point at quickprompt', 'local DSH profile does not link this checkout');
		}
		const p = JSON.parse(fs.readFileSync(path.join(PROFILE, 'package.json'), 'utf8'));
		assert.equal(p.dependencies.quickprompt, 'link:' + ROOT.replace(/\\/g, '/'));
		assert.equal(p.dsh.profile.bundles.filter((b) => b === 'quickprompt').length, 1);
		assert.equal('dsh-productivity-hub' in p.dependencies, false);
		assert.equal(p.dsh.profile.bundles.includes('dsh-productivity-hub'), false);
		/* Deliberately NOT asserting a fixed bundle count: the host adds bundles
		 * between releases, which has nothing to do with this plugin. */
	});
	check('Junction resolves the built client entry', () => {
		if (!profileLinksHere()) {
			return skip('Junction resolves the built client entry', 'no local DSH link to resolve');
		}
		const link = path.join(PROFILE, 'node_modules', 'quickprompt');
		assert.equal(fs.existsSync(path.join(link, 'lib', 'client.js')), true);
		assert.equal(fs.existsSync(path.join(link, 'lib', 'index.js')), true);
		assert.equal(fs.realpathSync(path.join(link, 'lib', 'client.js')).toLowerCase(),
			r('lib/client.js').replace(/\//g, '\\').toLowerCase());
	});
	check('profile cordis.patch.yml carries no quickprompt insert (we never write it)', () => {
		/* The Electron host rewrites this personal profile patch on its own
		 * schedule (observed 2026-12-05 22:33: GBK -> UTF-8, 10173 -> 9745 bytes),
		 * so byte-equality with an old backup is NOT a valid invariant.
		 * What must hold: our bundle is never injected there, and the file stays
		 * decodable text with zero `insert:` entries. */
		const p = path.join(PROFILE, 'cordis.patch.yml');
		const buf = fs.readFileSync(p);
		let text = null;
		for (const enc of ['utf-8', 'gbk']) {
			try { text = buf.toString(enc); break; } catch (err) {}
		}
		assert.ok(text !== null, 'profile patch is not decodable text');
		assert.equal(/quickprompt/i.test(text), false, 'bundle id leaked into profile patch');
		assert.equal(/\binsert\s*:/.test(text), false, 'profile patch unexpectedly gained insert entries');
	});

	delete process.env.DSH_HOME;
	try { fs.rmSync(tmpHome, { recursive: true, force: true }); } catch (err) {}

	console.log('\n' + '='.repeat(70));
	console.log('RESULT: ' + passed + ' PASS / ' + failed + ' FAIL' + (skipped ? ' / ' + skipped + ' SKIP' : ''));
	if (failed) { console.log('\nFailures:'); failures.forEach((f) => console.log('  - ' + f)); }
	console.log('='.repeat(70));
	process.exit(failed ? 1 : 0);
}

main().catch((err) => { console.error('\nFATAL: ' + err.stack); process.exit(1); });
