(function() {
  const isSubFrame = window.top !== window.self;

  const TRUSTED_BRANDS = [
    'sberbank.ru', 'online.sberbank.ru', 'tbank.ru', 'tinkoff.ru', 'vtb.ru', 'alfabank.ru',
    'gazprombank.ru', 'raiffeisen.ru', 'sovcombank.ru', 'gosuslugi.ru', 'esia.gosuslugi.ru',
    'nalog.gov.ru', 'mos.ru', 'pochta.ru', 'rzd.ru', 'aeroflot.ru',
    'mail.ru', 'e.mail.ru', 'cloud.mail.ru', 'vk.com', 'vk.ru', 'id.vk.com', 'ok.ru',
    'yandex.ru', 'ya.ru', 'yandex.net', 'yastatic.net', 'yandexcloud.net', 'yandex.com', 'yandex.by', 'yandex.kz', 'passport.yandex.ru', 'dzen.ru', 'kinopoisk.ru',
    'avito.ru', 'ozon.ru', 'wildberries.ru', 'wb.ru', 'market.yandex.ru', 'megamarket.ru',
    'drom.ru', 'auto.ru', 'cian.ru', 'hh.ru', 'telegram.org', 'web.telegram.org',
    'whatsapp.com', 'google.com', 'youtube.com', 'github.com', 'github.io', 'githubusercontent.com'];

  const MULTI_TLDS = ['co.uk', 'org.uk', 'gov.uk', 'com.ru', 'net.ru', 'org.ru', 'gov.ru', 'msk.ru', 'spb.ru', 'com.ua', 'com.kz', 'com.by', 'com.tr'];
  const RISKY_TLDS = ['.xyz', '.top', '.click', '.tk', '.ml', '.ga', '.cf', '.gq', '.buzz', '.work', '.monster', '.rest', '.cam', '.icu', '.vip', '.loan', '.win'];

  function extractBaseInfo(hostname) {
    const parts = hostname.split('.');
    if (parts.length < 2) return { baseDomain: hostname, baseName: hostname };
    const lastTwo = parts.slice(-2).join('.');
    if (MULTI_TLDS.includes(lastTwo) && parts.length >= 3) {
      return { baseDomain: parts.slice(-3).join('.'), baseName: parts[parts.length - 3] };
    }
    return { baseDomain: lastTwo, baseName: parts[parts.length - 2] };
  }

  function levenshtein(a, b) {
    if (a.length === 0) return b.length;
    if (b.length === 0) return a.length;
    const matrix = Array.from({ length: b.length + 1 }, (_, i) => [i]);
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        const cost = b[i - 1] === a[j - 1] ? 0 : 1;
        matrix[i][j] = Math.min(matrix[i - 1][j] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j - 1] + cost);
      }
    }
    return matrix[b.length][a.length];
  }

  function checkSiteSafety() {
    const _h = location.hostname.toLowerCase(); if (_h === 'github.io' || _h.endsWith('.github.io') || _h.endsWith('.githubusercontent.com')) return { status: 'safe' };
    const rawHost = location.hostname.toLowerCase().replace(/^www\./, '');
    if (!rawHost || rawHost === 'localhost' || /^127\.|^192\.168\.|^10\./.test(rawHost)) {
      return { status: 'safe', reason: 'Локальный адрес' };
    }

    const hasPassword = !!document.querySelector('input[type="password"]');
    const hasCardInput = !!document.querySelector('input[autocomplete*="cc-"], input[name*="card"], input[placeholder*="карт" i]');

    // Критическая проверка HTTP выполняется ДО доверенных брендов (защита от MITM/подмены)
    if (location.protocol === 'http:' && (hasPassword || hasCardInput)) {
      return { status: 'danger', reason: 'Незащищённое соединение (HTTP) на странице с вводом пароля или карты' };
    }

    const isOfficial = TRUSTED_BRANDS.some(b => rawHost === b || rawHost.endsWith('.' + b));
    if (isOfficial) {
      return { status: 'safe', reason: 'Официальный проверенный домен' };
    }

    const { baseDomain, baseName } = extractBaseInfo(rawHost);
    const hostLabels = rawHost.split('.');

    // Проверка на Punycode в сочетании с формами ввода или брендами
    if (rawHost.includes('xn--') && (hasPassword || hasCardInput)) {
      return { status: 'danger', reason: 'Обнаружен Punycode-домен (возможна визуальная подмена букв)' };
    }

    // Проверка на сайт-клон по расстоянию Левенштейна и точным сегментам домена
    for (const brand of TRUSTED_BRANDS) {
      const bInfo = extractBaseInfo(brand);
          if (['vk', 'ok', 'ya'].includes(bInfo.baseName) && baseName !== bInfo.baseName && (baseName.startsWith(bInfo.baseName) || baseName.endsWith(bInfo.baseName)) && baseName.length <= 3 && (hasPassword || hasCardInput)) {
      return { status: 'danger', reason: `Возможный клон короткого бренда «${bInfo.baseName}» на странице ввода данных.` };
    }
    if (bInfo.baseName.length >= 5 && baseDomain !== bInfo.baseDomain) {
        const maxAllowedDist = bInfo.baseName.length >= 6 ? 2 : 1;
      if (Math.abs(baseName.length - bInfo.baseName.length) > maxAllowedDist) continue;
      const dist = levenshtein(baseName, bInfo.baseName);
        const maxDist = bInfo.baseName.length >= 6 ? 2 : 1; if (dist > 0 && dist <= maxDist) {
          return { status: 'danger', reason: `Возможный сайт-клон! Очень похож на официальный ${bInfo.baseDomain}` };
        }
        const usesBrandSegment = hostLabels.some(seg => seg === bInfo.baseName || seg.startsWith(bInfo.baseName + '-') || seg.endsWith('-' + bInfo.baseName));
        if (usesBrandSegment && !(bInfo.baseName === 'google' && window.top !== window.self)) {
          return { status: 'danger', reason: `Подозрительный домен: использует имя «${bInfo.baseName}» на стороннем сайте` };
        }
      }
    }

    const hasRiskyTld = RISKY_TLDS.some(tld => rawHost.endsWith(tld));
    if (hasRiskyTld && (hasPassword || hasCardInput)) {
      return { status: 'danger', reason: 'Подозрительная доменная зона с формой ввода пароля или карты' };
    }

    return { status: 'safe', reason: 'Локальная проверка: признаков фишинга не найдено' };
  }

  let bannerShown = false, guardObs = null;
  function showWarningBanner(result, host) {
    if (isSubFrame || bannerShown || !document.body) return;
    bannerShown = true;

    const container = document.createElement('div'); container.id = 'ucp-warning-banner';
    const shadow = container.attachShadow({ mode: 'closed' });

    const bar = document.createElement('div');
    Object.assign(bar.style, {
      position: 'fixed', top: '0', left: '0', right: '0', zIndex: '2147483647',
      background: result.status === 'danger' ? '#dc2626' : '#d97706',
      color: '#fff', fontFamily: 'system-ui, sans-serif', fontSize: '14px',
      padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      boxShadow: '0 4px 12px rgba(0,0,0,0.25)'
    });

    const infoWrap = document.createElement('div');
    infoWrap.style.cssText = 'display:flex;align-items:center;gap:10px;';
    const iconSpan = document.createElement('span');
    iconSpan.style.fontSize = '20px';
    iconSpan.textContent = '⚠️';
    const textDiv = document.createElement('div');
    const titleEl = document.createElement('strong');
    titleEl.textContent = 'Universal Clean Pro — Внимание!';
    const reasonEl = document.createElement('div');
    reasonEl.textContent = result.reason;
    textDiv.appendChild(titleEl);
    textDiv.appendChild(reasonEl);
    infoWrap.appendChild(iconSpan);
    infoWrap.appendChild(textDiv);

    const btnWrap = document.createElement('div');
    btnWrap.style.cssText = 'display:flex;gap:8px;';

    const trustBtn = document.createElement('button');
    trustBtn.textContent = 'Я доверяю сайту';
    trustBtn.style.cssText = 'background:rgba(255,255,255,0.2);border:1px solid #fff;color:#fff;padding:6px 12px;border-radius:6px;cursor:pointer;font-weight:600;';
    trustBtn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      chrome.storage.local.get(['trustedSites'], (res) => {
        const list = Array.isArray(res.trustedSites) ? res.trustedSites : new Array();
        if (!list.includes(host)) list.push(host); if (list.length > 500) list.splice(0, list.length - 500);
        if (guardObs) { guardObs.disconnect(); guardObs = null; } bannerShown = false; chrome.storage.local.set({ trustedSites: list }, () => container.remove());
      });
    });

    const closeBtn = document.createElement('button');
    closeBtn.textContent = 'Скрыть';
    closeBtn.style.cssText = 'background:#fff;border:none;color:#111;padding:6px 12px;border-radius:6px;cursor:pointer;font-weight:600;';
    closeBtn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      if (guardObs) { guardObs.disconnect(); guardObs = null; } bannerShown = false; container.remove();
    });

    btnWrap.appendChild(trustBtn);
    btnWrap.appendChild(closeBtn);
    bar.appendChild(infoWrap);
    bar.appendChild(btnWrap);
    shadow.appendChild(bar);
    document.body.prepend(container); guardObs = new MutationObserver(() => {
    if (!bannerShown || !document.body) return;
    if (!document.body.contains(container)) {
      document.body.prepend(container);
    } else {
      const cs = getComputedStyle(container);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') {
        container.style.setProperty('display', 'block', 'important');
        container.style.setProperty('visibility', 'visible', 'important');
        container.style.setProperty('opacity', '1', 'important');
      }
    }
  });
  guardObs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  }

  const host = location.hostname.toLowerCase().replace(/^www\./, '');
  let lastStatus = 'init';

  function runSecurityAudit() {
  if (!chrome.runtime || !chrome.runtime.id) return;
    chrome.storage.local.get(['trustedSites'], (res) => {
      const trusted = Array.isArray(res.trustedSites) ? res.trustedSites : new Array();
      const result = trusted.includes(host)
        ? { status: 'safe', reason: 'Добавлен вами в доверенные сайты' }
        : checkSiteSafety();

      if (result.status !== lastStatus || (!isSubFrame && lastStatus === "init")) {
        lastStatus = result.status;
        chrome.runtime.sendMessage({ type: 'UCP_SECURITY', result }).catch(() => {});
      }
      if (result.status !== 'safe') {
      showWarningBanner(result, host);
    } else if (bannerShown) {
      if (guardObs) { guardObs.disconnect(); guardObs = null; }
      bannerShown = false;
      const existingBanner = document.getElementById('ucp-warning-banner');
      if (existingBanner) existingBanner.remove();
    }
    });
  }

  globalThis.__ucpTriggerWarning = (reason) => showWarningBanner({ status: 'danger', reason }, host);
  runSecurityAudit();

  // Повторная проверка, если форма ввода пароля или карты подгрузилась динамически после открытия страницы
  let dynTimer = null;
  const formObs = new MutationObserver(() => {
    
    clearTimeout(dynTimer);
    dynTimer = setTimeout(runSecurityAudit, 1500);
  });
  if (document.body) {
    formObs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'autocomplete', 'name'] });
  }
})();

// Изолированная per-tab защита от скрытых междоменных редиректов (v7.23.0)
(function() {
  document.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    try {
      const targetUrl = new URL(a.getAttribute('href'), location.href);
      if (targetUrl.protocol.startsWith('http') && chrome.runtime && chrome.runtime.id) {
        chrome.runtime.sendMessage({ type: 'UCP_SET_CLICK_EXPECTATION', expectedHost: targetUrl.hostname.replace(/^www\./, ''), fromHost: location.hostname.replace(/^www\./, '') }).catch(() => {});
      }
    } catch (err) {}
  }, true);
  if (window.top === window.self && chrome.runtime && chrome.runtime.id) {
    chrome.runtime.sendMessage({ type: 'UCP_CHECK_REDIRECT', currentHost: location.hostname.replace(/^www\./, '') }, (resp) => {
      if (chrome.runtime.lastError || !resp || !resp.hijacked) return;
      if (typeof globalThis.__ucpTriggerWarning === 'function') {
        globalThis.__ucpTriggerWarning(`Скрытый редирект! Ссылка обещала переход на «${resp.expectedHost}», но перенаправила вас на «${resp.currentHost}».`);
      }
    });
  }
})();