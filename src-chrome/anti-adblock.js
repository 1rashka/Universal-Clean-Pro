// Universal Clean Pro — Isolated Anti-Adblock & Click-Shield Module (v7.11.0)
(function() {
  'use strict';

  let disabled = false;
  let timer = null;

  function isExtensionDisabled() {
    return disabled || document.documentElement.classList.contains('ucp-disabled');
  }

  // Внедряем защитный CSS, который полностью отключает клики по любым вложенным ссылкам и iframe внутри рекламных слотов
  function injectShieldStyle() {
    if (document.getElementById('ucp-anti-adblock-style')) return;
    const st = document.createElement('style');
    st.id = 'ucp-anti-adblock-style';
    st.textContent = `
      html:not(.ucp-disabled) [id^="yandex_rtb_"],
      html:not(.ucp-disabled) [id^="yandex_rtb_"] *,
      html:not(.ucp-disabled) [id^="adfox_"],
      html:not(.ucp-disabled) [id^="adfox_"] *,
      html:not(.ucp-disabled) ins.adsbygoogle,
      html:not(.ucp-disabled) ins.adsbygoogle * {
        opacity: 0 !important;
        visibility: hidden !important;
        pointer-events: none !important;
        user-select: none !important;
      }
      html:not(.ucp-disabled) [id^="yandex_rtb_"],
      html:not(.ucp-disabled) [id^="adfox_"],
      html:not(.ucp-disabled) ins.adsbygoogle {
        display: block !important;
        height: 1px !important;
        min-height: 1px !important;
        max-height: 1px !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
      }
    `;
    (document.head || document.documentElement).appendChild(st);
  }

  function neutralizeAntiAdblockOverlays() {
    if (isExtensionDisabled() || !document.body) return;
    const triggerWords = /(ваш\s+блокировщик\s+рекламы|блокировщики\s+рекламы\s+портят|отключите\s+блокировщик|блокировщик\s+рекламы|обнаружен\s+блокировщик|adblock\s+detected|disable\s+adblock)/i;

    document.querySelectorAll('div, section, aside, dialog').forEach((el) => {
      if (el.dataset.ucpOverlayChecked === '1') return;
      if (el === document.body || el === document.documentElement || el.id === 'root' || el.id === 'app') return;
      if (el.querySelector('main, article, form, input, textarea, table, header, nav')) return;

      const text = (el.innerText || '').trim();
      if (text.length === 0 || text.length > 800) return;

      if (triggerWords.test(text)) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.width < 700 && rect.height > 0 && rect.height < 400) {
          el.style.setProperty('display', 'none', 'important');
          el.dataset.ucpOverlayChecked = '1';
        }
      }
    });
  }

  function runCheck() {
    if (isExtensionDisabled()) return;
    injectShieldStyle();
    neutralizeAntiAdblockOverlays();
  }

  function scheduleCheck() {
    if (isExtensionDisabled()) return;
    clearTimeout(timer);
    timer = setTimeout(runCheck, 200);
  }

  injectShieldStyle();
  chrome.runtime.sendMessage({ type: 'CHECK_PAUSED', url: location.href }, (resp) => {
    if (chrome.runtime.lastError) return;
    if (resp && resp.disabled) {
      disabled = true;
      return;
    }
    
    window.addEventListener('resize', scheduleCheck);
    if (document.body) {
      const obs = new MutationObserver(scheduleCheck);
      obs.observe(document.body, { childList: true, subtree: true });
    }
  });
})();