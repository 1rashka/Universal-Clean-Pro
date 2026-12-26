// Universal Clean Pro — Isolated Safe Sandbox DNR & Per-Tab Redirect Manager (v7.18.0)
(function() {
  'use strict';

  const SANDBOX_ID_START = 9000;
  const SANDBOX_ID_END = 9500;
  const MAX_SANDBOX_HOSTS = 100;
  const CLICK_TTL_MS = 15000;

  async function syncSandboxRules() {
    if (!chrome.declarativeNetRequest || !chrome.declarativeNetRequest.updateDynamicRules) return;
    try {
      const data = await chrome.storage.local.get(['sandboxHosts']);
      const hosts = Array.isArray(data.sandboxHosts) ? data.sandboxHosts : [];
      const existing = await chrome.declarativeNetRequest.getDynamicRules();
      const removeRuleIds = existing
        .filter(r => r.id >= SANDBOX_ID_START && r.id < SANDBOX_ID_END)
        .map(r => r.id);

      const addRules = hosts.slice(0, MAX_SANDBOX_HOSTS).map((host, idx) => ({
        id: SANDBOX_ID_START + idx,
        priority: 100,
        action: { type: 'block' },
        condition: {
          initiatorDomains: [host],
          resourceTypes: ['script', 'sub_frame', 'websocket', 'object', 'ping']
        }
      }));

      await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
    } catch (e) {
      console.warn('UCP Sandbox DNR sync error:', e);
    }
  }

  chrome.runtime.onInstalled.addListener(() => { syncSandboxRules(); });
  chrome.runtime.onStartup.addListener(() => { syncSandboxRules(); });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.sandboxHosts) syncSandboxRules();
  });

  // Per-tab хранилище ожидаемых переходов (защита от скрытых редиректов)
  const tabClickMap = new Map();

  chrome.tabs.onRemoved.addListener((tabId) => tabClickMap.delete(tabId));
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') {
      const rec = tabClickMap.get(tabId);
      if (rec && Date.now() - rec.ts > CLICK_TTL_MS) tabClickMap.delete(tabId);
    }
  });

  setInterval(() => {
    const now = Date.now();
    for (const [id, rec] of tabClickMap.entries()) {
      if (now - rec.ts > CLICK_TTL_MS) tabClickMap.delete(id);
    }
  }, 30000);

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!sender || sender.id !== chrome.runtime.id || !sender.tab || !msg) return;
    const tabId = sender.tab.id;

    if (msg.type === 'UCP_SET_CLICK_EXPECTATION') {
      if (tabClickMap.size > 500) {
        const oldest = [...tabClickMap.entries()].sort((a, b) => a[1].ts - b[1].ts).slice(0, 100);
        oldest.forEach(([id]) => tabClickMap.delete(id));
      }
      tabClickMap.set(tabId, {
        expectedHost: msg.expectedHost,
        fromHost: msg.fromHost,
        ts: Date.now()
      });
      return;
    }

    if (msg.type === 'UCP_CHECK_REDIRECT') {
      if (sender.frameId !== 0) {
        sendResponse({ hijacked: false });
        return true;
      }
      const rec = tabClickMap.get(tabId);
      tabClickMap.delete(tabId);
      if (!rec || Date.now() - rec.ts > CLICK_TTL_MS) {
        sendResponse({ hijacked: false });
        return true;
      }
      const cur = (msg.currentHost || '').toLowerCase();
      const exp = (rec.expectedHost || '').toLowerCase();
      const orig = (rec.fromHost || '').toLowerCase();
      const sameTarget = cur === exp || cur.endsWith('.' + exp) || exp.endsWith('.' + cur);
      const sameOrigin = cur === orig || cur.endsWith('.' + orig);
      sendResponse({ hijacked: (!sameTarget && !sameOrigin), expectedHost: exp, currentHost: cur });
      return true;
    }
  });
})();