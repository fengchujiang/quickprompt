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
