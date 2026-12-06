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
