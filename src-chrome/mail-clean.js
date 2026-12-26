// Universal Clean Pro — Isolated Mail.ru & Webmail Cleaner (v7.25.5)
(function() {
  'use strict';

  const host = location.hostname.toLowerCase();
  const isMorda = host === 'mail.ru' || host === 'www.mail.ru';
  const isWebmail = /(^|\.)(app|e|octavius)\.mail\.ru$/.test(host);
  if (!isMorda && !isWebmail) return;

  let disabled = false;

  function hideNode(el) {
    if (!el || !el.style) return;
    if (el.matches && el.matches('body, html, main, nav, form, input, textarea, [role="search"], [role="navigation"]')) return;
    if (el.querySelector && el.querySelector('#mailbox, input, textarea, [role="search"], [role="navigation"]')) return;
    const txt = (el.innerText || '').trim();
    if (/Поиск по почте|Написать письмо/i.test(txt)) return;
    el.style.setProperty('display', 'none', 'important');
  }

  function cleanMailRu() {
    if (disabled) return;

    // 1. ТГБ-растяжка под поиском (.tgb-wrapper__trap) на главной mail.ru
    document.querySelectorAll('.tgb-wrapper__trap, [class*="tgb-wrapper"]').forEach((tgb) => {
      const box = tgb.parentElement && tgb.parentElement.offsetHeight <= 130 ? tgb.parentElement : tgb;
      hideNode(box);
    });

    // 2. Всплывающие промо-балуны Svelte на главной mail.ru
    document.querySelectorAll('[class*="balloon"][class*="svelte-"]').forEach(hideNode);

    // 3. Рекламные .widget__container на главной mail.ru (без полезных dgm__/svelte- модулей)
    if (isMorda) {
      document.querySelectorAll('.widget__container').forEach((w) => {
        if (w.querySelector('#mailbox, [class*="dgm__"], [class*="svelte-"]')) return;
        hideNode(w);
      });
    }

    // 4. В веб-почте (app.mail.ru / e.mail.ru / octavius.mail.ru):
    if (isWebmail) {
      if (document.body && !document.body.dataset.ucpPad) { document.body.style.paddingRight = '14px'; document.body.dataset.ucpPad = '1'; }
      // 4а. Правая рекламная колонка + кнопка "Убрать рекламу за 1 ₽" в правом углу
      document.querySelectorAll('div, aside, section, a, button').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.left > window.innerWidth * 0.76 && r.width >= 120 && r.width <= 420 && r.height >= 24) {
          if (r.top > 45 || /Убрать рекламу/i.test(el.innerText || '')) {
            hideNode(el);
          }
        }
      });

      // 4б. Верхний промо-баннер ("ФИНАНСЫ РЕКЛАМА 16+") и рекламные строки в списке писем ("Реклама 0+")
      document.querySelectorAll('div, section, a, article').forEach((box) => {
        const h = box.offsetHeight;
        const w = box.offsetWidth;
        if (h < 34 || h > 160 || w < 420) return;
        const r = box.getBoundingClientRect();
        if (r.top < 48) return; // Не трогаем верхнюю шапку поиска

        const txt = (box.innerText || '').trim();
        if (txt.length > 0 && txt.length < 240 && /(?:^|\s)(?:РЕКЛАМА|Реклама)(?:\s*\d*\+)?(?:\s|$)/i.test(txt)) {
          hideNode(box);
        }
      });
    }
  }

  let timer = null;
  const schedule = () => {
    if (timer || disabled) return;
    cleanMailRu();
  };

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id) {
    chrome.runtime.sendMessage({ type: 'CHECK_PAUSED', url: location.href }, (resp) => {
      if (chrome.runtime.lastError) return;
      if (resp && resp.disabled) { disabled = true; return; }
      cleanMailRu();
      setTimeout(cleanMailRu, 600);
      setTimeout(cleanMailRu, 1500);
      const attach = () => {
        if (!document.body) return;
        new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
      };
      if (document.body) attach();
      else document.addEventListener('DOMContentLoaded', attach);
    });
  }
})();