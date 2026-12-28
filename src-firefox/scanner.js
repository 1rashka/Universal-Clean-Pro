let isDisabled = false;
let scanTimer = null;
const host = location.hostname.replace(/^www\./, '');
const isMailRu = host === 'mail.ru' || host.endsWith('.mail.ru');
const isAvito = host === 'avito.ru' || host.endsWith('.avito.ru'); const isSdamGia = host === 'sdamgia.ru' || host.endsWith('.sdamgia.ru'); 

const MAIL_SELECTORS = [
  'div[class]:has(> div > div > div > div[data-promo-id="right-column-noads"])',
  'div[class^="sc-"]:has(div.sc-1ymix5g)', 'div[class^="sc-"]:has(div.sc-12ipkfx)',
  'div.sc-dfyv1g', 'div[class]:has(> div > div > div > div.sc-hvsfq5)',
  'div.widget__container:has([data-mnemo][data-bem])', 'div.widget__container:has(> div.tv-widget)',
  'div.mediaTrendEmbed', 'div.tgb-wrapper__trap',
  'div[class]:has([data-bem]):has([data-mnemo]):has(canvas):not(:has(input, a[href*="news.mail.ru"], a[href*="e.mail.ru"], a[href*="cloud.mail.ru"]))'
];

const HOMOGLYPHS = { 'a':'а','e':'е','o':'о','p':'р','c':'с','y':'у','x':'х','k':'к','m':'м','t':'т','b':'в','h':'н','ĸ':'к', 'i':'і', 'j':'ј', 's':'ѕ', 'g':'ɡ' };
function normalizeText(str) {
  return str.toLowerCase().replace(/[\u200B-\u200D\uFEFF\s\u00A0"']+/g, '').replace(/[aeopcyxkmtbhĸ]/g, ch => HOMOGLYPHS[ch] || ch);
}

function isAdLabel(str) {
  if (!str || str.length > 35) return false;
  return /^(реклама.{0,8}|орекламодателе|скрытьрекламу|промо|продвинуто)$/.test(normalizeText(str));
}

function isSafeToHide(el) {
  if (!el || ['BODY', 'HTML', 'MAIN', 'HEADER', 'NAV', 'FOOTER', 'FORM', 'ARTICLE'].includes(el.tagName)) return false;
  if (el.querySelector('nav, h1, form, article, a[href*="/feed"], a[href*="/im"], a[href*="/transport"], a[href*="/nedvizhimost"], [data-marker*="category"], input[type="search"], input[type="text"], input[type="password"]')) return false;
  if (el.querySelectorAll('p').length > 2) return false;
  if (el.getBoundingClientRect().height > window.innerHeight * 0.75) return false;
  return true;
}

function findAdContainer(el) {
  if (isAvito) {
    const item = el.closest('[data-marker="item"], div[class^="adv-"], div[class*="avito-ads-container"]');
    return (item && isSafeToHide(item)) ? item : null;
  }
  let curr = el, best = el;
  for (let i = 0; i < 4; i++) {
    const parent = curr.parentElement || (curr.getRootNode() && curr.getRootNode().host);
    if (!parent || !isSafeToHide(parent)) break;
    best = parent; curr = parent;
  }
  return best;
}

const hiddenSet = new WeakSet();
let hiddenCount = 0;
function isInfoAboutAdsLink(el) {
  if (!el) return false;
  if (el.matches && el.matches('textarea, input, [role="search"], [role="combobox"]')) return true;
  if (el.querySelector && el.querySelector('textarea, input, [role="search"], [role="combobox"]')) return true;
  const a = el.matches && el.matches('a[href]') ? el : (el.querySelector && el.querySelectorAll('a[href]').length === 1 ? el.querySelector('a[href]') : null);
  if (!a) return false;
  const txt = (a.innerText || '').trim();
  const href = a.getAttribute('href') || '';
  return /^(реклама на сайте|о рекламе|о рекламодателе|размещение рекламы|about ads|adchoices)$/i.test(txt) || /\/advert\//i.test(href);
}
function hideEl(el) {
  if (isInfoAboutAdsLink(el)) return;
  if (el && !hiddenSet.has(el) && isSafeToHide(el)) {
    el.style.setProperty("display", "none", "important");
    hiddenSet.add(el);
    hiddenCount += 1;
  }
}

function scanRoot(root) {
  if (!root) return;
  root.querySelectorAll('a[href*="erid="], a[href*="erid%3D"], [data-ad], [data-ad-view]').forEach(el => hideEl(findAdContainer(el)));
  root.querySelectorAll('span, div, a, p, small').forEach(el => {
    if (el.children.length > 3) return;
    const raw = el.innerText || el.textContent || '';
    if (isAdLabel(raw) && el.offsetParent !== null) hideEl(findAdContainer(el));
  });
  root.querySelectorAll('div, section, aside, article').forEach(el => { if (el.shadowRoot) scanRoot(el.shadowRoot); });
}

function hideAnnoyingPopups() {
  if (isDisabled || isMailRu) return;
  document.querySelectorAll('div, section, aside').forEach(el => {
    if (hiddenSet.has(el) || el.offsetHeight === 0 || el.offsetHeight > 220) return; const st = getComputedStyle(el);
    if (st.position !== 'fixed' && st.position !== 'sticky') return;
    const h = el.getBoundingClientRect().height;
    if (h === 0 || h > 220) return;
    const txt = (el.innerText || '').toLowerCase();
    if (/рекомендательные технологии|разрешите определить.*местоположение/.test(txt) && !el.querySelector('input, nav, form')) {
      el.style.setProperty("display", "none", "important");
      hiddenSet.add(el); hiddenCount += 1;
    }
  });
}
let savedCustomSelectors = new Array();
function applySavedCustom() {
  savedCustomSelectors.forEach(sel => {
    try {
      document.querySelectorAll(sel).forEach(el => {
        if (el.dataset.ucpCustom !== '1') {
          el.style.setProperty('display', 'none', 'important');
          el.dataset.ucpCustom = '1';
        }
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
      if (/^(Пропустить|Пропустить рекламу|Skip|Skip Ad|Skip Ads)$/i.test(txt)) {
        el.click();
      }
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
    if (el && el !== document.body && el !== document.documentElement) {
      el.style.setProperty('display', 'none', 'important');
    }
  });
}
function hideClosedShadowFeed() {
  if (!isMailRu || isDisabled || !document.documentElement.classList.contains('ucp-hide-recs')) return;
  document.querySelectorAll('div, section, aside').forEach((el) => {
    if (el === document.body || el === document.documentElement) return;
    if (el.querySelector('input, form, nav, header, a')) return;
    const rect = el.getBoundingClientRect();
    if (rect.top > 320 && rect.width > 450 && rect.height > 250) {
      if ((el.innerText || '').trim().length === 0) {
        el.style.setProperty('display', 'none', 'important');
      }
    }
  });
}
function nukeMailRuZenTabsAndFeed() {
  if (!isMailRu || isDisabled || !document.documentElement.classList.contains('ucp-hide-recs')) return;
  document.querySelectorAll('div, section').forEach((el) => {
    if (el === document.body || el === document.documentElement) return;
    if (el.querySelector('input[type="text"], input[type="search"]')) return;
    const rect = el.getBoundingClientRect();
    if (rect.top > 300 && rect.height > 200 && rect.width > 500) {
      const t = el.textContent || '';
      if (t.includes('Дзен') && t.includes('читали')) {
        el.style.setProperty('display', 'none', 'important');
      }
    }
  });
}
function hideMailRuZenIframe() {
  if (!isMailRu || isDisabled || !document.documentElement.classList.contains('ucp-hide-recs')) return;
  document.querySelectorAll('iframe').forEach((f) => {
    const rect = f.getBoundingClientRect();
    if (rect.top > 250 && rect.width > 400) {
      hideEl(f);
      if (f.parentElement && f.parentElement.children.length <= 2) hideEl(f.parentElement);
    }
  });
}
function killInReadVideoAds() {
  if (isDisabled || isSdamGia) return;
  document.querySelectorAll('video').forEach((v) => {
    let box = v.parentElement;
    for (let i = 0; i < 6 && box && box !== document.body; i++) {
      if (box.querySelector('main, article, form, input, table, h1, h2')) break;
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
  if (isDisabled || isSdamGia || /(^|\.)(google|yandex|ya)\.(com|ru)$/i.test(location.hostname)) return;
  document.querySelectorAll('div, center, tr').forEach((box) => {
    if (hiddenSet.has(box) || box === document.body || box === document.documentElement) return;
    if (box.querySelector('a, img, input, textarea, select, button, form, table, h1, h2, h3, p, ul, ol, video, canvas, [role="search"], [role="combobox"], [contenteditable="true"]')) return;
    const rect = box.getBoundingClientRect();
    if (rect.width >= 200 && rect.height >= 90 && rect.height <= 450) {
      const text = (box.innerText || '').trim();
      const hasHiddenChild = box.querySelector('[style*="display: none"], [id^="yandex_rtb_"], [id^="adfox_"], ins.adsbygoogle, iframe, #instreamroll');
      const hasFixedHeight = box.style.height || box.style.minHeight || box.getAttribute('height');
      if (text.length === 0 && (hasHiddenChild || hasFixedHeight)) {
        hideEl(box);
      }
    }
  });
}

function collapseEmptyAvitoCells() {
  if (!isAvito || isDisabled) return;
  document.querySelectorAll('[data-marker="item"], [class*="items-item-"], [class*="iva-item-root"]').forEach((cell) => {
    if (hiddenSet.has(cell)) return;
    const hasVisibleLink = Array.from(cell.querySelectorAll('a[href]')).some(a => getComputedStyle(a).display !== 'none' && a.offsetHeight > 0);
    const hasAdBadge = /реклама|промо/i.test(cell.innerText || '') && cell.innerText.length < 120;
    if (!hasVisibleLink || hasAdBadge) {
      cell.style.setProperty('display', 'none', 'important');
      hiddenSet.add(cell);
    }
  });
}



function scanPage() {
  if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.id) return;
  collapseEmptyAvitoCells();
  collapseEmptyAdWrappers();
  killInReadVideoAds();
  if (isSdamGia) return;
  hideMailRuZenIframe();
  nukeMailRuZenTabsAndFeed();
  hideClosedShadowFeed();
  hideSvelteMailWidgets();
  if (isDisabled || isSdamGia) return;
  applySavedCustom();
  watchVideoAds();

  if (isMailRu) {
    let count = 0;
    MAIL_SELECTORS.forEach(sel => { try { count += document.querySelectorAll(sel).length; } catch (e) {} });
    try { if (chrome.runtime && chrome.runtime.id) chrome.runtime.sendMessage({ type: 'UCP_COUNT', count, isFrame: window.top !== window.self }).catch(() => {}); } catch (e) {}
    return;
  }
  scanRoot(document.body);
  hideAnnoyingPopups();
  let cssBlocked = 0; document.querySelectorAll("[data-ucp-custom=\"1\"], [id^=\"yandex_rtb_\"], [id^=\"adfox_\"], ins.adsbygoogle, div[class^=\"adv-\"]").forEach(el => { if (!hiddenSet.has(el)) cssBlocked++; }); const blocked = hiddenCount + cssBlocked; chrome.runtime.sendMessage({ type: "UCP_COUNT", count: blocked, isFrame: window.top !== window.self }).catch(() => {});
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
        if (!el.querySelector('video, nav, input[type="search"]') && (el.innerText || '').length < 600) {
          el.style.setProperty("display", "none", "important");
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

function startPicker() { if (!document.body) return;
  let lastEl = null;
  const overlay = document.createElement('div');
  Object.assign(overlay.style, { position: 'fixed', pointerEvents: 'none', border: '2px solid #059669', background: 'rgba(16,185,129,0.2)', zIndex: '2147483647', transition: 'all 0.05s' });
  document.body.appendChild(overlay);

  const onMove = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el === overlay || el === document.body || el === document.documentElement) return;
    lastEl = el;
    const r = el.getBoundingClientRect();
    Object.assign(overlay.style, { top: r.top + 'px', left: r.left + 'px', width: r.width + 'px', height: r.height + 'px' });
  };
  const cleanup = () => {
    overlay.remove();
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
  };
  const onClick = (e) => {
    e.preventDefault(); e.stopPropagation();
    if (lastEl) {
      const sel = getUniqueSelector(lastEl);
      lastEl.style.setProperty("display", "none", "important"); lastEl.dataset.ucpCustom = "1";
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

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg) return;
  if (msg.type === 'START_PICKER' && !isDisabled && window.top === window.self) startPicker();
  if (msg.type === 'UNLOCK_SCROLL') unlockPageScroll();
});

chrome.runtime.sendMessage({ type: 'CHECK_PAUSED', url: location.href }, (resp) => {
  if (resp && resp.disabled) {
    isDisabled = true;
    document.documentElement.classList.add('ucp-disabled');
    return;
  }

  chrome.storage.local.get(['mailRecs', 'customBlocks'], (res) => {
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

// === RuTracker Ad Cleaner (v7.26.3) ===
(function cleanRuTracker() {
  if (!location.hostname.includes('rutracker.')) return;
  const run = () => {
    const selectors = [
      '#bn-top-block',
      '[id^="bn-"]',
      '.bn-idx',
      '.bn-block',
      'a.p-ext-link[href*="viewtopic.php?t="]',
      'img[src*="rutrk.org"]'
    ];
    document.querySelectorAll(selectors.join(',')).forEach((el) => {
      if (el.tagName === 'A' && !el.querySelector('img')) return;
      const wrap = el.closest('td.tCenter.w100') || el.closest('div[style*="padding: 6px"]') || el;
      wrap.style.setProperty('display', 'none', 'important');
      wrap.remove();
    });
  };
  run();
  new MutationObserver(run).observe(document.documentElement, { childList: true, subtree: true });
})();