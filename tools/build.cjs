/* QuickPrompt · zero-dependency build.
 *
 * The DSH client runtime serves exactly one client entry and only seeds a few
 * modules (react is proven available). There is no bundler / TS chain in a
 * linked bundle, so we keep readable source fragments and concatenate them
 * into one self-contained factory. No npm install, works fully offline.
 *
 *   node tools/build.js
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'lib', 'client.js');

const PARTS = [
	'_head.part.js',
	'core.js',
	'ui-widgets.js',
	'ui-views.js',
	'entry.js',
	'_tail.part.js'
];

let out = '';
for (const part of PARTS) {
	const file = path.join(SRC, part);
	const text = fs.readFileSync(file, 'utf8');
	/* The two .part.js files are intentionally incomplete fragments; the three
	 * real source files must parse on their own. */
	if (!part.endsWith('.part.js')) {
		try { new vm.Script(text, { filename: part }); }
		catch (err) { throw new Error('syntax error in ' + part + ': ' + err.message); }
	}
	out += text.replace(/\r\n/g, '\n');
	if (!out.endsWith('\n')) out += '\n';
	console.log('  + ' + part.padEnd(20) + text.length.toString().padStart(7) + ' bytes');
}

/* Whole-file syntax check before writing anything. */
try { new vm.Script(out, { filename: 'lib/client.js' }); }
catch (err) { throw new Error('syntax error in concatenated client.js: ' + err.message); }

const checks = [
	['single ModuleLoader registration', (out.match(/window\.__ModuleLoader__\.load\(/g) || []).length === 1],
	['static inject array', /var inject = \['slots'\];/.test(out)],
	['no priority option', !/\bpriority\s*:/.test(out)],
	['no direct-register fallback', (out.match(/ctx\.slots\.register\(/g) || []).length === 1],
	['no ctx.effect wrapper', !/ctx\.effect\s*\(/.test(out)],
	['three slot contributions', (out.match(/ctx\.slots\.inject\(/g) || []).length === 1 &&
		(out.match(/contribute\(ctx, '/g) || []).length === 3],
	['no literal hex colours', !/#[0-9a-fA-F]{3,8}\b/.test(out)],
	['no invented border-base alias', !/--dsw-alias-border-base/.test(out)],
	['no IndexedDB / localStorage', !/indexedDB|localStorage|sessionStorage/i.test(out)],
	/* Fluent 2 (DESIGN_SYSTEM.md §10/§12): no off-scale radii left inline,
	 * focus ring must use the host's focus-ring token, no stale borderSubtle key.
	 * Exceptions allowed by spec: tab item 0px (Pivot underline, §10) and
	 * sidebar icon badge 5px (DESIGN_SYSTEM.md §9). */
	['fluent2: no off-scale radii', (() => {
		const bad = [...out.matchAll(/borderRadius:\s*(\d+)(?:px)?\b/g)]
			.map((m) => m[1]).filter((n) => !['0', '5'].includes(n));
		return bad.length === 0;
	})()],
	['fluent2: focus ring uses host token', /outline:\s*2px\s+solid\s+var\(--dsw-focus-ring-color/.test(out)],
	['fluent2: no stale borderSubtle key', !/borderSubtle/.test(out)],
	/* Calendar view must derive its grid from the unit-tested core helpers; an
	 * inline weekday calculation is the classic off-by-one. */
	['calendar reuses tested grid helpers', /qpCalendarCells\(/.test(out) && /qpOccurrencesByDay\(/.test(out)],
	/* Pinned affordance is a real pushpin now — the old ◉/○ glyphs read as
	 * radio buttons and were reported as unclear. */
	['pin affordance is a pushpin, not radio glyphs', /function qpPinIcon\(/.test(out) && !/\u25C9|\u25CB/.test(out)],
	/* The prompt form must not repeat the variable-card heading any more
	 * (only the detail view keeps the static 「请修改变量内容」 title). */
	['no variable-card heading inside the form', (out.match(/请修改变量内容/g) || []).length === 1],
	/* Reported bug: Escape leaked to DSH's global handler, which treated it as
	 * "close the plugin panel" and jumped back to the last conversation.
	 * The fix must keep the listener in CAPTURE phase and consume the key. */
	['global keydown is capture-phase and consumes Escape', (() => {
		const capture = /window\.addEventListener\('keydown', onKey, true\)/.test(out);
		const cleanup = /window\.removeEventListener\('keydown', onKey, true\)/.test(out);
		const consumes = /if \(ev\.key !== 'Escape'\) return;[\s\S]{0,1200}?ev\.preventDefault\(\); ev\.stopPropagation\(\);/.test(out);
		return capture && cleanup && consumes;
	})()],
	/* A hook-owning helper called directly makes the caller's hook count vary
	 * with list length -> "Rendered more hooks" -> white screen. qpTextarea must
	 * stay a pure element factory; the hooks belong to QpTextarea. */
	['textarea hooks isolated in a component', (() => {
		const m = out.match(/function qpTextarea\(value, onChange, placeholder, opts\) \{([\s\S]*?)\n\}/);
		return !!m && /e\(QpTextarea,/.test(m[1]) && !/useState|useEffect|useRef/.test(m[1]);
	})()],
	['add-variable uses template-derived naming', (out.match(/qpNewVariable\(/g) || []).length >= 3],
	/* Reported bug: a row key built from the editable variable name changes on
	 * every keystroke, so React remounts the row and the input loses focus.
	 * Keys must be positional; the name may never appear in a key expression. */
	['variable rows keyed by position, not by name', (() => {
		const keys = [...out.matchAll(/key:\s*([^,\n}]+)/g)].map((m) => m[1]);
		const nameKeyed = keys.filter((k) => /^\s*v\s*\.\s*name\b/.test(k));
		const positional = (out.match(/key:\s*'var-'\s*\+\s*i/g) || []).length >= 2;
		return nameKeyed.length === 0 && positional;
	})()],
	/* The template field highlights {{variables}} IN PLACE: a backdrop layer
	 * paints the coloured spans under a textarea whose glyphs are transparent.
	 * IME composition must switch the textarea back to a visible colour and
	 * hide the backdrop, otherwise Chinese candidates are invisible. */
	/* The editor must be a SINGLE layer. A coloured backdrop under a transparent
	 * textarea can never keep the caret and the glyphs pixel-identical across
	 * fonts / zoom / CJK punctuation, which showed up as "the caret is always
	 * half a character to the left". Guard the guarantee, not the workaround. */
	['template editor is single-layer (no backdrop, caret on real glyphs)', (() => {
		const plain = /function QpTemplateEditor\(props\) \{[\s\S]*?var mirror = e\('div'/.test(out) &&
			/color: QP_C\.text, caretColor: QP_C\.text/.test(out);
		const noBackdrop = !/data-qp-role': 'highlight'/.test(out) &&
			!/qpHightlightTemplate\(text/.test(out) &&
			!/color: composing \? QP_C\.text : 'transparent'/.test(out) &&
			!/color: 'transparent'/.test(out);
		/* Metrics still matter: the invisible caret mirror must measure text the
		 * same way the textarea does, or the popup anchors to the wrong glyph. */
		const metrics = /el\.style\.height = \(lines \* line \+ 18\) \+ 'px'/.test(out) &&
			/fontWeight: 'normal'/.test(out) &&
			/qpNormalizeNewlines\(props\.value\)/.test(out);
		const ime = /onCompositionStart: function \(\) \{[^}]*composingRef\.current = true/.test(out) &&
			/onCompositionEnd:[\s\S]{0,700}?syncTrigger\(committed, caret\)/.test(out);
		const formUses = /qpTemplateEditor\(content,/.test(out);
		const noStalePreview = !/实时预览/.test(out);
		return plain && noBackdrop && metrics && ime && formUses && noStalePreview;
	})()],
	/* Renaming a variable must rewrite its {{placeholders}} in the template at
	 * the same moment, so "renamed but forgot the template" cannot happen. */
	['variable rename syncs template placeholders', /function qpRenameVariableOccurrences/.test(out) &&
		/qpRenameVariableOccurrences\(content, prev\.name, patch\.name\)/.test(out)],
	/* Deleting a variable must remove its {{placeholders}} from the template in
	 * the form AND in the detail panel, so no dangling reference survives. */
	['variable delete syncs template placeholders', /function qpRemoveVariableOccurrences/.test(out) &&
		/qpRemoveVariableOccurrences\(content, v\.name\)/.test(out) &&
		/qpRemoveVariableOccurrences\(p\.content, v\.name\)/.test(out)],
	/* "{{" autocompletes to a variable list anchored at the caret; Enter/Tab
	 * inserts, Escape closes the popup (not the panel), and a name that does not
	 * exist yet can be created inline. */
	['caret-anchored variable autocomplete', (() => {
		const detect = /function qpAutocompleteContext/.test(out) && /function qpVariableMatches/.test(out);
		const keys = /ev\.key === 'Enter' \|\| ev\.key === 'Tab'/.test(out) &&
			/ev\.key === 'ArrowDown' \|\| ev\.key === 'ArrowUp'/.test(out);
		const bridge = /var QP_AC = \{ close: null \}/.test(out) && /if \(QP_AC\.close\) \{/.test(out);
		const create = /onCreateVariable: createVariableFromTemplate/.test(out);
		const fullwidth = /\\uFF5B\\uFF5B/.test(out);
		/* "{{" must always react: a hint row when nothing exists yet, a state-based
		 * trigger (works with IME), and paste suppression instead of a delta guess. */
		const hint = /hint: true, name: ''/.test(out);
		const imeTrigger = /onCompositionEnd: function \(ev\) \{[\s\S]{0,700}?syncTrigger\(committed, caret\)/.test(out);
		const paste = /onPaste: function \(\) \{ suppressRef\.current = true; \}/.test(out);
		return detect && keys && bridge && create && fullwidth && hint && imeTrigger && paste;
	})()],
	/* Caret placement must be a length-guarded retry issued by the pick handler,
	 * NOT an effect on [value]: a stale pending position drags the caret back on
	 * later edits (reported as "the caret can never reach the end of the text"). */
	['insert caret is applied by guarded retries', (() => {
		const gate = /function qpCaretGate\(value, expectLen, at\) \{[\s\S]{0,260}?return len === expectLen \? at : null;/.test(out);
		const helper = /function applyCaret\(at, expectLen\) \{[\s\S]{0,260}?qpCaretGate\(el\.value, expectLen, at\)/.test(out);
		const scheduled = /setTimeout\(function \(\) \{ applyCaret\(at, expectLen\); \}, 0\)/.test(out) &&
			/setTimeout\(function \(\) \{ applyCaret\(at, expectLen\); \}, 60\)/.test(out);
		const noEffectRestore = !/useEffect\(function \(\) \{[\s\S]{0,200}?setSelectionRange/.test(out);
		return gate && helper && scheduled && noEffectRestore;
	})()],
	/* Copying consumes the values: both detail-view copy buttons must clear the
	 * live inputs afterwards. Only `value` may be cleared — wiping `defaultValue`
	 * too would make the second copy lose the text it just produced. */
	['copy buttons clear the variable inputs, never the defaults', (() => {
		/* Scope the check to the helper body: `defaultValue: ''` is legitimate
		 * elsewhere (a freshly created variable starts with an empty default). */
		const body = (out.match(/function clearVariableValues\(\) \{[\s\S]*?\n\t\}/) || [''])[0];
		const clearsValue = /Object\.assign\(\{\}, v, \{ value: '' \}\)/.test(body);
		const keepsDefault = body !== '' && !/defaultValue/.test(body);
		const wired = (out.match(/clearVariableValues\(\)/g) || []).length >= 3; /* definition + 2 callers */
		return clearsValue && keepsDefault && wired;
	})()]
];
let bad = 0;
for (const [label, ok] of checks) {
	console.log((ok ? '  OK   ' : '  FAIL ') + label);
	if (!ok) bad++;
}
if (bad) throw new Error(bad + ' build assertions failed; lib/client.js NOT written');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out, 'utf8');
console.log('\n  -> lib/client.js  ' + Buffer.byteLength(out, 'utf8') + ' bytes, ' +
	out.split('\n').length + ' lines');
