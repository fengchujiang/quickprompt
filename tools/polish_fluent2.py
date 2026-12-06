# -*- coding: utf-8 -*-
"""Fluent 2 polish pass: align off-scale inline values in ui-widgets.js / ui-views.js
with DESIGN_SYSTEM.md (radius tokens, border keys, font-size ramp). ASCII-safe binary IO."""
import sys
sys.stdout.reconfigure(encoding='utf-8')

def sub(path, repls):
    b = open(path, 'rb').read()
    s = b.decode('utf-8')
    total = 0
    misses = []
    for old, new in repls:
        c = s.count(old)
        if c == 0:
            misses.append(old[:70])
            continue
        s = s.replace(old, new)
        total += c
        print('  OK %-16s x%-3d %s' % (path, c, old[:54].replace('\n', ' ')))
    open(path, 'wb').write(s.encode('utf-8'))
    return total, misses

T = sys.argv[1] if len(sys.argv) > 1 else '.'

w = [
    ("border: '0.5px solid ' + QP_C.border, borderRadius: 10, padding: 16",
     "border: '1px solid ' + QP_C.border, borderRadius: 'var(--dsw-radius-sm)', padding: 16"),
    ("boxSizing: 'border-box', width: 'min(420px, 90%)', padding: 22, borderRadius: 12,",
     "boxSizing: 'border-box', width: 'min(420px, 90%)', padding: 20, borderRadius: 'var(--dsw-radius-md)',"),
    ("e('div', { style: { fontSize: 17, fontWeight: 600, color: QP_C.text } }, editing ? '编辑 Prompt' : '新建 Prompt')",
     "e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text } }, editing ? '编辑 Prompt' : '新建 Prompt')"),
    ("style: { padding: '7px 9px', fontSize: 11, color: QP_C.text3, border: '0.5px solid ' + QP_C.border, borderRadius: 7 } }, 'type: text'",
     "style: { padding: '2px 8px', fontSize: 10, color: QP_C.text3, border: '0.5px solid ' + QP_C.borderL1, borderRadius: 'var(--dsw-radius-xs)' } }, 'type: text'"),
    ("borderBottom: '0.5px solid ' + QP_C.borderSubtle",
     "borderBottom: '0.5px solid ' + QP_C.borderL1"),
    ("e('div', { style: { fontSize: 15, fontWeight: 600, color: QP_C.text, marginBottom: 10 } }, modal.title)",
     "e('div', { style: { fontSize: 16, fontWeight: 600, color: QP_C.text, marginBottom: 10 } }, modal.title)"),
]
v = [
    ("fontSize: 17, fontWeight: 600, color: QP_C.text, marginBottom: 18 } }, editing ? '编辑任务' : '新建任务'",
     "fontSize: 16, fontWeight: 600, color: QP_C.text, marginBottom: 18 } }, editing ? '编辑任务' : '新建任务'"),
    ("borderBottom: '0.5px solid ' + QP_C.borderSubtle",
     "borderBottom: '0.5px solid ' + QP_C.borderL1"),
    ("maxWidth: 720, border: '0.5px solid ' + QP_C.border, borderRadius: 10, overflow: 'hidden'",
     "maxWidth: 720, border: '1px solid ' + QP_C.border, borderRadius: 'var(--dsw-radius-sm)', overflow: 'hidden'"),
    ("borderRadius: 2, background:",
     "borderRadius: '50%', background:"),
    ("display: 'flex', flexDirection: 'column', borderRadius: 12, overflow: 'hidden',",
     "display: 'flex', flexDirection: 'column', borderRadius: 'var(--dsw-radius-md)', overflow: 'hidden',"),
]

tot, miss = 0, []
for path, repls in [('src/ui-widgets.js', w), ('src/ui-views.js', v)]:
    t, m = sub(path, repls)
    tot += t
    miss += m
print()
print('applied:', tot, ' miss:', len(miss))
for x in miss:
    print('  MISS', x)