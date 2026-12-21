let initializedMeta = '';
let initializedGa = '';

export const initMarketingTrackers = (config) => {
  if (typeof window === 'undefined' || !config) return;

  const metaId = String(config.meta_pixel_id || '').trim();
  const gaId = String(config.google_analytics_id || '').trim();

  if (metaId && initializedMeta !== metaId && /^\d{5,25}$/.test(metaId)) {
    initializedMeta = metaId;
    if (!window.fbq) {
      /* eslint-disable */
      !(function (f, b, e, v, n, t, s) {
        if (f.fbq) return;
        n = f.fbq = function () {
          n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
        };
        if (!f._fbq) f._fbq = n;
        n.push = n;
        n.loaded = true;
        n.version = '2.0';
        n.queue = [];
        t = b.createElement(e);
        t.async = true;
        t.src = v;
        s = b.getElementsByTagName(e)[0];
        s.parentNode.insertBefore(t, s);
      })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
      /* eslint-enable */
    }
    try {
      window.fbq('init', metaId);
      window.fbq('track', 'PageView');
    } catch {
      // ignore pixel runtime errors
    }
  }

  if (gaId && initializedGa !== gaId && /^[A-Z0-9-]{4,30}$/i.test(gaId)) {
    initializedGa = gaId;
    if (!document.querySelector(`script[data-ga-id="${gaId}"]`)) {
      const s = document.createElement('script');
      s.async = true;
      s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`;
      s.dataset.gaId = gaId;
      document.head.appendChild(s);
    }
    window.dataLayer = window.dataLayer || [];
    if (!window.gtag) {
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
    }
    try {
      window.gtag('js', new Date());
      window.gtag('config', gaId);
    } catch {
      // ignore gtag runtime errors
    }
  }
};

export const trackEvent = (eventName, params = {}) => {
  if (typeof window === 'undefined') return;
  try {
    if (typeof window.fbq === 'function') {
      window.fbq('track', eventName, params);
    }
    if (typeof window.gtag === 'function') {
      const gaMap = {
        ViewContent: 'view_item',
        AddToCart: 'add_to_cart',
        InitiateCheckout: 'begin_checkout',
        Purchase: 'purchase',
      };
      window.gtag('event', gaMap[eventName] || eventName, params);
    }
  } catch {
    // ignore tracker failures
  }
};
