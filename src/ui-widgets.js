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
