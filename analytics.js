// Google Analytics for every page. Load it before the other scripts.
// Visitors in Europe and the UK get no analytics cookies, and anyone can turn analytics off on the privacy page.
(function () {
  const ID = 'G-E9G3FZFQCX';
  const OFF_KEY = 'analytics_off';
  // EU and EEA countries, the UK and Switzerland
  const NO_COOKIES = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV',
    'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'CH'];

  let off = false;
  try {
    off = localStorage.getItem(OFF_KEY) === 'true';
  } catch { /* Storage is blocked, so there is no saved choice */ }

  function deleteCookies() {
    document.cookie.split(';').map(cookie => cookie.split('=')[0].trim()).filter(name => name.startsWith('_ga')).forEach(name => {
      ['', `; domain=${location.hostname}`, `; domain=.${location.hostname}`].forEach(domain => {
        document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
      });
    });
  }

  window.Analytics = {
    isOff: () => off,
    // Returns false if the browser would not save the choice
    setOff(value) {
      try {
        if (value) localStorage.setItem(OFF_KEY, 'true');
        else localStorage.removeItem(OFF_KEY);
      } catch {
        return false;
      }
      off = value;
      window[`ga-disable-${ID}`] = value; // Google's own off switch, for the page that is already open
      if (value) deleteCookies();
      return true;
    }
  };

  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    if (!off) window.dataLayer.push(arguments);
  };
  if (off) return; // Google's script is never loaded

  const noAds = { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
  gtag('consent', 'default', { ...noAds, analytics_storage: 'granted' });
  gtag('consent', 'default', { ...noAds, analytics_storage: 'denied', region: NO_COOKIES });
  gtag('js', new Date());
  gtag('config', ID, {
    page_location: window.location.href, // Fixed now, before script.js tidies the address
    cookie_domain: window.location.hostname,
    cookie_flags: 'SameSite=None;Secure',
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    cookie_expires: 60 * 60 * 24 * 365 // 1 year in seconds
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${ID}`;
  document.head.appendChild(script);
})();
