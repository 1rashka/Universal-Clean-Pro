let currentHost = '', currentTabId = null;
const pauseBtn = document.getElementById('pause-btn'), exclBtn = document.getElementById('excl-btn');
const pickerBtn = document.getElementById('picker-btn'), unlockBtn = document.getElementById('unlock-btn'), resetBtn = document.getElementById('reset-custom');
const mailBox = document.getElementById('mail-controls'), btnStd = document.getElementById('btn-std'), btnMin = document.getElementById('btn-min');
const wlOpenBtn = document.getElementById('wl-open-btn'), wlPanel = document.getElementById('wl-panel'), wlInput = document.getElementById('wl-input'), wlAddBtn = document.getElementById('wl-add-btn'), wlListEl = document.getElementById('wl-list');
const secBox = document.getElementById('sec-box'), counterEl = document.getElementById('counter');
const exportBtn = document.getElementById('export-btn'), importBtn = document.getElementById('import-btn'), importFile = document.getElementById('import-file');

const PUBLIC_SUFFIXES = ['co.uk', 'org.uk', 'gov.uk', 'com.ru', 'net.ru', 'org.ru', 'gov.ru', 'msk.ru', 'spb.ru', 'com.ua', 'com.kz', 'com.by', 'com.tr', 'com.au', 'co.jp'];

function parseValidDomain(raw) {
  if (!raw || typeof raw !== 'string') return null;
  let str = raw.trim().toLowerCase();
  if (!str) return null;
  if (!/^https?:\/\//.test(str)) str = 'https://' + str;
  try {
    const u = new URL(str);
    const host = u.hostname.replace(/^www\./, '');
    if (!host || !host.includes('.') || host.length > 253) return null;
    if (!/^[a-z0-9.-]+$/.test(host) || host.startsWith('.') || host.endsWith('.')) return null;
    if (PUBLIC_SUFFIXES.includes(host) || /^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes("..")) return null;
    return host;
  } catch (e) {
    return null;
  }
}

function renderWhitelist(list) {
  const safeList = Array.isArray(list) ? list : new Array();
  wlOpenBtn.textContent = 'Список исключений (' + safeList.length + ')';
  wlListEl.innerHTML = '';
  if (safeList.length === 0) {
    wlListEl.innerHTML = '<div style="color:#9ca3af;text-align:center;padding:4px;">Список пуст</div>';
    return;
  }
  safeList.forEach(domain => {
    const row = document.createElement('div');
    row.className = 'wl-item';
    const nameSpan = document.createElement('span');
    nameSpan.textContent = domain;
    const delSpan = document.createElement('span');
    delSpan.className = 'wl-del';
    delSpan.textContent = '✕';
    delSpan.onclick = () => {
      chrome.storage.local.get(['whitelist'], (res) => {
        const updated = (Array.isArray(res.whitelist) ? res.whitelist : new Array()).filter(d => d !== domain);
        chrome.storage.local.set({ whitelist: updated }, () => {
          renderWhitelist(updated);
          if (domain === currentHost && currentTabId) {
            chrome.runtime.sendMessage({ type: 'RESET_TAB_STATS', tabId: currentTabId, paused: false });
            chrome.tabs.reload(currentTabId);
          }
        });
      });
    };
    row.appendChild(nameSpan);
    row.appendChild(delSpan);
    wlListEl.appendChild(row);
  });
}

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  if (!tabs || !tabs[0] || !tabs[0].url) return;
  currentTabId = tabs[0].id;
  try {
    const u = new URL(tabs[0].url);
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      currentHost = u.hostname.replace(/^www\./, '');
      document.getElementById('domain-label').textContent = currentHost;
    } else {
      document.getElementById('domain-label').textContent = 'Системная страница';
      pauseBtn.disabled = true;
      exclBtn.disabled = true;
    }
  } catch (e) {}

  Promise.all([
    chrome.storage.local.get(['whitelist', 'customBlocks', 'dnrLastError']),
    chrome.storage.session ? chrome.storage.session.get(['sessionPause']) : Promise.resolve({})
  ]).then(([loc, sess]) => {
    const permList = Array.isArray(loc.whitelist) ? loc.whitelist : new Array();
    const sessList = Array.isArray(sess.sessionPause) ? sess.sessionPause : new Array();
    const isPerm = currentHost && permList.includes(currentHost);
    const isSess = currentHost && sessList.includes(currentHost);

    pauseBtn.textContent = isSess ? 'Старт' : 'Пауза';
    pauseBtn.classList.toggle('paused-warn', !!isSess);

    exclBtn.textContent = isPerm ? 'Из исключений' : 'В исключения';
    exclBtn.classList.toggle('paused-perm', !!isPerm);

    renderWhitelist(permList);

    if (loc.dnrLastError) { secBox.className = 'sec-box sec-danger'; secBox.textContent = '⚠️ Ошибка фильтра: ' + loc.dnrLastError; } else if (isPerm || isSess) {
      counterEl.textContent = '0'; secBox.className = 'sec-box sec-safe'; secBox.textContent = '🛡️ Сайт в исключениях или на паузе';
    } else {
      chrome.runtime.sendMessage({ type: 'UCP_STATS', tabId: currentTabId }, (st) => {
        if (st) {
          counterEl.textContent = (st.css || 0) + (st.net || 0);
          if (st.security) {
            const isSafe = st.security.status === 'safe';
            secBox.className = 'sec-box ' + (isSafe ? 'sec-safe' : 'sec-danger');
            secBox.textContent = (isSafe ? '🛡️ ' : '⚠️ ') + st.security.reason;
          }
        }
      });
    }

    const custom = Array.isArray((loc.customBlocks || {})[currentHost]) ? loc.customBlocks[currentHost] : new Array();
    if (custom.length > 0) {
      resetBtn.style.display = 'block';
      resetBtn.textContent = 'Сбросить вырезанные вручную (' + custom.length + ')';
    }
  });

  if (currentHost === 'mail.ru' || currentHost.endsWith('.mail.ru')) {
    mailBox.style.display = 'block';
    chrome.storage.local.get(['mailRecs'], (res) => {
      const m = res.mailRecs || 'standard';
      btnStd.classList.toggle('active', m === 'standard');
      btnMin.classList.toggle('active', m === 'minimal');
    });
  }
});
wlOpenBtn.onclick = () => { wlPanel.style.display = wlPanel.style.display === 'block' ? 'none' : 'block'; };

function addDomainFromInput() {
  const cleanDomain = parseValidDomain(wlInput.value);
  if (!cleanDomain) {
    wlInput.style.borderColor = '#dc2626';
    setTimeout(() => { wlInput.style.borderColor = '#d1d5db'; }, 1200);
    return;
  }
  chrome.storage.local.get(['whitelist'], (res) => {
    const list = Array.isArray(res.whitelist) ? res.whitelist : new Array();
    if (list.length >= 500) { wlInput.value = ""; wlInput.placeholder = "Лимит 500 доменов"; setTimeout(() => { wlInput.placeholder = "Например: site.ru"; }, 1500); return; }
    if (list.includes(cleanDomain)) { wlInput.value = ""; wlInput.placeholder = "Уже в списке"; setTimeout(() => { wlInput.placeholder = "Например: site.ru"; }, 1200); return; }
    const updated = list.concat(cleanDomain);
    chrome.storage.local.set({ whitelist: updated }, () => {
      wlInput.value = '';
      renderWhitelist(updated);
      if (cleanDomain === currentHost && currentTabId) {
        chrome.runtime.sendMessage({ type: 'RESET_TAB_STATS', tabId: currentTabId, paused: true });
        chrome.tabs.reload(currentTabId);
      }
    });
  });
}

wlAddBtn.onclick = addDomainFromInput;
wlInput.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addDomainFromInput(); } };

pauseBtn.onclick = () => {
  if (!chrome.storage.session) { pauseBtn.disabled = true; pauseBtn.title = 'Пауза недоступна в этой версии браузера'; return; } if (!currentHost) return;
  chrome.storage.session.get(['sessionPause'], (res) => {
    const list = Array.isArray(res.sessionPause) ? res.sessionPause : new Array();
    const isNowPaused = !list.includes(currentHost);
    const updated = isNowPaused ? list.concat(currentHost) : list.filter(h => h !== currentHost);
    chrome.storage.session.set({ sessionPause: updated }, () => {
      setTimeout(() => {
        chrome.runtime.sendMessage({ type: 'RESET_TAB_STATS', tabId: currentTabId, paused: isNowPaused }, () => {
          if (currentTabId) chrome.tabs.reload(currentTabId);
          window.close();
        });
      }, 60);
    });
  });
};

exclBtn.onclick = () => {
  if (!currentHost) return;
  chrome.storage.local.get(['whitelist'], (res) => {
    const list = Array.isArray(res.whitelist) ? res.whitelist : new Array();
    const isNowExcl = !list.includes(currentHost);
    const updated = isNowExcl ? list.concat(currentHost) : list.filter(h => h !== currentHost);
    chrome.storage.local.set({ whitelist: updated }, () => {
      setTimeout(() => {
        chrome.runtime.sendMessage({ type: 'RESET_TAB_STATS', tabId: currentTabId, paused: isNowExcl }, () => {
          if (currentTabId) chrome.tabs.reload(currentTabId);
          window.close();
        });
      }, 60);
    });
  });
};

pickerBtn.onclick = () => { if (currentTabId) { chrome.tabs.sendMessage(currentTabId, { type: 'START_PICKER' }).catch(() => {}); window.close(); } };
unlockBtn.onclick = () => { if (currentTabId) { chrome.tabs.sendMessage(currentTabId, { type: 'UNLOCK_SCROLL' }).catch(() => {}); window.close(); } };

resetBtn.onclick = () => {
  chrome.storage.local.get(['customBlocks'], (res) => {
    const map = res.customBlocks || {}; delete map[currentHost];
    chrome.storage.local.set({ customBlocks: map }, () => { if (currentTabId) chrome.tabs.reload(currentTabId); window.close(); });
  });
};

btnStd.onclick = () => chrome.storage.local.set({ mailRecs: 'standard' }, () => { if (currentTabId) chrome.tabs.reload(currentTabId); window.close(); });
btnMin.onclick = () => chrome.storage.local.set({ mailRecs: 'minimal' }, () => { if (currentTabId) chrome.tabs.reload(currentTabId); window.close(); });

exportBtn.onclick = () => {
  chrome.storage.local.get(['whitelist', 'trustedSites', 'customBlocks', 'mailRecs', 'sandboxHosts'], (data) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ucp-backup-v${chrome.runtime.getManifest().version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });
};

importBtn.onclick = () => importFile.click();
importFile.onchange = (e) => {
  const file = e.target.files.item(0);
  if (!file || file.size > 524288) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const raw = JSON.parse(ev.target.result);
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return;

      const cleanPayload = {};
      if (Array.isArray(raw.whitelist)) {
        cleanPayload.whitelist = Array.from(new Set(raw.whitelist.map(parseValidDomain).filter(Boolean))).slice(0, 500);
      }
      if (Array.isArray(raw.sandboxHosts)) { cleanPayload.sandboxHosts = Array.from(new Set(raw.sandboxHosts.map(parseValidDomain).filter(Boolean))).slice(0, 100); }
        /* trustedSites не импортируются из внешних файлов в целях безопасности (D4) */
      if (raw.mailRecs === 'standard' || raw.mailRecs === 'minimal') {
        cleanPayload.mailRecs = raw.mailRecs;
      }
      if (typeof raw.customBlocks === 'object' && raw.customBlocks !== null && !Array.isArray(raw.customBlocks)) {
        const cleanBlocks = {};
        Object.keys(raw.customBlocks).slice(0, 200).forEach(k => {
          const validHost = parseValidDomain(k);
          if (validHost && Array.isArray(raw.customBlocks[k])) {
            cleanBlocks[validHost] = raw.customBlocks[k].filter(s => typeof s === 'string' && s.length > 1 && s.length < 300 && !/^(\*|html|body|main|div|section|article|header|footer|nav)$/i.test(s.trim()) && !/(\*|:has\(|:is\(|:where\()/i.test(s)).slice(0, 50);
          }
        });
        cleanPayload.customBlocks = cleanBlocks;
      }

      chrome.storage.local.set(cleanPayload, () => {
        if (currentTabId) chrome.tabs.reload(currentTabId);
        window.close();
      });
    } catch (err) {
      importBtn.textContent = 'Ошибка файла';
      setTimeout(() => { importBtn.textContent = 'Загрузить'; }, 1500);
    }
  };
  reader.readAsText(file);
};

// Кнопка Безопасного предпросмотра в меню (v7.16.3)
(function() {
  const sBtn = document.getElementById('sandboxBtn');
  if (!sBtn) return;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || !tab.url || !tab.url.startsWith('http')) { sBtn.style.display = 'none'; return; }
    const host = new URL(tab.url).hostname.replace(/^www\./, '');
    chrome.storage.local.get(['sandboxHosts'], (res) => {
      const list = Array.isArray(res.sandboxHosts) ? res.sandboxHosts : [];
      const active = list.includes(host);
      if (active) {
        sBtn.textContent = 'Выйти из безопасного предпросмотра';
        sBtn.style.background = '#1d4ed8';
        sBtn.style.color = '#ffffff';
      }
      sBtn.onclick = () => {
        const next = active ? list.filter(h => h !== host) : [...new Set([...list, host])];
        chrome.storage.local.set({ sandboxHosts: next }, () => {
          chrome.tabs.reload(tab.id);
          window.close();
        });
      };
    });
  });
})();