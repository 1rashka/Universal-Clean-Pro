let isDisabled = false;
let isSafeMode = false;
let isDebugMode = false;
let scanTimer = null;
const host = location.hostname.toLowerCase().replace(/^www\./, '');
const isMailRu = host === 'mail.ru' || host.endsWith('.mail.ru');
const isAvito = host === 'avito.ru' || host.endsWith('.avito.ru');
const isSdamGia = host === 'sdamgia.ru' || host.endsWith('.sdamgia.ru');
const SAFE_MODE_DOMAINS = [
  'google.com', 'google.ru', 'chatgpt.com', 'openai.com', 'claude.ai',
  'qwen.ai', 'deepseek.com', 'grok.com', 'github.com', 'gitlab.com',
  'web.telegram.org', 'whatsapp.com', 'gosuslugi.ru', 'nalog.gov.ru',
  'sberbank.ru', 'tbank.ru', 'vtb.ru', 'alfabank.ru'
];
function checkIsSafeDomain(h) {
  return SAFE_MODE_DOMAINS.some(d => h === d || h.endsWith('.' + d));
}
const MAIL_SELECTORS = [
  'div[class]:has(> div > div > div > div[data-promo-id="right-column-noads"])',
  'div[class^="sc-"]:has(div.sc-1ymix5g)', 'div[class^="sc-"]:has(div.sc-12ipkfx)',
  'div.sc-dfyv1g', 'div[class]:has(> div > div > div > div.sc-hvsfq5)',
  'div.widget__container:has([data-mnemo][data-bem])', 'div.widget__container:has(> div.tv-widget)',
  'div.mediaTrendEmbed', 'div.tgb-wrapper__trap',
  'div[class]:has([data-bem]):has([data-mnemo]):has(canvas):not(:has(input, a[href*="news.mail.ru"], a[href*="e.mail.ru"], a[href*="cloud.mail.ru"]))'
];
const HOMOGLYPHS = { 'a':'а','e':'е','o':'о','p':'р','c':'с','y':'у','x':'х','k':'к','m':'м','t':'т','b':'в','h':'н','ĸ':'к' };
function normalizeText(str) {
  return str.toLowerCase().replace(/[\u200B-\u200D\uFEFF\s\u00A0"']+/g, '').replace(/[aeopcyxkmtbhĸ]/g, ch => HOMOGLYPHS[ch] || ch);
}
function isAdLabel(str) {
  if (!str || str.length > 35) return false;
  return /^(реклама.{0,8}|орекламодателе|скрытьрекламу|промо|продвинуто)$/.test(normalizeText(str));
}
function isProtectedElement(el) {
  if (!el || el.nodeType !== 1) return true;
  const tag = el.tagName;
  if (['BODY', 'HTML', 'MAIN', 'HEADER', 'NAV', 'FOOTER', 'FORM', 'ARTICLE', 'TEXTAREA', 'INPUT', 'SELECT'].includes(tag)) return true;
  if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') return true;
  if (el.matches('[role="textbox"], [role="search"], [role="combobox"], [role="main"], [role="dialog"], #app, #root, #__next')) return true;
  if (el.querySelector('textarea, input, select, [contenteditable="true"], [role="textbox"], [role="search"], [role="combobox"], nav, h1, form, article, a[href*="/feed"], a[href*="/im"], a[href*="/transport"], a[href*="/nedvizhimost"], [data-marker*="category"]')) return true;
  if (el.querySelectorAll('p').length > 2) return true;
  if ((el.innerText || '').trim().length > 450) return true;
  const rect = el.getBoundingClientRect();
  if (rect.height > window.innerHeight * 0.75) return true;
  if (rect.width > window.innerWidth * 0.85 && rect.height > window.innerHeight * 0.6) return true;
  return false;
}
function findAdContainer(el) {
  if (isAvito) {
    const item = el.closest('[data-marker="item"], div[class^="adv-"], div[class*="avito-ads-container"]');
    return (item && !isProtectedElement(item)) ? item : null;
  }
  let curr = el, best = el;
  for (let i = 0; i < 4; i++) {
    const parent = curr.parentElement || (curr.getRootNode() && curr.getRootNode().host);
    if (!parent || isProtectedElement(parent)) break;
    best = parent;
    curr = parent;
  }
  return !isProtectedElement(best) ? best : null;
}
const hiddenSet = new WeakSet();
const hiddenHistory = new Array();
let hiddenCount = 0;
function isInfoAboutAdsLink(el) {
  if (!el || isProtectedElement(el)) return true;
  if (el.querySelector && el.querySelector('iframe, video, ins.adsbygoogle, [id^="yandex_rtb_"], [id^="adfox_"]')) return false;
  const tag = (el.tagName || '').toUpperCase();
  if (['TD', 'TR', 'TH', 'TBODY', 'TABLE'].includes(tag)) return true;
  const hasMedia = el.querySelector && el.querySelector('img, svg, canvas, object, embed');
  const links = new Array();
  if (el.matches && el.matches('a[href]')) links.push(el);
  if (el.querySelectorAll) links.push(...el.querySelectorAll('a[href]'));
  if (links.length === 0 && !hasMedia) return true;
  return links.length > 0 && !hasMedia && links.every((a) => {
    const href = a.getAttribute('href') || '';
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return true;
    try {
      const u = new URL(href, location.href);
      return !/erid=|yclid=|gclid=|utm_medium=cpc|utm_campaign=|an\.yandex|direct\.yandex|adfox|doubleclick|adsystem/i.test(u.href);
    } catch (e) { return true; }
  });
}
function hideEl(el, isCustom = false, customSelector = null) {
  if (!el || hiddenSet.has(el)) return;
  if (!isCustom && (isInfoAboutAdsLink(el) || isProtectedElement(el))) return;
  if (!isDebugMode) el.style.setProperty('display', 'none', 'important');
  el.dataset.ucpHidden = '1';
  if (isCustom) el.dataset.ucpCustom = '1';
  hiddenSet.add(el);
  hiddenCount += 1;
  hiddenHistory.push({ el, isCustom, selector: customSelector });
}
function undoLastHidden() {
  while (hiddenHistory.length > 0) {
    const item = hiddenHistory.pop();
    if (!item || !item.el) continue;
    item.el.style.removeProperty('display');
    delete item.el.dataset.ucpHidden;
    delete item.el.dataset.ucpCustom;
    hiddenSet.delete(item.el);
    if (hiddenCount > 0) hiddenCount -= 1;
    if (item.isCustom && item.selector) {
      chrome.storage.local.get(['customBlocks'], (res) => {
        const map = res.customBlocks || {};
        if (Array.isArray(map[host])) {
          map[host] = map[host].filter(s => s !== item.selector);
          savedCustomSelectors = map[host];
          chrome.storage.local.set({ customBlocks: map });
        }
      });
    }
    return { ok: true, remaining: hiddenHistory.length };
  }
  return { ok: false, remaining: 0 };
}
function setDebugMode(enabled) {
  isDebugMode = !!enabled;
  document.documentElement.classList.toggle('ucp-debug', isDebugMode);
  document.querySelectorAll('[data-ucp-hidden="1"], [data-ucp-custom="1"]').forEach(el => {
    if (isDebugMode) el.style.removeProperty('display');
    else el.style.setProperty('display', 'none', 'important');
  });
}
function scanRoot(root) {
  if (!root || isSafeMode) return;
  root.querySelectorAll('a[href*="erid="], a[href*="erid%3D"], [data-ad], [data-ad-view]').forEach(el => hideEl(findAdContainer(el)));
  root.querySelectorAll('span, div, a, p, small').forEach(el => {
    if (el.children.length > 3) return;
    const raw = el.innerText || el.textContent || '';
    if (isAdLabel(raw) && el.offsetParent !== null) hideEl(findAdContainer(el));
  });
  root.querySelectorAll('div, section, aside').forEach(el => { if (el.shadowRoot) scanRoot(el.shadowRoot); });
}
function hideAnnoyingPopups() {
  if (isDisabled || isSafeMode || isMailRu) return;
  let hidPopup = false;
  document.querySelectorAll('div, section, aside').forEach(el => {
    if (hiddenSet.has(el) || el.offsetHeight === 0 || el.offsetHeight > 220 || isProtectedElement(el)) return;
    const st = getComputedStyle(el);
    if (st.position !== 'fixed' && st.position !== 'sticky') return;
    const h = el.getBoundingClientRect().height;
    if (h === 0 || h > 220) return;
    const txt = (el.innerText || '').toLowerCase();
    if (/рекомендательные технологии|разрешите определить.*местоположение/.test(txt)) {
      hideEl(el);
      hidPopup = true;
    }
  });
  if (hidPopup) setTimeout(unlockPageScroll, 120);
}
let savedCustomSelectors = new Array();
function applySavedCustom() {
  savedCustomSelectors.forEach(sel => {
    try {
      document.querySelectorAll(sel).forEach(el => {
        if (el.dataset.ucpCustom !== '1') hideEl(el, true, sel);
      });
    } catch (e) {}
  });
}
let videoTimer = null;
function autoSkipVideoAds() {
  if (isDisabled) return;
  const videos = document.querySelectorAll('video');
  if (videos.length === 0) return;
  const skipSelectors = [
    '.ytp-ad-skip-button', '.ytp-ad-skip-button-modern', '.ytp-skip-ad-button',
    '[class*="skip-ad"]', '[class*="skipAd"]', '[class*="ad-skip"]',
    'button[aria-label*="Пропустить"]', 'button[aria-label*="Skip"]'
  ];
  videos.forEach(vid => {
    const playerBox = vid.closest('[class*="player"], [id*="player"], [class*="video"], .html5-video-player') || vid.parentElement;
    if (!playerBox) return;
    for (const sel of skipSelectors) {
      try {
        const btn = playerBox.querySelector(sel);
        if (btn && btn.offsetParent !== null) { btn.click(); return; }
      } catch (e) {}
    }
    playerBox.querySelectorAll('button, div[role="button"], span').forEach(el => {
      if (el.children.length > 2 || el.offsetParent === null) return;
      const txt = (el.innerText || '').trim();
      if (/^(Пропустить|Пропустить рекламу|Skip|Skip Ad|Skip Ads)$/i.test(txt)) el.click();
    });
  });
}
function watchVideoAds() {
  if (isDisabled || videoTimer) return;
  if (document.querySelector('video')) {
    videoTimer = setInterval(() => {
      if (isDisabled || !document.querySelector('video')) {
        clearInterval(videoTimer);
        videoTimer = null;
        return;
      }
      autoSkipVideoAds();
    }, 900);
  }
}
function hideSvelteMailWidgets() {
  if (!isMailRu || isDisabled || !document.documentElement.classList.contains('ucp-hide-recs')) return;
  document.querySelectorAll('.widgets-wrapper, .info-widgets, [class*="widgets-wrapper"], [class*="info-widgets"]').forEach((el) => {
    if (el && !isProtectedElement(el)) hideEl(el);
  });
}
function hideClosedShadowFeed() {
  if (!isMailRu || isDisabled || !document.documentElement.classList.contains('ucp-hide-recs')) return;
  document.querySelectorAll('div, section, aside').forEach((el) => {
    if (isProtectedElement(el) || el.querySelector('a')) return;
    const rect = el.getBoundingClientRect();
    if (rect.top > 320 && rect.width > 450 && rect.height > 250 && (el.innerText || '').trim().length === 0) hideEl(el);
  });
}
function nukeMailRuZenTabsAndFeed() {
  if (!isMailRu || isDisabled || !document.documentElement.classList.contains('ucp-hide-recs')) return;
  document.querySelectorAll('div, section').forEach((el) => {
    if (isProtectedElement(el)) return;
    const rect = el.getBoundingClientRect();
    if (rect.top > 300 && rect.height > 200 && rect.width > 500) {
      const t = el.textContent || '';
      if (t.includes('Дзен') && t.includes('читали')) hideEl(el);
    }
  });
}
function hideMailRuZenIframe() {
  if (!isMailRu || isDisabled || !document.documentElement.classList.contains('ucp-hide-recs')) return;
  document.querySelectorAll('iframe').forEach((f) => {
    const rect = f.getBoundingClientRect();
    if (rect.top > 250 && rect.width > 400) {
      hideEl(f);
      if (f.parentElement && f.parentElement.children.length <= 2 && !isProtectedElement(f.parentElement)) hideEl(f.parentElement);
    }
  });
}
function killInReadVideoAds() {
  if (isDisabled || isSafeMode || isSdamGia) return;
  document.querySelectorAll('video').forEach((v) => {
    let box = v.parentElement;
    for (let i = 0; i < 6 && box && box !== document.body; i++) {
      if (isProtectedElement(box) || box.querySelector('table, h1, h2')) break;
      const txt = (box.innerText || '').trim();
      const rect = box.getBoundingClientRect();
      if (rect.height > 120 && rect.height < 550 && /(^|\s)реклама(\s|$)/i.test(txt)) {
        hideEl(box);
        break;
      }
      box = box.parentElement;
    }
  });
}
function collapseEmptyAdWrappers() {
  if (isDisabled || isSafeMode || isSdamGia) return;
  document.querySelectorAll('div, center, tr').forEach((box) => {
    if (hiddenSet.has(box) || isProtectedElement(box)) return;
    if (box.querySelector('a, img, button, table, h1, h2, h3, p, ul, ol, video, canvas')) return;
    const rect = box.getBoundingClientRect();
    if (rect.width >= 200 && rect.height >= 90 && rect.height <= 450) {
      const text = (box.innerText || '').trim();
      const hasHiddenChild = box.querySelector('[style*="display: none"], [id^="yandex_rtb_"], [id^="adfox_"], ins.adsbygoogle, iframe, #instreamroll');
      const hasFixedHeight = box.style.height || box.style.minHeight || box.getAttribute('height');
      if (text.length === 0 && (hasHiddenChild || hasFixedHeight)) hideEl(box);
    }
  });
}
function collapseEmptyAvitoCells() {
  if (!isAvito || isDisabled) return;
  document.querySelectorAll('[data-marker="item"], [class*="items-item-"], [class*="iva-item-root"]').forEach((cell) => {
    if (hiddenSet.has(cell) || isProtectedElement(cell)) return;
    const hasVisibleLink = Array.from(cell.querySelectorAll('a[href]')).some(a => getComputedStyle(a).display !== 'none' && a.offsetHeight > 0);
    const hasAdBadge = /реклама|промо/i.test(cell.innerText || '') && cell.innerText.length < 120;
    if (!hasVisibleLink || hasAdBadge) hideEl(cell);
  });
}
function scanPage() {
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
  if (isDisabled || isSdamGia) return;
  applySavedCustom();
  watchVideoAds();
  if (isMailRu) {
    hideMailRuZenIframe();
    nukeMailRuZenTabsAndFeed();
    hideClosedShadowFeed();
    hideSvelteMailWidgets();
    let count = hiddenCount;
    MAIL_SELECTORS.forEach(sel => { try { count += document.querySelectorAll(sel).length; } catch (e) {} });
    chrome.runtime.sendMessage({ type: 'UCP_COUNT', count, isFrame: window.top !== window.self }).catch(() => {});
    return;
  }
  if (!isSafeMode) {
    collapseEmptyAvitoCells();
    collapseEmptyAdWrappers();
    killInReadVideoAds();
    scanRoot(document.body);
    hideAnnoyingPopups();
  }
  let cssBlocked = 0;
  if (!isSafeMode) {
    document.querySelectorAll('[id^="yandex_rtb_"], [id^="adfox_"], ins.adsbygoogle, div[class^="adv-"]').forEach(el => {
      if (!hiddenSet.has(el) && !isProtectedElement(el)) cssBlocked++;
    });
  }
  const blocked = hiddenCount + cssBlocked;
  chrome.runtime.sendMessage({ type: 'UCP_COUNT', count: blocked, isFrame: window.top !== window.self }).catch(() => {});
}
function scheduleScan() {
  if (isDisabled) return;
  clearTimeout(scanTimer);
  scanTimer = setTimeout(() => {
    if ('requestIdleCallback' in window) requestIdleCallback(scanPage, { timeout: 1000 });
    else scanPage();
  }, 500);
}
function unlockPageScroll() {
  const htmlOverflow = getComputedStyle(document.documentElement).overflow;
  const bodyOverflow = document.body ? getComputedStyle(document.body).overflow : '';
  const wasLocked = htmlOverflow === 'hidden' || bodyOverflow === 'hidden';
  document.documentElement.style.setProperty('overflow', 'auto', 'important');
  if (document.body) {
    document.body.style.setProperty('overflow', 'auto', 'important');
    document.body.style.setProperty('position', 'static', 'important');
  }
  document.documentElement.style.setProperty('position', 'static', 'important');
  if (!wasLocked) return;
  document.querySelectorAll('div, section, aside').forEach(el => {
    const st = getComputedStyle(el);
    if ((st.position === 'fixed' || st.position === 'sticky') && parseInt(st.zIndex, 10) > 100) {
      const r = el.getBoundingClientRect();
      if (r.width > window.innerWidth * 0.7 && r.height > window.innerHeight * 0.6) {
        if (!el.querySelector('video, nav, input, textarea, [contenteditable="true"]') && (el.innerText || '').length < 600) {
          hideEl(el);
        }
      }
    }
  });
}
function getUniqueSelector(el) {
  if (el.id && !/\d{4,}/.test(el.id)) return '#' + CSS.escape(el.id);
  const path = new Array();
  let curr = el;
  while (curr && curr.nodeType === 1 && curr.tagName !== 'BODY') {
    let sel = curr.tagName.toLowerCase();
    const sibs = Array.from(curr.parentElement ? curr.parentElement.children : new Array()).filter(e => e.tagName === curr.tagName);
    if (sibs.length > 1) sel += ':nth-of-type(' + (sibs.indexOf(curr) + 1) + ')';
    path.unshift(sel);
    curr = curr.parentElement;
  }
  return path.join(' > ');
}
function startPicker() {
  if (!document.body) return;
  let lastEl = null;
  const overlay = document.createElement('div');
  Object.assign(overlay.style, {
    position: 'fixed', pointerEvents: 'none', border: '2px solid #059669',
    background: 'rgba(16,185,129,0.2)', zIndex: '2147483647', transition: 'all 0.05s'
  });
  document.body.appendChild(overlay);
  const onMove = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el === overlay || el === document.body || el === document.documentElement) return;
    lastEl = el;
    const r = el.getBoundingClientRect();
    const isWarn = isProtectedElement(el);
    Object.assign(overlay.style, {
      top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px',
      borderColor: isWarn ? '#dc2626' : '#059669',
      background: isWarn ? 'rgba(220,38,38,0.2)' : 'rgba(16,185,129,0.2)'
    });
  };
  const cleanup = () => {
    overlay.remove();
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
  };
  const onClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (lastEl) {
      if (isProtectedElement(lastEl) && !confirm('Этот элемент содержит поле ввода или важную часть страницы. Всё равно скрыть?')) {
        cleanup();
        return;
      }
      const sel = getUniqueSelector(lastEl);
      hideEl(lastEl, true, sel);
      chrome.storage.local.get(['customBlocks'], (res) => {
        const map = res.customBlocks || {};
        if (!Array.isArray(map[host])) map[host] = new Array();
        if (!map[host].includes(sel)) map[host].push(sel);
        savedCustomSelectors = map[host];
        chrome.storage.local.set({ customBlocks: map });
      });
    }
    cleanup();
  };
  const onKey = (e) => { if (e.key === 'Escape') cleanup(); };
  document.addEventListener('mousemove', onMove, true);
  document.addEventListener('click', onClick, true);
  document.addEventListener('keydown', onKey, true);
}
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg) return;
  if (msg.type === 'START_PICKER' && !isDisabled && window.top === window.self) startPicker();
  if (msg.type === 'UNLOCK_SCROLL') unlockPageScroll();
  if (msg.type === 'UNDO_HIDDEN') {
    sendResponse(undoLastHidden());
    return true;
  }
  if (msg.type === 'TOGGLE_DEBUG') {
    setDebugMode(msg.enabled);
    sendResponse({ debug: isDebugMode });
    return true;
  }
  if (msg.type === 'GET_PAGE_STATE') {
    sendResponse({ safeMode: isSafeMode, debug: isDebugMode, undoCount: hiddenHistory.length });
    return true;
  }
});
chrome.runtime.sendMessage({ type: 'CHECK_PAUSED', url: location.href }, (resp) => {
  if (resp && resp.disabled) {
    isDisabled = true;
    document.documentElement.classList.add('ucp-disabled');
    return;
  }
  chrome.storage.local.get(['mailRecs', 'customBlocks', 'safeModeHosts'], (res) => {
    const userSafeHosts = Array.isArray(res.safeModeHosts) ? res.safeModeHosts : new Array();
    if (checkIsSafeDomain(host) || userSafeHosts.includes(host)) {
      isSafeMode = true;
      document.documentElement.classList.add('ucp-safe-mode');
    }
    if (isMailRu && res.mailRecs === 'minimal') {
      document.documentElement.classList.add('ucp-hide-recs');
    }
    savedCustomSelectors = Array.isArray((res.customBlocks || {})[host]) ? res.customBlocks[host] : new Array();
    scheduleScan();
    const obs = new MutationObserver(scheduleScan);
    if (document.body) {
      obs.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'href', 'data-ad', 'data-ad-view']
      });
    }
  });
});
if (isMailRu) {
  let t = 0;
  const iv = setInterval(() => {
    if (++t > 16 || isDisabled) { clearInterval(iv); return; }
    hideMailRuZenIframe();
    nukeMailRuZenTabsAndFeed();
    hideClosedShadowFeed();
    hideSvelteMailWidgets();
  }, 500);
}
