importScripts('sandbox-bg.js');
const counts = {};
const securityStatus = {};
const tabUrls = {};
const iconCache = {};
let permanentCache = new Array();
let sessionCache = new Array();



function sanitizeDomainList(raw) {
  if (!Array.isArray(raw)) return new Array();
  const bad = ['co.uk', 'org.uk', 'gov.uk', 'com.ru', 'net.ru', 'org.ru', 'gov.ru', 'msk.ru', 'spb.ru', 'com.ua', 'com.kz', 'com.by', 'com.tr'];
  return Array.from(new Set(raw.map(x => typeof x === 'string' ? x.trim().toLowerCase() : '').filter(x => x && x.includes('.') && !x.includes('/') && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(x) && !bad.includes(x))));
}

function getCachedIcon(state) {
  if (iconCache[state]) return iconCache[state];
  const size = 64;
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d"); if (!ctx) return null;

  const palettes = {
    active: ['#10b981', '#059669'],
    pause:  ['#f59e0b', '#d97706'],
    white:  ['#3b82f6', '#2563eb'],
    danger: ['#ef4444', '#dc2626']
  };
  const colors = palettes[state] || palettes.active;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, colors[0]);
  grad.addColorStop(1, colors[1]);

  ctx.beginPath();
  ctx.moveTo(32, 4); ctx.lineTo(58, 14); ctx.lineTo(58, 33);
  ctx.lineTo(32, 60); ctx.lineTo(6, 33); ctx.lineTo(6, 14);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';

  if (state === 'pause') {
    ctx.fillRect(23, 21, 6, 20); ctx.fillRect(35, 21, 6, 20);
  } else if (state === 'white') {
    ctx.beginPath(); ctx.arc(32, 31, 8, 0, Math.PI * 2); ctx.stroke();
  } else if (state === 'danger') {
    ctx.fillRect(29, 17, 6, 18); ctx.beginPath(); ctx.arc(32, 43, 3.5, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.beginPath(); ctx.moveTo(21, 33); ctx.lineTo(29, 41); ctx.lineTo(44, 24); ctx.stroke();
  }

  iconCache[state] = ctx.getImageData(0, 0, size, size);
  return iconCache[state];
}

function matchDomain(host, list) {
  if (!host || !Array.isArray(list) || list.length === 0) return false;
  return list.some(item => host === item || host.endsWith('.' + item));
}

function cleanupStaleFrames(tabId) {
  const now = Date.now();
  if (counts[tabId] && counts[tabId].frames) {
    for (const [k, v] of Object.entries(counts[tabId].frames)) {
      if (v && typeof v === 'object' && v.ts && (now - v.ts > 15000)) delete counts[tabId].frames[k];
    }
  }
  if (securityStatus[tabId]) {
    for (const [k, s] of Object.entries(securityStatus[tabId])) {
      if (k !== '0' && s && s.ts && (now - s.ts > 60000)) delete securityStatus[tabId][k];
    }
  }
}
function getHostState(url, tabId) {
  let h = '';
  try { if (url) h = new URL(url).hostname.replace(/^www\./, ''); } catch (e) {}
  if (matchDomain(h, permanentCache)) return 'white';
  if (matchDomain(h, sessionCache)) return 'pause';
  const framesSec = securityStatus[tabId] || {};
  const badFrame = Object.values(framesSec).find(s => s && s.status !== 'safe');
  if (badFrame) return 'danger';
  return 'active';
}

function isHostDisabled(url) {
  let h = '';
  try { if (url) h = new URL(url).hostname.replace(/^www\./, ''); } catch (e) {}
  return matchDomain(h, permanentCache) || matchDomain(h, sessionCache);
}

function updateTabVisuals(tabId, url) { cleanupStaleFrames(tabId);
  if (url) tabUrls[tabId] = url;
  const targetUrl = url || tabUrls[tabId] || '';
  const state = getHostState(targetUrl, tabId);
  const c = counts[tabId] || { css: 0, frames: {}, net: 0 };
  const total = (c.css || 0) + Object.values(c.frames || {}).reduce((a, b) => a + (typeof b === "object" ? b.count : b), 0) + (c.net || 0);

  const imgData = getCachedIcon(state); if (imgData) chrome.action.setIcon({ tabId: tabId, imageData: imgData }).catch(() => {});

  if (state === 'white' || state === 'pause') {
    chrome.action.setBadgeText({ tabId: tabId, text: '' }).catch(() => {});
  } else if (state === 'danger') {
    chrome.action.setBadgeText({ tabId: tabId, text: '!' }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: '#dc2626' }).catch(() => {});
  } else {
    chrome.action.setBadgeText({ tabId: tabId, text: total > 0 ? (total > 999 ? "999+" : String(total)) : "" }).catch(() => {});
    chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: '#059669' }).catch(() => {});
  }
}

function syncDynamicDNR() {
  const safeSession = sessionCache.slice(0, 200); const combined = Array.from(new Set(permanentCache.concat(sessionCache))).filter(Boolean);
  const removeIds = Array.from({ length: 100 }, (_, i) => 900 + i);
  const addRules = new Array();

  const chunkSize = 200;
  for (let i = 0; i < combined.length; i += chunkSize) {
    addRules.push({
      id: 900 + Math.floor(i / chunkSize),
      priority: 1000,
      action: { type: 'allow' },
      condition: {
        initiatorDomains: combined.slice(i, i + chunkSize),
        resourceTypes: ['main_frame', 'sub_frame', 'stylesheet', 'script', 'image', 'font', 'object', 'xmlhttprequest', 'ping', 'csp_report', 'media', 'websocket', 'other']
      }
    });
  }

  chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: removeIds, addRules: addRules }).then(() => chrome.storage.local.set({ dnrLastError: null })).catch((err) => { console.warn('UCP DNR sync warning:', err); chrome.storage.local.set({ dnrLastError: String((err && err.message) || err) }); });
}

chrome.storage.local.get(['whitelist'], (res) => {
  permanentCache = sanitizeDomainList(res.whitelist);
  syncDynamicDNR();
});

if (chrome.storage.session) {
  chrome.storage.session.get(['sessionPause'], (res) => {
    sessionCache = sanitizeDomainList(res.sessionPause);
    syncDynamicDNR();
  });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.whitelist) {
    permanentCache = sanitizeDomainList(changes.whitelist.newValue);
    syncDynamicDNR();
  }
  if (area === 'session' && changes.sessionPause) {
    sessionCache = sanitizeDomainList(changes.sessionPause.newValue);
    syncDynamicDNR();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg !== "object" || sender.id !== chrome.runtime.id) return false;

  if (msg.type === 'CHECK_PAUSED') {
    const tabUrl = sender.tab && sender.tab.url;
    if (sender.tab && tabUrl) tabUrls[sender.tab.id] = tabUrl;
    const disabled = isHostDisabled(tabUrl) || isHostDisabled(msg.url);
    sendResponse({ disabled: disabled });
    return false;
  }
  if (msg.type === 'RESET_TAB_STATS' && msg.tabId) {
    counts[msg.tabId] = { css: 0, frames: {}, net: 0 };
    updateTabVisuals(msg.tabId, tabUrls[msg.tabId]);
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === 'UCP_SECURITY' && sender.tab && msg.result) {
    const id = sender.tab.id;
    const fId = sender.frameId || 0;
    if (!securityStatus[id]) securityStatus[id] = {};
    securityStatus[id][fId] = Object.assign({}, msg.result, { ts: Date.now() });
    updateTabVisuals(id, sender.tab.url);
    return false;
  }
  if (msg.type === 'UCP_COUNT' && sender.tab) {
    const id = sender.tab.id;
    const state = getHostState(sender.tab.url, id);
    if (state === 'white' || state === 'pause') {
      counts[id] = { css: 0, frames: {}, net: 0 };
      updateTabVisuals(id, sender.tab.url);
      return false;
    }
    if (!counts[id]) counts[id] = { css: 0, frames: {}, net: 0 };
    if (msg.isFrame) { const fId = sender.frameId || 1; if (!counts[id].frames) counts[id].frames = {}; counts[id].frames[fId] = { count: (typeof msg.count === "number" && msg.count >= 0 ? Math.floor(msg.count) : 0), ts: Date.now() }; if (securityStatus[id] && securityStatus[id][fId]) securityStatus[id][fId].ts = Date.now(); } else {
      counts[id].css = (typeof msg.count === "number" && msg.count >= 0 ? Math.floor(msg.count) : 0);
    }
    updateTabVisuals(id, sender.tab.url);
    return false;
  }
  if (msg.type === "UCP_STATS") { if (msg.tabId) cleanupStaleFrames(msg.tabId); if (msg.tabId && !tabUrls[msg.tabId]) { chrome.tabs.get(msg.tabId, (t) => { if (!chrome.runtime.lastError && t && t.url) tabUrls[msg.tabId] = t.url; }); } const c = counts[msg.tabId] || { css: 0, frames: {}, net: 0 };
    const framesSec = securityStatus[msg.tabId] || {};
    const sec = Object.values(framesSec).find(s => s && s.status !== 'safe') || framesSec[0] || { status: 'safe', reason: 'Проверка завершена' };
    sendResponse({ css: (c.css || 0) + Object.values(c.frames || {}).reduce((a, b) => a + (typeof b === "object" ? b.count : b), 0), net: c.net || 0, security: sec });
    return false;
  }
  return false;
});

if (chrome.declarativeNetRequest.onRuleMatchedDebug) {
  chrome.declarativeNetRequest.onRuleMatchedDebug.addListener((info) => {
    const id = info.request.tabId; if (id >= 0 && info.rule && info.rule.ruleId < 100) {
      const url = tabUrls[id] || '';
      const state = getHostState(url, id);
      if (state === 'white' || state === 'pause') return;
      if (!counts[id]) counts[id] = { css: 0, frames: {}, net: 0 };
      counts[id].net += 1;
      updateTabVisuals(id, url);
    }
  });
}

chrome.tabs.onUpdated.addListener((id, info) => {
  if (info.status === 'loading' && info.url) {
    tabUrls[id] = info.url;
    counts[id] = { css: 0, frames: {}, net: 0 };
    delete securityStatus[id];
    updateTabVisuals(id, info.url);
  }
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  const id = activeInfo.tabId;
  if (tabUrls[id]) {
    updateTabVisuals(id, tabUrls[id]);
  } else {
    chrome.tabs.get(id, (tab) => { if (!chrome.runtime.lastError && tab) updateTabVisuals(id, tab.url); });
  }
});

chrome.tabs.onRemoved.addListener((id) => {
  delete counts[id];
  delete securityStatus[id];
  delete tabUrls[id];
});
