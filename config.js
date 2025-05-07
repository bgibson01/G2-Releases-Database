// G2 Releases Database Configuration
const CONFIG = {
  VERSION: '2.0.2',
  APP_NAME: 'G2 Releases Database',
  CACHE: {
    EXPIRATION: 24 * 60 * 60 * 1000, // 24 hours in milliseconds
    KEYS: {
      YOYOS: 'yoyodex_yoyos_cache',
      SPECS: 'yoyodex_specs_cache'
    }
  },
  API: {
    YOYOS_URL: 'REMOVED?sheet=yoyos',
    SPECS_URL: 'REMOVED?sheet=specs'
  },
  ASSETS: {
    PLACEHOLDER_IMAGE: 'assets/placeholder.jpg'
  }
};

// Export for use in other files
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CONFIG;
} else if (typeof self !== 'undefined') {
  // Service worker context
  self.APP_CONFIG = CONFIG;
} else {
  // Main thread context
  window.APP_CONFIG = CONFIG;
} 