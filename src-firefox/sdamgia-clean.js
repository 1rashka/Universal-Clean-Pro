// Universal Clean Pro — Safe Direct-Banner & Notice Cleaner for sdamgia.ru (v7.23.0)
(function() {
  'use strict';

  let disabled = false;
  let timer = null;

  function isExtensionDisabled() {
    return disabled || document.documentElement.classList.contains('ucp-disabled');
  }

  function cleanSdamGiaPage() {
    if (isExtensionDisabled() || !document.body) return;

    // 1. Вырезаем верхний и нижний прямые баннеры (включая ТКУ внизу, где слово РЕКЛАМА может быть в ::before или вложенном спане)
    document.querySelectorAll('div, section, aside, a').forEach((el) => {
      if (el === document.body || el === document.documentElement || el.id === 'root' || el.id === 'app') return;
      if (el.querySelector('main, article, form, input, table, h1, h2, h3, nav, ul')) return;

      const rect = el.getBoundingClientRect();
      if (rect.width < 220 || rect.height < 45 || rect.height > 170) return;

      const txt = (el.innerText || '').trim();
      const beforeTxt = (getComputedStyle(el, '::before').content || '').replace(/['"]/g, '');
      const isAdLabel = /(^|\s)реклама(\s|$)/i.test(txt) || /реклама/i.test(beforeTxt);
      const isBottomSticky = (getComputedStyle(el).position === 'fixed' && rect.bottom >= window.innerHeight - 30 && rect.width > 400);

      if (isAdLabel || isBottomSticky) {
        el.style.setProperty('display', 'none', 'important');
        el.style.setProperty('pointer-events', 'none', 'important');
      }
    });

    // 2. Скрываем серую плашку Метрики / cookie в левом нижнем углу (позиция у левого нижнего края экрана)
    document.querySelectorAll('div, section, aside').forEach((el) => {
      if (el.dataset.ucpNoticeHidden === '1') return;
      if (el === document.body || el === document.documentElement || el.id === 'root' || el.id === 'app') return;
      if (el.querySelector('main, article, form, input, textarea, table, header, nav, h1, h2, h3')) return;

      const rect = el.getBoundingClientRect();
      const text = (el.innerText || '').trim();
      if (rect.width > 60 && rect.width < 450 && rect.height > 60 && rect.height < 260) {
        const isBottomLeft = (rect.left <= 60 && rect.bottom >= window.innerHeight - 60);
        if (isBottomLeft && /метрик|cookie|блокировщик|персонализации/i.test(text)) {
          el.style.setProperty('display', 'none', 'important');
          el.dataset.ucpNoticeHidden = '1';
        }
      }
    });
  }

  function scheduleClean() {
    if (isExtensionDisabled()) return;
    clearTimeout(timer);
    timer = setTimeout(cleanSdamGiaPage, 250);
  }

    const rootObs = new MutationObserver(scheduleClean);
  rootObs.observe(document.documentElement, { childList: true, subtree: true });
  chrome.runtime.sendMessage({ type: 'CHECK_PAUSED', url: location.href }, (resp) => {
    if (chrome.runtime.lastError) return;
    if (resp && resp.disabled) {
      disabled = true;
      return;
    }
    cleanSdamGiaPage();
    window.addEventListener('resize', scheduleClean);
    const attachBodyObs = () => {
      if (!document.body) return;
      const obs = new MutationObserver(scheduleClean);
      obs.observe(document.body, { childList: true, subtree: true });
    };
    if (document.body) attachBodyObs();
    else document.addEventListener('DOMContentLoaded', attachBodyObs);
  });
})();