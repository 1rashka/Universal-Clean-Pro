// Universal Clean Pro — Isolated Mail.ru & Webmail Cleaner (v7.26.1)
(function() {
  'use strict';

  const host = location.hostname.toLowerCase();
  const isMorda = host === 'mail.ru' || host === 'www.mail.ru';
  const isWebmail = /(^|\.)(app|e|octavius)\.mail\.ru$/.test(host);
  if (!isMorda && !isWebmail) return;

  let disabled = false;

  function isSafeContainer(el) {
    if (!el || !el.matches) return true;
    if (el.matches('body, html, main, nav, form, input, textarea, select, button, iframe, [role="search"], [role="navigation"], [role="main"]')) return true;
    if (el.querySelector && el.querySelector('#mailbox, input, textarea, iframe, [role="search"], [role="navigation"]')) return true;
    const txt = (el.innerText || '').trim();
    if (/Поиск по почте|Написать письмо/i.test(txt)) return true;
    return false;
  }

  function hideNode(el) {
    if (!el || !el.style || isSafeContainer(el)) return;
    el.style.setProperty('display', 'none', 'important');
  }

  function cleanMailRu() {
    if (disabled) return;

    // 1. ТГБ-растяжка под поиском и всплывающие промо-балуны на главной mail.ru
    document.querySelectorAll('.tgb-wrapper__trap, [class*="tgb-wrapper"], [class*="balloon"][class*="svelte-"]').forEach((node) => {
      const box = node.parentElement && node.parentElement.offsetHeight <= 135 && !isSafeContainer(node.parentElement) ? node.parentElement : node;
      hideNode(box);
    });

    // 2. Рекламные .widget__container без полезных dgm__/svelte- модулей
    if (isMorda) {
      document.querySelectorAll('.widget__container').forEach((w) => {
        if (w.querySelector('#mailbox, [class*="dgm__"], [class*="svelte-"]')) return;
        hideNode(w);
      });
    }

    // 3. Веб-почта (app.mail.ru / e.mail.ru / octavius):
    if (isWebmail) {
      if (document.body && !document.body.dataset.ucpPad) {
        document.body.style.paddingRight = '14px';
        document.body.dataset.ucpPad = '1';
      }

      // 3а. Правая рекламная колонка и кнопка "Убрать рекламу за 1 ₽"
      document.querySelectorAll('div, aside, section, a, button').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.left > window.innerWidth * 0.76 && r.width >= 120 && r.width <= 420 && r.height >= 24) {
          if (r.top > 45 || /Убрать рекламу/i.test(el.innerText || '')) {
            hideNode(el);
          }
        }
      });

      // 3б. Верхний промо-баннер и рекламные строки внутри списка писем (по маркировке "Реклама")
      document.querySelectorAll('div, section, a, article').forEach((box) => {
        const h = box.offsetHeight;
        const w = box.offsetWidth;
        if (h < 34 || h > 165 || w < 420) return;
        const r = box.getBoundingClientRect();
        if (r.top < 48) return;

        const txt = (box.innerText || '').trim();
        if (txt.length > 0 && txt.length < 240 && /(?:^|\s)(?:РЕКЛАМА|Реклама)(?:\s*\d*\+)?(?:\s|$)/i.test(txt)) {
          hideNode(box);
        }
      });
    }
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
    chrome.runtime.sendMessage({ type: 'CHECK_PAUSED', url: location.href }, (resp) => {
      if (chrome.runtime.lastError) return;
      if (resp && resp.disabled) { disabled = true; return; }
      cleanMailRu();
      setTimeout(cleanMailRu, 400);
      setTimeout(cleanMailRu, 1200);
      const attach = () => {
        if (!document.body) return;
        new MutationObserver(cleanMailRu).observe(document.body, { childList: true, subtree: true });
      };
      if (document.body) attach();
      else document.addEventListener('DOMContentLoaded', attach);
    });
  }
})();