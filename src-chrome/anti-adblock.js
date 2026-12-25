// Universal Clean Pro — Isolated Anti-Adblock & Click-Shield Module (v7.13.1)
(function() {
  'use strict';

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

  injectShieldStyle();
  chrome.runtime.sendMessage({ type: 'CHECK_PAUSED', url: location.href }, (resp) => {
    if (chrome.runtime.lastError) return;
    if (resp && resp.disabled) {
      const st = document.getElementById('ucp-anti-adblock-style');
      if (st) st.remove();
    }
  });
})();