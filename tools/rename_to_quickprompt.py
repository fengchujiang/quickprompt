"""Rename the installed DSH bundle from dsh-productivity-hub to quickprompt.

Safety rules (verified before any write):
  * profile package.json is JSON with exactly two hub references + one link target
  * the old node_modules entry MUST be a directory junction (never a real folder)
  * cordis.patch.yml (GBK) is never rewritten
  * a full backup must exist before we start

Usage:  python tools/rename_to_quickprompt.py [--apply]
        without --apply it only reports what would change (dry run).
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
PROFILE = Path("C:/Users/Andy/.dsh/profiles/desktop")
PKGFILE = PROFILE / "package.json"
NM = PROFILE / "node_modules"
OLD = "dsh-productivity-hub"
NEW = "quickprompt"
OLD_LINK = NM / OLD
NEW_LINK = NM / NEW
OLD_DIR = ROOT / OLD
NEW_DIR = ROOT / NEW
APPLY = "--apply" in sys.argv

failures = []


def check(label, ok, detail=""):
    print(("  OK   " if ok else "  FAIL ") + label + (("  " + detail) if detail else ""))
    if not ok:
        failures.append(label)
    return ok


def is_junction(p: Path) -> bool:
    try:
        return bool(os.path.isjunction(str(p)))
    except AttributeError:  # Python < 3.12
        import stat
        try:
            st = os.lstat(str(p))
            return bool(getattr(st, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT)
        except OSError:
            return False


print("=" * 72)
print("QuickPrompt rename  |  mode =", "APPLY" if APPLY else "DRY RUN")
print("=" * 72)

# ---- 0. preconditions ----------------------------------------------------
print("\n[0] preconditions")
backups = sorted((ROOT / "backups").glob("desktop-profile-*"))
check("profile backup exists", bool(backups), str(backups[-1]) if backups else "")
check("source bundle exists", OLD_DIR.is_dir(), str(OLD_DIR))
check("profile package.json readable", PKGFILE.is_file())

raw = PKGFILE.read_text(encoding="utf-8")
pkg = json.loads(raw)
dep = pkg.get("dependencies", {}).get(OLD)
bundles = pkg.get("dsh", {}).get("profile", {}).get("bundles", [])
check("old dependency registered", dep is not None, str(dep))
check("old bundle listed once", bundles.count(OLD) == 1, f"count={bundles.count(OLD)}")
check("new name not already used", NEW not in pkg.get("dependencies", {}) and NEW not in bundles)
check("old link is a junction", OLD_LINK.exists() and is_junction(OLD_LINK), str(OLD_LINK))
check("new link does not exist", not NEW_LINK.exists(), str(NEW_LINK))
check("profile patch has no bundle name", OLD.encode("ascii") not in (PROFILE / "cordis.patch.yml").read_bytes())
check("new dir absent or empty", (not NEW_DIR.exists()) or not any(NEW_DIR.iterdir()), str(NEW_DIR))

if failures:
    print("\nABORT: preconditions failed ->", ", ".join(failures))
    sys.exit(1)

# ---- 1. planned diff -----------------------------------------------------
print("\n[1] exact planned changes")
old_dep_line = f'"{OLD}"'
print("  profile package.json:")
print(f"    - dependencies.{OLD}: {dep}")
print(f"    + dependencies.{NEW}: link:{NEW_DIR.as_posix()}")
print(f"    - bundles[{bundles.index(OLD)}]: {OLD}")
print(f"    + bundles[{bundles.index(OLD)}]: {NEW}")
print(f"  node_modules: rmdir junction {OLD}  ->  mklink /J {NEW} {NEW_DIR}")
print(f"  workspace:    copy {OLD}/icon.svg + README.md into {NEW}/ (code files rewritten next)")

if not APPLY:
    print("\nDRY RUN complete. Re-run with --apply to write.")
    sys.exit(0)

# ---- 2. workspace dir ----------------------------------------------------
print("\n[2] create new bundle directory")
NEW_DIR.mkdir(parents=True, exist_ok=True)
(NEW_DIR / "lib").mkdir(exist_ok=True)
(NEW_DIR / "tools").mkdir(exist_ok=True)
for name in ("icon.svg",):
    src = OLD_DIR / name
    if src.is_file():
        shutil.copy2(src, NEW_DIR / name)
        check("copied " + name, (NEW_DIR / name).is_file())
check("new lib/ exists", (NEW_DIR / "lib").is_dir())

# ---- 3. profile package.json (exact, minimal edit) -----------------------
print("\n[3] rewrite profile package.json")
new_dep = "link:" + NEW_DIR.as_posix()
deps = pkg["dependencies"]
# rebuild dependencies preserving key order, swapping only the one key
pkg["dependencies"] = {
    (NEW if k == OLD else k): (new_dep if k == OLD else v) for k, v in deps.items()
}
pkg["dsh"]["profile"]["bundles"] = [NEW if b == OLD else b for b in bundles]
out = json.dumps(pkg, ensure_ascii=False, indent=2) + "\n"
PKGFILE.write_text(out, encoding="utf-8")
back = json.loads(PKGFILE.read_text(encoding="utf-8"))
check("dependency renamed", back["dependencies"].get(NEW) == new_dep and OLD not in back["dependencies"])
check("bundle renamed", back["dsh"]["profile"]["bundles"].count(NEW) == 1 and OLD not in back["dsh"]["profile"]["bundles"])
check("bundle count unchanged", len(back["dsh"]["profile"]["bundles"]) == len(bundles), f"{len(bundles)}")
check("all other dependencies preserved", all(
    k in back["dependencies"] and back["dependencies"][k] == v
    for k, v in deps.items() if k != OLD
))

# ---- 4. junction swap ----------------------------------------------------
print("\n[4] junction swap")
# cmd.exe emits GBK Chinese on this machine; never decode it as UTF-8.
def run_cmd(line):
    return subprocess.run(line, shell=True, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE).returncode

rc = run_cmd(f'cmd /c rmdir "{OLD_LINK}"')
check("old junction removed", not OLD_LINK.exists(), f"rc={rc}")
check("source bundle still intact after rmdir", (OLD_DIR / "lib" / "client.js").is_file())
rc = run_cmd(f'cmd /c mklink /J "{NEW_LINK}" "{NEW_DIR}"')
check("new junction created", NEW_LINK.exists() and is_junction(NEW_LINK), f"rc={rc}")
check("new junction resolves package.json", (NEW_LINK / "package.json").is_file())

# ---- 5. patch untouched --------------------------------------------------
print("\n[5] GBK patch integrity")
import hashlib
h_now = hashlib.sha256((PROFILE / "cordis.patch.yml").read_bytes()).hexdigest()
h_bak = hashlib.sha256((backups[-1] / "cordis.patch.yml").read_bytes()).hexdigest()
check("cordis.patch.yml byte-identical to backup", h_now == h_bak, h_now[:16])

print("\n" + "=" * 72)
if failures:
    print("RESULT: FAILED ->", ", ".join(failures))
    sys.exit(1)
print("RESULT: rename applied, all assertions passed")
print("=" * 72)
