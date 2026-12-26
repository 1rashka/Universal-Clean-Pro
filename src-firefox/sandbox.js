// Universal Clean Pro — Isolated Safe Sandbox Content Module (v7.16.1)
(function() {
  'use strict';

  if (window.top !== window.self || !chrome.storage || !chrome.storage.local) return;

  chrome.storage.local.get(['sandboxHosts'], (res) => {
    const host = location.hostname.replace(/^www\./, '');
    const list = Array.isArray(res.sandboxHosts) ? res.sandboxHosts : [];
    if (!list.includes(host)) return;

    const lockInputs = () => {
      document.querySelectorAll('input[type="password"], input[name*="card"], input[name*="cvv"]').forEach((inp) => {
        inp.disabled = true;
        inp.placeholder = 'Заблокировано в безопасном режиме';
      });
    };

    lockInputs();
    const obs = new MutationObserver(lockInputs);
    obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'name', 'autocomplete'] });

    const renderBar = () => {
      if (document.getElementById('ucp-sandbox-host')) return;
      const hostEl = document.createElement('div');
      hostEl.id = 'ucp-sandbox-host';
      const shadow = hostEl.attachShadow({ mode: 'closed' });

      const bar = document.createElement('div');
      bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#1e3a8a;color:#fff;padding:8px 16px;font:600 13px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;gap:14px;box-shadow:0 2px 10px rgba(0,0,0,0.35)';
      bar.innerHTML = '<span>&#128737;&#65039; Безопасный предпросмотр: внешние скрипты, фреймы и ввод паролей на этом сайте заблокированы.</span>';

      const exitBtn = document.createElement('button');
      exitBtn.textContent = 'Выйти из режима';
      exitBtn.style.cssText = 'background:#fff;color:#1e3a8a;border:none;padding:4px 12px;border-radius:6px;font-weight:700;cursor:pointer';
      exitBtn.onclick = () => {
        chrome.storage.local.set({ sandboxHosts: list.filter(h => h !== host) }, () => location.reload());
      };

      bar.appendChild(exitBtn);
      shadow.appendChild(bar);
      (document.body || document.documentElement).appendChild(hostEl);
    };

    if (document.body) renderBar();
    else document.addEventListener('DOMContentLoaded', renderBar);
  });
})();