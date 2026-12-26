// Universal Clean Pro — Safe Non-Clobbering API Stub (v7.23.0)
(function() {
  'use strict';
  const noop = function() {};
  if (!window.ym) {
    window.ym = function() { (window.ym.a = window.ym.a || []).push(arguments); };
    window.ym.l = Date.now();
  }
  if (!window._tmr) {
    window._tmr = [];
    window._tmr.push = function() { return 0; };
  }
  if (!window.Ya) window.Ya = {};
  if (!window.Ya.Metrika) {
    window.Ya.Metrika = function() { return { reachGoal: noop, hit: noop, params: noop, userParams: noop }; };
  }
  if (!window.Ya.Metrika2) window.Ya.Metrika2 = window.Ya.Metrika;
  if (!window.Ya.Context) window.Ya.Context = {};
  if (!window.Ya.Context.AdvManager) {
    window.Ya.Context.AdvManager = {
      render: function(p) { if (p && typeof p.onRender === 'function') try { setTimeout(p.onRender, 30); } catch (e) {} },
      renderWidget: noop,
      destroy: noop,
      getPlatform: function() { return 'desktop'; }
    };
  }
  if (Array.isArray(window.yaContextCb)) {
    const q = window.yaContextCb.slice();
    window.yaContextCb.length = 0;
    q.forEach(fn => { if (typeof fn === 'function') try { fn(); } catch (e) {} });
  }
})();