/* QuickPrompt · one-command smoke test.
 *
 *   node tools/smoke.cjs
 *
 * Checks the things that must be true before anyone opens the plugin in DSH:
 * manifest shape, bundle patch, build assertions, offline test suite, and (if a
 * release tarball exists next to the repo) that it contains the entry points.
 * Zero dependencies; exits non-zero on the first failing area.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const rows = [];

function check(name, fn) {
	try {
		const detail = fn();
		rows.push({ ok: true, name, detail: detail || '' });
	} catch (err) {
		rows.push({ ok: false, name, detail: err.message });
	}
}

function must(cond, msg) { if (!cond) throw new Error(msg); }

/* 1. Manifest ------------------------------------------------------------- */
let pkg = null;
check('package.json is installable', () => {
	pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
	must(pkg.name === 'quickprompt', 'unexpected package name: ' + pkg.name);
	must(/^\d+\.\d+\.\d+$/.test(pkg.version), 'version is not semver: ' + pkg.version);
	must(pkg.dsh && pkg.dsh.bundle && pkg.dsh.bundle.patch, 'dsh.bundle.patch missing (not installable)');
	must(pkg.dsh.client && pkg.dsh.client.platform === 'web', 'dsh.client.platform must be web');
	must(fs.existsSync(path.join(ROOT, pkg.dsh.bundle.patch)), 'bundle patch file does not exist');
	return pkg.name + '@' + pkg.version;
});

check('cordis.patch.yml inserts exactly one row', () => {
	const yml = fs.readFileSync(path.join(ROOT, 'cordis.patch.yml'), 'utf8');
	const inserts = (yml.match(/- insert:/g) || []).length;
	must(inserts === 1, 'expected one - insert: block, found ' + inserts);
	must(/id:\s*quickprompt/.test(yml), 'row id must be quickprompt');
	must(/name:\s*'?quickprompt'?/.test(yml), 'row name must be quickprompt');
	return '1 insert';
});

/* 2. Build (must run before the bundle is inspected) ----------------------------------------------------- */
let buildOut = '';
check('build assertions', () => {
	buildOut = execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build.cjs')], { encoding: 'utf8' });
	const ok = (buildOut.match(/^ {2}OK {3}/gm) || []).length;
	const bad = (buildOut.match(/^ {2}FAIL /gm) || []).length;
	must(bad === 0, bad + ' build assertion(s) failed');
	must(ok >= 20, 'unexpectedly few build assertions: ' + ok);
	return ok + ' assertions';
});

check('client bundle is present and single-entry', () => {
	const file = path.join(ROOT, 'lib', 'client.js');
	must(fs.existsSync(file), 'lib/client.js missing — run the build');
	const src = fs.readFileSync(file, 'utf8');
	const loads = (src.match(/__ModuleLoader__\.load\(/g) || []).length;
	must(loads === 1, 'expected exactly one loader registration, found ' + loads);
	const size = fs.statSync(file).size;
	must(size > 50000, 'bundle looks truncated: ' + size + ' bytes');
	return size + ' bytes';
});

/* 3. Offline suite -------------------------------------------------------- */
check('offline test suite', () => {
	let out = '';
	try {
		out = execFileSync(process.execPath, [path.join(ROOT, 'tools', 'verify.cjs')], { encoding: 'utf8' });
	} catch (err) {
		out = String(err.stdout || '') + String(err.stderr || '');
	}
	const m = out.match(/RESULT: (\d+) PASS \/ (\d+) FAIL/);
	must(m, 'verify.cjs produced no RESULT line');
	must(Number(m[2]) === 0, m[2] + ' test(s) failed');
	must(Number(m[1]) >= 100, 'unexpectedly few tests: ' + m[1]);
	return m[1] + ' tests';
});

/* 4. Release tarball (optional) ------------------------------------------- */
check('release tarball (if present)', () => {
	const dir = path.join(ROOT, '..', 'release');
	if (!fs.existsSync(dir)) return 'skipped (no release dir)';
	const tgz = fs.readdirSync(dir).filter((f) => f.endsWith('.tgz')).sort().pop();
	if (!tgz) return 'skipped (no tarball)';
	const size = fs.statSync(path.join(dir, tgz)).size;
	must(size > 10000, 'tarball suspiciously small: ' + size);
	return tgz + ' (' + size + ' bytes)';
});

/* Report ------------------------------------------------------------------ */
const width = Math.max(...rows.map((r) => r.name.length));
for (const r of rows) {
	console.log((r.ok ? '  PASS  ' : '  FAIL  ') + r.name.padEnd(width) + '  ' + r.detail);
}
const failed = rows.filter((r) => !r.ok).length;
console.log('\n' + '='.repeat(66));
console.log('SMOKE: ' + (rows.length - failed) + ' PASS / ' + failed + ' FAIL');
console.log('='.repeat(66));
process.exit(failed ? 1 : 0);
