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
