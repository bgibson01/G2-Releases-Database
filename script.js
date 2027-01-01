// Debug flags
const DEBUG = false; // Master switch
const DEBUG_PWA = false;
const DEBUG_CACHE = false;
const DEBUG_DATA = false;
const DEBUG_UI = false;
const DEBUG_MODAL = false;
const DEBUG_INSTALL = false;
const DEBUG_NETWORK = false;

function debugLog(area, ...args) {
  if (!DEBUG) return;
  const enabled = {
    pwa: DEBUG_PWA,
    cache: DEBUG_CACHE,
    data: DEBUG_DATA,
    ui: DEBUG_UI,
    modal: DEBUG_MODAL,
    install: DEBUG_INSTALL,
    network: DEBUG_NETWORK,
  };
  if (enabled[area]) {
    console.log(...args);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Ensure APP_CONFIG is loaded
  if (!window.APP_CONFIG) {
    console.error('APP_CONFIG not loaded. Make sure config.js is loaded before script.js');
    return;
  }

  // Initialize CONFIG object
  const CONFIG = {
    yoyosDataUrl: window.APP_CONFIG.API.YOYOS_URL,
    specsDataUrl: window.APP_CONFIG.API.SPECS_URL,
    colorsDataUrl: window.APP_CONFIG.API.COLORS_URL,
    placeholderImage: window.APP_CONFIG.ASSETS.PLACEHOLDER_IMAGE
  };

  // Initialize CACHE_CONFIG object
  const CACHE_CONFIG = {
    yoyosCacheKey: `${window.APP_CONFIG.APP_NAME}_${window.APP_CONFIG.CACHE.KEYS.YOYOS}_v${window.APP_CONFIG.VERSION}`,
    specsCacheKey: `${window.APP_CONFIG.APP_NAME}_${window.APP_CONFIG.CACHE.KEYS.SPECS}_v${window.APP_CONFIG.VERSION}`,
    cacheExpiration: window.APP_CONFIG.CACHE.EXPIRATION
  };

  debugLog('data', 'App initialized:', {
    version: window.APP_CONFIG.VERSION,
    name: window.APP_CONFIG.APP_NAME,
    config: CONFIG,
    cacheConfig: CACHE_CONFIG
  });

  // Register service worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      debugLog('pwa', 'Registering service worker...');
      
      navigator.serviceWorker.register('sw.js')
        .then(registration => {
          debugLog('pwa', 'Service worker registered:', registration.scope);
          
          // Check for updates every hour
          setInterval(() => {
            registration.update();
          }, 60 * 60 * 1000);

          // Handle service worker updates
          // (a first visit has no older version to replace, so it must not reload)
          let refreshing = !navigator.serviceWorker.controller;
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (!refreshing) {
              debugLog('pwa', 'New service worker activated, reloading...');
              refreshing = true;
              window.location.reload();
            }
          });

          // Check for updates immediately
          registration.update();
        })
        .catch((err) => {
          console.error('ServiceWorker registration failed:', err);
          // Log more details about the error
          if (err.message) console.error('Error message:', err.message);
          if (err.stack) console.error('Error stack:', err.stack);
        });
    });
  }

  // Add these variables at the top with other state variables
  let installPromptDismissed = false;
  const INSTALL_PROMPT_DISMISSED_KEY = 'install_prompt_dismissed';
  const INSTALL_REMINDER_DELAY = 7 * 24 * 60 * 60 * 1000; // 7 days in milliseconds
  let pageLoadTime = Date.now();

  // Add display constants
  const DISPLAY_NONE = 'none';
  const DISPLAY_FLEX = 'flex';

  // Check PWA installation criteria
  if (DEBUG_PWA) {
    debugLog('pwa', 'PWA Installation Criteria:', {
      hasServiceWorker: 'serviceWorker' in navigator,
      isHTTPS: window.location.protocol === 'https:',
      hasManifest: document.querySelector('link[rel="manifest"]') !== null,
      isStandalone: window.matchMedia('(display-mode: standalone)').matches,
      displayMode: window.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser',
      userAgent: window.navigator.userAgent
    });
  }

  // Create and setup install button
  let deferredPrompt;
  const installButton = document.createElement('div');
  installButton.style.display = DISPLAY_NONE; // Start hidden
  installButton.className = 'install-button';

  // Create the install text
  const installText = document.createElement('span');
  installText.textContent = 'Install App';
  installButton.appendChild(installText);

  // Create the close button
  const closeButton = document.createElement('button');
  closeButton.innerHTML = '×';
  closeButton.className = 'clear-button';
  closeButton.setAttribute('aria-label', 'Dismiss install prompt');
  closeButton.setAttribute('data-tooltip', 'Dismiss install prompt');
  
  // Add click handler to close button
  closeButton.addEventListener('click', (e) => {
    e.stopPropagation(); // Prevent event from bubbling up to install button
    confirmModal.classList.remove('hidden'); // Show the confirmation modal
    trackEvent('Engagement', 'Dismiss Install Prompt', 'Show Confirm');
  });

  // Create the confirmation modal
  const confirmModal = document.createElement('div');
  confirmModal.className = 'install-confirm-modal hidden';
  confirmModal.innerHTML = `
    <div class="install-confirm-content">
      <div class="install-confirm-header">
        <h2>Install App</h2>
        <button class="clear-button" id="close-confirm-modal">×</button>
      </div>
      <div class="install-confirm-body">
        <p>Would you like to:</p>
        <div class="install-confirm-actions">
          <button class="gradient-button" id="remind-later">Remind me in 7 days</button>
          <button class="gradient-button" id="never-show">Never show again</button>
        </div>
      </div>
    </div>
  `;

  // Add styles for the confirmation modal
  const style = document.createElement('style');
  style.textContent = `
    .install-confirm-modal {
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.5);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1001;
    }
    
    .install-confirm-modal.hidden {
      display: none;
    }
    
    .install-confirm-content {
      background: var(--surface-color);
      border: 1px solid var(--border-color);
      border-radius: var(--radius-lg);
      padding: 1rem;
      width: 90%;
      max-width: 320px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
    }
    
    .install-confirm-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;
    }
    
    .install-confirm-header h2 {
      margin: 0;
      font-size: 1.2rem;
    }
    
    .install-confirm-body {
      font-size: 0.9rem;
    }
    
    .install-confirm-actions {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-top: 1rem;
    }
    
    .install-confirm-actions button {
      width: 100%;
      padding: 0.5rem;
      border: none;
      border-radius: 4px;
      cursor: pointer;
      font-size: 0.9rem;
      transition: all 0.2s;
      color: var(--text-color);
    }
    
    .install-confirm-actions button:hover {
      opacity: 0.9;
      transform: translateY(-1px);
    }

    #remind-later {
      background: var(--primary-color);
      color: var(--on-primary);
    }

    #never-show {
      background: var(--border-color);
    }
    
    @media (max-width: 640px) {
      .install-confirm-content {
        width: 85%;
        padding: 0.75rem;
      }
      
      .install-confirm-header h2 {
        font-size: 1.1rem;
      }
      
      .install-confirm-body {
        font-size: 0.85rem;
      }
      
      .install-confirm-actions button {
        padding: 0.4rem;
        font-size: 0.85rem;
      }
    }
  `;

  document.head.appendChild(style);
  document.body.appendChild(confirmModal);

  // Add click handler
  if (DEBUG_PWA) debugLog('pwa', 'Adding click handler to close button');
  const confirmCloseButton = document.getElementById('close-confirm-modal');
  if (confirmCloseButton) {
    confirmCloseButton.addEventListener('click', (e) => {
      e.stopPropagation(); // Prevent triggering the install prompt
      if (DEBUG_PWA) debugLog('pwa', 'Close button clicked');
      confirmModal.classList.add('hidden');
    });
  } else {
    console.warn('Close button not found in DOM');
  }

  // Handle modal actions
  const remindLaterBtn = document.getElementById('remind-later');
  const neverShowBtn = document.getElementById('never-show');
  const cancelDismissBtn = document.getElementById('cancel-dismiss');

  if (remindLaterBtn) {
    remindLaterBtn.addEventListener('click', () => {
      if (DEBUG_PWA) debugLog('pwa', 'Setting reminder for later');
      const timestamp = Date.now();
      localStorage.setItem(INSTALL_PROMPT_DISMISSED_KEY, timestamp.toString());
      installButton.style.display = DISPLAY_NONE;
      confirmModal.classList.add('hidden');
      trackEvent('Engagement', 'Dismiss Install Prompt', 'Remind Later');
    });
  }

  if (neverShowBtn) {
    neverShowBtn.addEventListener('click', () => {
      if (DEBUG_PWA) debugLog('pwa', 'Never showing again');
      localStorage.setItem(INSTALL_PROMPT_DISMISSED_KEY, 'never');
      installButton.style.display = DISPLAY_NONE;
      confirmModal.classList.add('hidden');
      trackEvent('Engagement', 'Dismiss Install Prompt', 'Never Show');
    });
  }

  if (cancelDismissBtn) {
    cancelDismissBtn.addEventListener('click', () => {
      if (DEBUG_PWA) debugLog('pwa', 'Cancelled dismissal');
      confirmModal.classList.add('hidden');
      trackEvent('Engagement', 'Dismiss Install Prompt', 'Cancelled');
    });
  }

  // Add button to install prompt
  if (DEBUG_PWA) debugLog('pwa', 'Appending close button to install button');
  installButton.appendChild(closeButton);

  // Add install button to document
  if (DEBUG_PWA) debugLog('pwa', 'Appending install button to document body');
  document.body.appendChild(installButton);

  // Add debug logging for beforeinstallprompt
  if (DEBUG_PWA) {
    debugLog('pwa', 'Setting up beforeinstallprompt listener');
    debugLog('pwa', 'Current display mode:', window.matchMedia('(display-mode: standalone)').matches);
    debugLog('pwa', 'Current standalone:', window.navigator.standalone);
  }

  // Modify the beforeinstallprompt handler
  window.addEventListener('beforeinstallprompt', (e) => {
    if (DEBUG_PWA) {
      debugLog('pwa', 'Install prompt state:', {
        isStandalone: window.matchMedia('(display-mode: standalone)').matches,
        lastDismissed: localStorage.getItem(INSTALL_PROMPT_DISMISSED_KEY),
        buttonDisplay: installButton.style.display,
        event: e
      });
    }
    
    // Prevent Chrome 67 and earlier from automatically showing the prompt
    e.preventDefault();
    
    // Check if the app is already installed
    if (window.matchMedia('(display-mode: standalone)').matches || 
        window.navigator.standalone === true) {
      if (DEBUG_PWA) debugLog('pwa', 'App already installed, hiding install button');
      installButton.style.display = DISPLAY_NONE;
      return;
    }
    
    // Check if we should show the prompt based on previous dismissal
    const lastDismissed = localStorage.getItem(INSTALL_PROMPT_DISMISSED_KEY);
    
    // If 'never' was selected, don't show the prompt
    if (lastDismissed === 'never') {
      if (DEBUG_PWA) debugLog('pwa', 'User chose to never show the prompt');
      installButton.style.display = DISPLAY_NONE;
      return;
    }
    
    if (lastDismissed) {
      const timeSinceDismissed = Date.now() - parseInt(lastDismissed);
      if (timeSinceDismissed < INSTALL_REMINDER_DELAY) {
        if (DEBUG_PWA) debugLog('pwa', 'Within reminder delay, hiding install button');
        installButton.style.display = DISPLAY_NONE;
        return;
      }
    }
    
    // Only stash the event if we're going to show the prompt
    deferredPrompt = e;
    // Show the install button
    if (DEBUG_PWA) debugLog('pwa', 'Showing install button');
    installButton.style.display = DISPLAY_FLEX;
  });

  // Add a check for standalone mode on page load
  if (window.matchMedia('(display-mode: standalone)').matches || 
      window.navigator.standalone === true) {
    if (DEBUG_PWA) debugLog('pwa', 'App is running in standalone mode, hiding install button');
    installButton.style.display = DISPLAY_NONE;
  }

  // Add a check for why beforeinstallprompt might not fire
  window.addEventListener('load', () => {
    if (DEBUG_PWA && !deferredPrompt) {
      debugLog('pwa', 'beforeinstallprompt did not fire. Possible reasons:', {
        isHTTPS: window.location.protocol === 'https:',
        hasManifest: document.querySelector('link[rel="manifest"]') !== null,
        isStandalone: window.matchMedia('(display-mode: standalone)').matches,
        displayMode: window.matchMedia('(display-mode: standalone)').matches ? 'standalone' : 'browser',
        userAgent: window.navigator.userAgent
      });
    }
  });

  // Modify the install button click handler
  installButton.addEventListener('click', () => {
    // Hide the app provided install prompt
    installButton.style.display = DISPLAY_NONE;
    // Show the install prompt
    deferredPrompt.prompt();
    // Wait for the user to respond to the prompt
    deferredPrompt.userChoice.then((choiceResult) => {
      if (choiceResult.outcome === 'accepted') {
        trackEvent('Engagement', 'Install App', 'Accepted');
      } else {
        trackEvent('Engagement', 'Install App', 'Declined');
        // Only store dismissal if they explicitly click "Not now" or similar
        // Clicking X on the prompt should not count as a dismissal
        if (choiceResult.outcome === 'dismissed' && choiceResult.platform === 'web') {
          // Store the dismissal timestamp
          localStorage.setItem(INSTALL_PROMPT_DISMISSED_KEY, Date.now().toString());
        } else {
          // For any other outcome (including clicking X), clear any existing dismissal
          localStorage.removeItem(INSTALL_PROMPT_DISMISSED_KEY);
        }
      }
      // Clear the saved prompt since it can't be used again
      deferredPrompt = null;
    });
  });

  // Listen for successful installation
  window.addEventListener('appinstalled', () => {
    trackEvent('Engagement', 'Install App', 'Completed');
    installButton.style.display = DISPLAY_NONE;
    // Clear the dismissal timestamp since they've installed
    localStorage.removeItem(INSTALL_PROMPT_DISMISSED_KEY);
  });

  // Initialize DOM elements
  const yoyoGrid = document.getElementById('yoyo-grid');
  const modal = document.getElementById('modal');
  const closeModalBtn = document.getElementById('close-modal');
  const modalOverlay = document.getElementById('modal-overlay');
  const modalMainImage = document.getElementById('modal-main-image');
  const modalImages = document.getElementById('modal-images');
  const paginationContainer = document.getElementById('pagination-container');

  // The filter bar wraps onto more rows on narrower screens, so start the cards below its real height
  const controls = document.querySelector('.controls-wrapper');
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--controls-total-height', `${controls.offsetHeight}px`);
  }).observe(controls);

  // Initialize state variables
  let currentPage = 1;
  let itemsPerPage = getItemsPerPage(); // Dynamically determine items per page
  let yoyoData = [];
  let specsData = [];
  let searchTerm = '';
  let selectedModel = '';
  let selectedFamily = ''; // Every model in a family, such as all Banshees
  let selectedColorway = '';
  let sortBy = window.SizeFilter.DEFAULT_SORT; // One of the values in SORTS (size-filter.js)
  let sizeFilter = window.SizeFilter.empty();
  let specsByModel = new Map();
  let releaseColors = {};
  let showWishlist = false;
  let showOwned = false;
  let isLoading = true;
  let modelFamilies = []; // From groupModels() in models.js
  let familyOf = new Map();

  // Colorways that were corrected after release. Moves visitors' Want and Own marks to the new name.
  const RENAMED = [
    ['Pelican', 'Bubbleyum', 'Bubble Yum'],
    ['Marvel', 'BubbleYum', 'Bubble Yum'],
    ['AL7 Arbiter X SS', 'Gum Drop', 'Gumdrop'],
    ['Casefile 004', null, 'Raw'],
    ['AL7 Wraith', 'Brass - Island Bliss', 'Island Bliss', 'AL7 Brass Wraith'], // Last one: new model
    ['Ghost', 'Prototype', 'Prototype', 'Ghost 26'],
    ['Ghost', 'Hulk', 'Hulk', 'Ghost 26'],
    ['Ghost', 'Ice', 'Ice', 'Ghost 26'],
    ['Ghost', 'Scarlet Striker', 'Scarlet Striker', 'Ghost 26']
  ];
  RENAMED.forEach(([model, from, to, toModel = model]) => ['wishlist', 'owned'].forEach(mark => {
    const saved = localStorage.getItem(`${mark}_${model}_${from}`);
    if (!saved) return;
    localStorage.setItem(`${mark}_${toModel}_${to}`, saved);
    localStorage.removeItem(`${mark}_${model}_${from}`);
  }));

  // Links: ?yoyo= opens a release; ?model= ?family= ?colorway= ?q= ?sort= and
  // the sizes in size-filter.js restore a filtered view
  const link = new URLSearchParams(window.location.search);
  let linkApplied = false;
  let openSlug = null;
  let backPending = false; // Closing goes back one step, which the browser finishes a moment later
  let afterBack = null;

  function escapeHtml(text) {
    return String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  }

  function addressFor(slug) {
    const params = new URLSearchParams();
    if (searchTerm) params.set('q', searchTerm);
    if (selectedModel) params.set('model', selectedModel);
    if (selectedFamily) params.set('family', selectedFamily);
    if (selectedColorway) params.set('colorway', selectedColorway);
    window.SizeFilter.toParams(sizeFilter, params);
    if (sortBy !== window.SizeFilter.DEFAULT_SORT) params.set('sort', sortBy);
    if (slug) params.set('yoyo', slug);
    const query = params.toString();
    return window.location.pathname + (query ? `?${query}` : '');
  }

  // Apply the link once the data can satisfy it. Saved data may be too old to include
  // the release, so an unmatched link waits for the fresh copy before giving up.
  function applyLink(isFresh) {
    if (linkApplied || yoyoData.length === 0) return;
    const has = (field, value) => !value || yoyoData.some(y => String(y[field]) === value);
    const model = link.get('model') || '';
    const family = link.get('family') || '';
    const hasFamily = !family || modelFamilies.some(f => f.id === family);
    const colorway = link.get('colorway') || '';
    const slug = link.get('yoyo');
    if (!isFresh && !(has('model', model) && hasFamily && has('colorway', colorway) && has('slug', slug))) return;
    linkApplied = true;

    if (has('model', model)) selectedModel = model;
    if (hasFamily && !selectedModel) selectedFamily = family;
    if (has('colorway', colorway)) selectedColorway = colorway;
    searchTerm = (link.get('q') || '').toLowerCase();
    sizeFilter = window.SizeFilter.fromParams(link);
    sortBy = window.SizeFilter.isSort(link.get('sort')) ? link.get('sort') : window.SizeFilter.DEFAULT_SORT;
    document.getElementById('search').value = searchTerm;
    populateFilters();
    updateClearFiltersButton();
    currentPage = 1;
    displayYoyoCards(true);

    const yoyo = slug && yoyoData.find(y => y.slug === slug);
    if (yoyo) {
      openModal(yoyo, 'replace');
    } else if (!has('slug', slug) || !has('model', model) || !hasFamily || !has('colorway', colorway)) {
      showNotice("That link doesn't match anything here, so this is the full list.");
    }
  }

  // Back and Forward open and close the detail view
  window.addEventListener('popstate', () => {
    if (backPending) {
      backPending = false;
      const next = afterBack;
      afterBack = null;
      if (next) next();
      return;
    }
    const slug = new URLSearchParams(window.location.search).get('yoyo');
    if (slug === openSlug) return;
    const yoyo = slug && yoyoData.find(y => y.slug === slug);
    if (yoyo) {
      openModal(yoyo, 'none');
    } else {
      hideModal();
    }
  });

  let noticeTimer;
  function showNotice(message) {
    const notice = document.getElementById('notice');
    notice.textContent = message;
    notice.classList.add('visible');
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.classList.remove('visible'), 4000);
  }

  // The y/ pages give Discord a title and photo, then send people on to the release
  async function shareYoyo(yoyo) {
    const url = `${window.location.origin}/y/${yoyo.slug}/`;
    const details = { model: yoyo.model, colorway: yoyo.colorway };
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: [yoyo.model, yoyo.colorway].filter(Boolean).join(' - '), url });
        trackEvent('Engagement', 'share_link', 'share menu', null, details);
        return;
      } catch (err) {
        if (err.name === 'AbortError') return; // They closed the share menu
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      showNotice('Link copied');
    } catch (err) {
      window.prompt('Copy this link:', url);
    }
    trackEvent('Engagement', 'share_link', 'copy', null, details);
  }

  function getItemsPerPage() {
    const width = window.innerWidth;
    if (width >= 1680) return 24;
    if (width >= 1280) return 18;
    if (width >= 1024) return 14;
    if (width >= 640)  return 10;
    return 6;                     
  }

  window.addEventListener('resize', () => {
    const newItemsPerPage = getItemsPerPage();
    if (newItemsPerPage !== itemsPerPage) {
      itemsPerPage = newItemsPerPage;
      currentPage = 1;
      displayYoyoCards();
    }
  });

  function setCachedData(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify({
        data,
        timestamp: Date.now(),
        version: getCurrentAppVersion()
      }));
      debugLog('cache', `Updated cache for key: ${key}`);
    } catch (e) {
      // Storage full or blocked: the site still works, just without a cache
      console.warn(`Could not cache data for key ${key}:`, e);
    }
  }

  // Helper function to get the current app version
  function getCurrentAppVersion() {
    return window.APP_CONFIG.VERSION;
  }

  function getCachedData(key) {
    const cached = localStorage.getItem(key);
    if (!cached) {
      if (DEBUG_CACHE) debugLog('cache', `No cache found for key: ${key}`);
      return null;
    }
    
    try {
      const { data, timestamp, version } = JSON.parse(cached);
      const currentVersion = getCurrentAppVersion();
      
      // Check if cache is expired
      if (Date.now() - timestamp > CACHE_CONFIG.cacheExpiration) {
        if (DEBUG_CACHE) debugLog('cache', `Cache expired for key: ${key}. Last updated: ${new Date(timestamp).toLocaleString()}`);
        localStorage.removeItem(key);
        return null;
      }
      
      // Check if cache version is outdated
      // Important: Only invalidate if 'version' exists in the cache and is different.
      // This allows older caches without a version to still be used until they expire.
      if (typeof version !== 'undefined' && version !== currentVersion) {
        if (DEBUG_CACHE) debugLog('cache', `Cache version mismatch for key: ${key}. Cached: ${version}, Current: ${currentVersion}. Invalidating cache.`);
        localStorage.removeItem(key);
        return null;
      }
      
      if (DEBUG_CACHE) debugLog('cache', `Using cached data for key: ${key}. Version: ${version || 'unknown'}, Age: ${Math.round((Date.now() - timestamp) / 1000 / 60)} minutes`);
      return data; // This should be an array of yoyo/spec objects
    } catch (error) {
      console.error(`Error parsing cache for key: ${key}:`, error);
      localStorage.removeItem(key); // Remove corrupted cache
      return null;
    }
  }

  async function fetchYoyoData() {
    const mainLoadingSpinner = document.getElementById('main-loading-spinner');
    const yoyoGrid           = document.getElementById('yoyo-grid');

    if (DEBUG_DATA) {
      debugLog('data', 'Starting fetchYoyoData...');
      debugLog('data', 'CONFIG:', CONFIG);
      debugLog('data', 'yoyosDataUrl:', CONFIG.yoyosDataUrl);
    }

    // 1) Show spinner & clear grid
    if (mainLoadingSpinner) mainLoadingSpinner.style.display = 'flex';
    if (yoyoGrid) {
      yoyoGrid.style.display = 'grid';
      yoyoGrid.innerHTML = '';
    }

    const cacheKey     = CACHE_CONFIG.yoyosCacheKey;
    const cachedYoyos  = getCachedData(cacheKey);
    const hasCache     = Boolean(cachedYoyos);

    // 2) If we have cached data, render it immediately
    if (hasCache) {
      if (DEBUG_CACHE) debugLog('cache', 'Using cached yoyo data');
      isLoading = false;
      yoyoData   = cachedYoyos.filter(y => y && y.model && String(y.model).trim() !== '');
      populateFilters();
      displayYoyoCards();
      updateFavoritesAndOwnedCounts();
      applyLink(false);
      if (DEBUG_DATA) debugLog('data', 'Loaded yoyos:', yoyoData, 'Count:', yoyoData.length);
    }

    // 3) Fetch fresh in background
    try {
      if (DEBUG_DATA) {
        debugLog('data', 'Fetching latest yoyo data…');
        debugLog('data', 'URL:', CONFIG.yoyosDataUrl);
      }
      const resp = await fetch(CONFIG.yoyosDataUrl, { cache: 'no-cache' });
      if (!resp.ok) {
        throw new Error(`HTTP error! status: ${resp.status}`);
      }
      const fresh = await resp.json();
      if (DEBUG_DATA) debugLog('data', 'Received fresh data:', fresh);

      if (!Array.isArray(fresh)) {
        throw new Error('Yoyo data was not a list');
      }
      const freshYoyos = fresh.filter(y => y && y.model && String(y.model).trim() !== '');

      // Never replace good cached data with an empty response
      if (hasCache && freshYoyos.length === 0) {
        throw new Error('Yoyo data was empty');
      }

      // 4) Save it (this also restarts the 24h expiry), and redraw only if something changed
      setCachedData(cacheKey, freshYoyos);
      if (!hasCache) {
        yoyoData = freshYoyos;
        populateFilters();
      } else if (JSON.stringify(freshYoyos) !== JSON.stringify(cachedYoyos)) {
        yoyoData = freshYoyos;
        populateFilters();
        redrawLoadedCards();
      }
    } catch (err) {
      console.error('Error fetching yoyo data:', err);
      console.error('Error details:', {
        message: err.message,
        stack: err.stack,
        url: CONFIG.yoyosDataUrl
      });
    } finally {
      // 5) Hide spinner and, if this was the first load, draw cards
      if (mainLoadingSpinner) mainLoadingSpinner.style.display = 'none';
      isLoading = false;

      // With a cache, the cards are already on screen.
      if (!hasCache) {
        displayYoyoCards();
        updateFavoritesAndOwnedCounts();
      }
      applyLink(true);
    }
  }

  function useSpecs(specs) {
    specsData = specs.filter(s => s && s.model && String(s.model).trim() !== '');
    specsByModel = new Map(specsData.map(s => [s.model, s]));
    // A link can ask for sizes before they have arrived
    if (linkApplied && (window.SizeFilter.isActive(sizeFilter) || sortField())) {
      populateFilters();
      redrawLoadedCards();
    }
  }

  // The size being sorted by, or '' when sorting by date
  function sortField() {
    const [field, direction] = sortBy.split('-');
    return direction ? field : '';
  }

  async function fetchSpecsData() {
    // 1) Render cached specs if any
    const cacheKey    = CACHE_CONFIG.specsCacheKey;
    const cachedSpecs = getCachedData(cacheKey);
    if (cachedSpecs) {
      if (DEBUG_CACHE) debugLog('cache', 'Using cached specs data');
      useSpecs(cachedSpecs);
      if (DEBUG_DATA) debugLog('data', 'Loaded specs:', specsData, 'Count:', specsData.length);
    }

    // 2) Always fetch fresh specs
    try {
      if (DEBUG_DATA) debugLog('data', 'Fetching latest specs data…');
      const resp  = await fetch(CONFIG.specsDataUrl, { cache: 'no-cache' });
      const fresh = await resp.json();

      // 3) If no cache, or data changed, update cache & UI
      if (!cachedSpecs || JSON.stringify(fresh) !== JSON.stringify(cachedSpecs)) {
        if (DEBUG_DATA) debugLog('data', 'New specs data received, updating cache & UI');
        useSpecs(fresh);
        setCachedData(cacheKey, specsData);
        if (DEBUG_DATA) debugLog('data', 'Loaded specs:', specsData, 'Count:', specsData.length);
      } else {
        if (DEBUG_DATA) debugLog('data', 'Specs data unchanged');
      }
    } catch (err) {
      console.error('Error fetching specs data:', err);
      // keep cached specsData (or empty array if none)
    }
  }

  // Dates are stored as plain days (YYYY-MM-DD), which JavaScript reads as UTC, so show them in UTC too
  function formatDate(dateString, month = 'long') {
    if (!dateString) return 'Unknown';
    const date = new Date(dateString);
    if (isNaN(date)) return dateString;
    return date.toLocaleDateString('en-US', { year: 'numeric', month, day: 'numeric', timeZone: 'UTC' });
  }

  // Call when the data or any filter changes
  function populateFilters() {
    modelFamilies = window.groupModels(yoyoData);
    familyOf = new Map(modelFamilies.flatMap(f => f.models.map(model => [model, f.id])));
    updatePickerButton('model-filter', modelLabel(), 'Models', countBy(filterYoyos(yoyoData, 'model'), 'model').size);
    updatePickerButton('colorway-filter', selectedColorway, 'Colorways',
      countBy(filterYoyos(yoyoData, 'colorway').filter(y => y.colorway), 'colorway').size);
    document.getElementById('size-filter').setAttribute('data-active', String(window.SizeFilter.isActive(sizeFilter) || isSorted()));
    showActiveFilters();
  }

  function isSorted() {
    return sortBy !== window.SizeFilter.DEFAULT_SORT;
  }

  function modelLabel() {
    const family = modelFamilies.find(f => f.id === selectedFamily);
    return family ? `All ${family.name}` : selectedModel;
  }

  function updatePickerButton(id, selected, plural, total) {
    const button = document.getElementById(id);
    button.querySelector('.picker-button-label').textContent = selected || `${plural} (${total})`;
    button.setAttribute('data-active', String(Boolean(selected)));
  }

  // One removable tag per filter in use
  function showActiveFilters() {
    const container = document.getElementById('active-filters');
    const filters = [
      [searchTerm && `"${searchTerm}"`, () => { searchTerm = ''; document.getElementById('search').value = ''; }],
      [modelLabel(), () => { selectedModel = ''; selectedFamily = ''; }],
      [selectedColorway, () => { selectedColorway = ''; }],
      ...window.SizeFilter.tags(sizeFilter).map(({ key, label }) =>
        [label, () => { sizeFilter[key] = window.SizeFilter.empty()[key]; }]),
      [showWishlist && 'Want', () => { showWishlist = false; }],
      [showOwned && 'Own', () => { showOwned = false; }],
      [isSorted() && window.SizeFilter.sortLabel(sortBy), () => { sortBy = window.SizeFilter.DEFAULT_SORT; }]
    ].filter(([label]) => label);

    container.innerHTML = '';
    container.hidden = filters.length === 0;
    filters.forEach(([label, remove]) => {
      const tag = document.createElement('button');
      tag.type = 'button';
      tag.className = 'filter-tag';
      tag.setAttribute('aria-label', `Remove filter: ${label}`);
      const text = document.createElement('span');
      text.textContent = label;
      tag.append(text, '×');
      tag.addEventListener('click', () => {
        remove();
        filtersChanged();
        (container.querySelector('button') || document.getElementById('model-filter')).focus();
      });
      container.appendChild(tag);
    });

    if (window.SizeFilter.isActive(sizeFilter)) {
      const { unknown } = sizeInfo(sizeFilter);
      if (unknown > 0) {
        const note = document.createElement('p');
        note.className = 'filter-note';
        note.textContent = `${unknown} more might fit, but their details aren't listed yet.`;
        container.appendChild(note);
      }
    }
  }

  // How many releases a size filter leaves, and how many can't be checked
  function sizeInfo(filter) {
    const results = filterYoyos(yoyoData, 'size')
      .map(y => window.SizeFilter.matches(filter, y.model, specsByModel.get(y.model)));
    return { count: results.filter(r => r === true).length, unknown: results.filter(r => r === null).length };
  }

  function countBy(yoyos, field) {
    const counts = new Map();
    yoyos.forEach(y => counts.set(y[field], (counts.get(y[field]) || 0) + 1));
    return counts;
  }

  // Small copy first, then the full photo, then the placeholder
  function photoSources(yoyo) {
    const full = yoyo && yoyo.image_url;
    return full
      ? [full.replace('assets/', 'thumbs/').replace(/\.\w+$/, '.jpg'), full, CONFIG.placeholderImage]
      : [CONFIG.placeholderImage];
  }

  function setPhoto(image, yoyo) {
    const sources = photoSources(yoyo);
    image.onerror = () => {
      if (sources.length > 0) image.src = sources.shift();
    };
    image.src = sources.shift();
  }

  // The picker offers only what the other filters leave, so every choice has results
  function getChoices(field) {
    return field === 'model' ? modelChoices() : colorwayChoices();
  }

  // One item per value, with its newest photo. Prototypes only stand in when there is nothing else.
  function itemsBy(field, yoyos) {
    const groups = new Map();
    yoyos.forEach(y => {
      if (!groups.has(y[field])) groups.set(y[field], []);
      groups.get(y[field]).push(y);
    });
    const rank = y => `${y.image_url ? 1 : 0}${y.is_prototype ? 0 : 1}${y.release_date || ''}`;
    return new Map([...groups].map(([value, group]) => [value, {
      value,
      label: value,
      count: group.length,
      yoyo: group.reduce((best, y) => (rank(y) > rank(best) ? y : best))
    }]));
  }

  function modelChoices() {
    const items = itemsBy('model', filterYoyos(yoyoData, 'model'));
    const tiles = [];
    const searchable = [];
    modelFamilies.forEach(family => {
      const models = family.models.filter(model => items.has(model)).map(model => items.get(model));
      if (models.length > 1) {
        const all = {
          value: `family:${family.id}`,
          label: `All ${family.name}`,
          count: models.reduce((sum, item) => sum + item.count, 0),
          yoyo: models.reduce((most, item) => (item.count > most.count ? item : most)).yoyo
        };
        tiles.push({ ...all, label: family.name, children: [all, ...models] });
        searchable.push(all);
      } else {
        tiles.push(...models);
      }
      searchable.push(...models);
    });
    return {
      title: 'Pick a model', placeholder: 'Type to find, like "ban 18"', allLabel: 'Show all models',
      selected: selectedFamily ? `family:${selectedFamily}` : selectedModel,
      sections: [{ items: tiles }], searchable
    };
  }

  function colorwayChoices() {
    const available = filterYoyos(yoyoData, 'colorway');
    const byName = [...itemsBy('colorway', available.filter(y => y.colorway)).values()]
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
    const mostFirst = [...byName].sort((a, b) => b.count - a.count);
    // Most colorways were only made once, so show the ones that come back first
    const sections = available.length === yoyoData.length
      ? [
        { heading: 'On several yoyos', items: mostFirst.filter(item => item.count > 1) },
        { heading: 'One-offs', plain: true, items: byName.filter(item => item.count === 1) }
      ]
      : [{ items: mostFirst }];
    return {
      title: 'Pick a colorway', placeholder: 'Type to find a colorway', allLabel: 'Show all colorways',
      selected: selectedColorway, sections, searchable: mostFirst
    };
  }

  function parseDate(dateString) {
    if (!dateString) return new Date(0);
    
    // Handle your date format "Month DD YYYY"
    const parts = dateString.match(/([A-Za-z]+)\s+(\d+)\s+(\d{4})/);
    if (parts) {
      const months = {
        'January': 0, 'February': 1, 'March': 2, 'April': 3, 'May': 4, 'June': 5,
        'July': 6, 'August': 7, 'September': 8, 'October': 9, 'November': 10, 'December': 11
      };
      return new Date(parts[3], months[parts[1]], parts[2]);
    }
    return new Date(dateString);
  }

  // skip leaves out one filter, to work out what its panel can offer
  function filterYoyos(yoyos, skip = '') {
    if (!yoyos) return [];
    
    return yoyos.filter(yoyo => {
      if (!yoyo) return false;

      const searchTerms = (searchTerm || '').toLowerCase().split(' ').filter(term => term.length > 0);
      
      // Single-select filter logic
      if (
        (skip !== 'model' && selectedModel && yoyo.model !== selectedModel) ||
        (skip !== 'model' && selectedFamily && familyOf.get(yoyo.model) !== selectedFamily) ||
        (skip !== 'colorway' && selectedColorway && String(yoyo.colorway) !== selectedColorway)
      ) {
        return false;
      }

      if (skip !== 'size' && specsByModel.size > 0
        && window.SizeFilter.matches(sizeFilter, yoyo.model, specsByModel.get(yoyo.model)) !== true) {
        return false;
      }
      
      // Check wishlist filter
      if (showWishlist) {
        const wishlistKey = `wishlist_${yoyo.model}_${yoyo.colorway}`;
        if (localStorage.getItem(wishlistKey) !== '1') {
          return false;
        }
      }
      
      // Check owned filter
      if (showOwned) {
        const ownedKey = `owned_${yoyo.model}_${yoyo.colorway}`;
        if (localStorage.getItem(ownedKey) !== '1') {
          return false;
        }
      }

      // If no search terms, return true (filters already applied)
      if (searchTerms.length === 0) {
        return true;
      }

      // Match all search terms
      const modelText = String(yoyo.model || '').toLowerCase();
      const colorwayText = String(yoyo.colorway || '').toLowerCase();
      const typeText = String(yoyo.type || '').toLowerCase();
      const descriptionText = String(yoyo.description || '').toLowerCase();

      return searchTerms.every(term => 
        modelText.includes(term) ||
        colorwayText.includes(term) ||
        typeText.includes(term) ||
        descriptionText.includes(term)
      );
    });
  }

  function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
      const later = () => {
        clearTimeout(timeout);
        func(...args);
      };
      clearTimeout(timeout);
      timeout = setTimeout(later, wait);
    };
  }

  function updateClearFiltersButton() {
    const clearFiltersBtn = document.getElementById('clear-filters');
    const hasActiveFilters = searchTerm || selectedModel || selectedFamily || selectedColorway || showWishlist || showOwned || window.SizeFilter.isActive(sizeFilter) || isSorted();
    
    if (hasActiveFilters) {
      clearFiltersBtn.classList.add('active');
      clearFiltersBtn.setAttribute('data-active', 'true');
    } else {
      clearFiltersBtn.classList.remove('active');
      clearFiltersBtn.setAttribute('data-active', 'false');
    }
  }

  // Call after changing any filter. Filters add up; each one only clears itself.
  function filtersChanged() {
    ['wishlist', 'owned'].forEach(name => {
      const on = name === 'wishlist' ? showWishlist : showOwned;
      const button = document.getElementById(`show-${name}`);
      button.classList.toggle('active', on);
      button.setAttribute('data-active', String(on));
    });
    currentPage = 1;
    populateFilters();
    updateClearFiltersButton();
    scrollToTopSmooth();
    displayYoyoCards(true);
  }

  document.getElementById('search').addEventListener('input', debounce((e) => {
    searchTerm = e.target.value.toLowerCase();
    filtersChanged();
    if (searchTerm) trackEvent('Engagement', 'Search', searchTerm, null, { search_term: searchTerm });
  }, 300));

  document.getElementById('clear-search').addEventListener('click', () => {
    searchTerm = '';
    document.getElementById('search').value = '';
    filtersChanged();
  });

  const openPicker = window.createPicker({
    getChoices,
    setPhoto,
    onPick(field, value, label) {
      if (field === 'model') {
        selectedFamily = value.startsWith('family:') ? value.slice('family:'.length) : '';
        selectedModel = selectedFamily ? '' : value;
      } else {
        selectedColorway = value;
      }
      filtersChanged();
      if (value) trackEvent('Engagement', field === 'model' ? 'Filter Model' : 'Filter Colorway', label);
    }
  });
  document.getElementById('model-filter').addEventListener('click', () => openPicker('model'));
  document.getElementById('colorway-filter').addEventListener('click', () => openPicker('colorway'));

  const openSizePanel = window.SizeFilter.createPanel({
    getInfo: sizeInfo,
    getRange(key) {
      const sizes = yoyoData.map(y => specsByModel.get(y.model)?.[key]).filter(size => typeof size === 'number');
      return sizes.length > 0 ? [Math.min(...sizes), Math.max(...sizes)] : [];
    },
    onApply(filter, sort) {
      const before = window.SizeFilter.tags(sizeFilter).map(({ label }) => label);
      const sortChanged = sort !== sortBy;
      sizeFilter = filter;
      sortBy = sort;
      filtersChanged();
      window.SizeFilter.tags(filter).filter(({ label }) => !before.includes(label))
        .forEach(({ label }) => trackEvent('Engagement', 'Filter Size', label));
      if (sortChanged) trackEvent('Engagement', sortField() ? 'Sort Size' : 'Sort Date', window.SizeFilter.sortLabel(sort));
    }
  });
  document.getElementById('size-filter').addEventListener('click', () => openSizePanel(sizeFilter, sortBy));

  // From the detail view: show everything with the same model or colorway
  function showAllLike(field, value) {
    const show = () => {
      if (field === 'model') selectedModel = value;
      else selectedColorway = value;
      filtersChanged();
      trackEvent('Engagement', field === 'model' ? 'Filter Model' : 'Filter Colorway', value);
    };
    closeModal();
    resetFilters();
    if (backPending) afterBack = show;
    else show();
  }

  function createSkeletonCard() {
    const card = document.createElement('div');
    card.classList.add('skeleton-card', 'skeleton');
    return card;
  }

  function updateResultsCounter(filteredCount) {
    const counter = document.getElementById('results-counter');
    const total = yoyoData.length;
    
    if (filteredCount === total) {
      counter.textContent = `Showing all ${total} yoyos`;
    } else {
      counter.textContent = `Showing ${filteredCount} of ${total} yoyos`;
    }
  }

  function updateFavoritesAndOwnedCounts() {
    // Count wishlist
    let wishlistCount = 0;
    let ownedCount = 0;
    
    // Loop through all yoyos to count wishlist and owned
    yoyoData.forEach(yoyo => {
      const wishlistKey = `wishlist_${yoyo.model}_${yoyo.colorway}`;
      const ownedKey = `owned_${yoyo.model}_${yoyo.colorway}`;
      
      if (localStorage.getItem(wishlistKey) === '1') {
        wishlistCount++;
      }
      
      if (localStorage.getItem(ownedKey) === '1') {
        ownedCount++;
      }
    });
    
    // Update button text
    const wishlistBtn = document.getElementById('show-wishlist');
    const ownedBtn = document.getElementById('show-owned');
    
    if (wishlistBtn) {
      wishlistBtn.innerHTML = `<span class="filter-text">Want (${wishlistCount})</span>`;
    }
    
    if (ownedBtn) {
      ownedBtn.innerHTML = `<span class="filter-text">Own (${ownedCount})</span>`;
    }
  }

  function displayYoyoCards(shouldClearGrid = false) {
    const yoyoGrid = document.getElementById('yoyo-grid');
    
    if (isLoading) {
      // Show skeleton loading state
      yoyoGrid.innerHTML = '';
      for (let i = 0; i < itemsPerPage; i++) {
        yoyoGrid.appendChild(createSkeletonCard());
      }
      return;
    }

    // Keep the address in step with the filters, so it can be shared
    if (linkApplied) {
      window.history.replaceState(window.history.state, '', addressFor(openSlug));
    }

    // Get filtered yoyos
    let filtered = filterYoyos(yoyoData);

    const byNewest = (a, b) => parseDate(b.release_date) - parseDate(a.release_date);
    const field = sortField();
    if (field) {
      // Releases with no size listed go last either way
      const direction = sortBy.endsWith('-asc') ? 1 : -1;
      const size = y => specsByModel.get(y.model)?.[field] ?? null;
      filtered.sort((a, b) => (size(a) === null) - (size(b) === null)
        || direction * (size(a) - size(b)) || byNewest(a, b));
    } else {
      filtered.sort(sortBy === 'oldest' ? (a, b) => byNewest(b, a) : byNewest);
    }

    // Update results counter
    updateResultsCounter(filtered.length);
    
    // Update wishlist and owned counts
    updateFavoritesAndOwnedCounts();

    // Display no results message if needed
    if (filtered.length === 0) {
      const noResults = document.createElement('div');
      noResults.classList.add('col-span-full', 'text-center', 'py-8', 'text-gray-400');
      noResults.textContent = 'No yoyos match these filters. Try removing one, or use Clear Filters.';
      yoyoGrid.innerHTML = '';
      yoyoGrid.appendChild(noResults);
      return;
    }

    // Calculate start and end indices for the current page
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = currentPage * itemsPerPage;
    const paginatedYoyos = filtered.slice(startIndex, endIndex);

    // Clear the grid if it's the first page or if filters have changed
    if (currentPage === 1 || shouldClearGrid) {
      yoyoGrid.innerHTML = '';
    }

    // Create and append yoyo cards
    paginatedYoyos.forEach(yoyo => {
      const yoyoCard = createYoyoCard(yoyo);
      yoyoGrid.appendChild(yoyoCard);
    });

    // Show/hide loading spinner based on whether there are more items to load
    const loadingSpinner = document.getElementById('main-loading-spinner');
    if (loadingSpinner) {
      loadingSpinner.style.display = endIndex < filtered.length ? 'flex' : 'none';
    }

    // Log for debugging
    if (DEBUG_UI) {
      debugLog('ui', 'Displaying yoyos:', {
        currentPage,
        itemsPerPage,
        startIndex,
        endIndex,
        totalFiltered: filtered.length,
        remaining: filtered.length - endIndex,
        shouldClearGrid,
        gridChildren: yoyoGrid.children.length
      });
    }
  }

  // Redraw every page loaded so far, so visitors who have scrolled keep their place
  function redrawLoadedCards() {
    const loadedPages = currentPage;
    for (currentPage = 1; currentPage <= loadedPages; currentPage++) {
      displayYoyoCards(currentPage === 1);
    }
    currentPage = loadedPages;
  }

  // Want / Own buttons, used on the cards and in the detail view.
  // The storage keys hold visitors' existing marks, so never change their format.
  const MARKS = [
    {
      prefix: 'wishlist', label: 'Want', add: 'Add to Wishlist', remove: 'Remove from Wishlist',
      icon: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>'
    },
    {
      prefix: 'owned', label: 'Own', add: 'Mark as Owned', remove: 'Remove from Owned',
      icon: '<path d="M20 6 9 17l-5-5"/>'
    }
  ];

  function createMarkButtons(yoyo) {
    const row = document.createElement('div');
    row.classList.add('card-actions');
    MARKS.forEach(mark => {
      const key = `${mark.prefix}_${yoyo.model}_${yoyo.colorway}`;
      const button = document.createElement('button');
      button.type = 'button';
      button.classList.add('mark-btn', `${mark.prefix}-btn`);
      button.dataset.markKey = key;
      button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${mark.icon}</svg><span>${mark.label}</span>`;
      const show = () => {
        const active = Boolean(localStorage.getItem(key));
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
        button.title = active ? mark.remove : mark.add;
      };
      show();
      button.addEventListener('marks-changed', show);
      button.addEventListener('click', (e) => {
        e.stopPropagation(); // Prevent modal from opening
        const adding = !localStorage.getItem(key);
        if (adding) {
          localStorage.setItem(key, '1');
        } else {
          localStorage.removeItem(key);
        }
        trackEvent('Engagement', adding ? mark.add.replace('Mark as', 'Add to') : mark.remove, yoyo.model, null,
          { model: yoyo.model, colorway: yoyo.colorway });
        // The same release can be on screen twice: its card and the detail view
        document.querySelectorAll('.mark-btn').forEach(other => {
          if (other.dataset.markKey === key) other.dispatchEvent(new Event('marks-changed'));
        });
        updateFavoritesAndOwnedCounts();
      });
      // Enter and Space on a button must not also open the card
      button.addEventListener('keydown', e => e.stopPropagation());
      row.appendChild(button);
    });
    return row;
  }

  // Give a card or the detail view its release's own two colors (tools/make_colors.py)
  function paint(element, slug) {
    element.dataset.paint = slug;
    const colors = releaseColors[slug] || [];
    ['--c1', '--c2'].forEach((name, i) => {
      if (colors[i]) element.style.setProperty(name, colors[i]);
      else element.style.removeProperty(name);
    });
  }

  // Only decoration: without it, everything keeps the plain metal tone
  async function loadColors() {
    try {
      const response = await fetch(CONFIG.colorsDataUrl, { cache: 'no-cache' });
      if (!response.ok) return;
      releaseColors = await response.json();
      document.querySelectorAll('[data-paint]').forEach(element => paint(element, element.dataset.paint));
    } catch (error) {
      debugLog('data', 'Colors not loaded', error);
    }
  }

  function createYoyoCard(yoyo) {
    const name = [yoyo.model, yoyo.colorway].filter(Boolean).join(' - ');
    const card = document.createElement('div');
    card.classList.add('card');
    if (!yoyo.colorway) card.classList.add('no-colorway');
    paint(card, yoyo.slug);
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', name);

    // Add loading state for image with a uniform square container
    const imageContainer = document.createElement('div');
    imageContainer.classList.add('card-image-container');

    const image = document.createElement('img');
    image.classList.add('card-image');

    image.alt = name;
    image.loading = 'lazy'; // Must be set before src
    
    // Add loading spinner for image
    const imageSpinner = document.createElement('div');
    imageSpinner.classList.add('loading-spinner');
    imageContainer.appendChild(imageSpinner);

    const sources = photoSources(yoyo);
    image.onload = () => {
      imageSpinner.style.display = 'none';
    };
    image.onerror = () => {
      if (sources.length > 0) {
        image.src = sources.shift();
      } else {
        imageSpinner.style.display = 'none';
      }
    };
    image.src = sources.shift();
    imageContainer.appendChild(image);
    card.appendChild(imageContainer);

    // Card content
    const content = document.createElement('div');
    content.classList.add('card-content');

    const model = document.createElement('h3');
    model.classList.add('model-name');
    model.textContent = yoyo.model;

    const colorway = document.createElement('p');
    colorway.classList.add('colorway-name');
    colorway.textContent = yoyo.colorway;

    const details = document.createElement('div');
    details.classList.add('card-details');
    
    const facts = [
      yoyo.release_date && formatDate(yoyo.release_date, 'short'),
      yoyo.quantity && `${yoyo.quantity} made`,
      yoyo.type
    ].filter(Boolean);
    if (facts.length > 0) {
      const line = document.createElement('p');
      line.classList.add('card-facts');
      facts.forEach(text => {
        const fact = document.createElement('span');
        fact.textContent = text;
        line.appendChild(fact);
      });
      details.appendChild(line);
    }

    // Only while sizes matter, to keep the cards short
    if (window.SizeFilter.isActive(sizeFilter) || sortField()) {
      const size = document.createElement('p');
      size.textContent = window.SizeFilter.describe(specsByModel.get(yoyo.model)) || 'Size not listed';
      details.appendChild(size);
    }

    content.appendChild(model);
    content.appendChild(colorway);
    content.appendChild(details);

    // Show description on card
    if (yoyo.description) {
      const cardDesc = document.createElement('p');
      cardDesc.classList.add('card-description');
      cardDesc.textContent = yoyo.description;
      content.appendChild(cardDesc);
    }

    const tags = [yoyo.is_prototype && 'Prototype', yoyo.is_glitch && 'Glitch'].filter(Boolean);
    if (tags.length > 0) {
      const tagRow = document.createElement('div');
      tagRow.classList.add('card-tags');
      tags.forEach(text => {
        const tag = document.createElement('span');
        tag.classList.add('card-tag');
        tag.textContent = text;
        tagRow.appendChild(tag);
      });
      content.appendChild(tagRow);
    }

    const actions = createMarkButtons(yoyo);
    card.appendChild(content);
    card.appendChild(actions);

    // Add click handler for modal
    card.addEventListener('click', () => openModal(yoyo));

    // Add keyboard event listener
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openModal(yoyo);
      }
    });

    return card;
  }

  function showSpecs(model) {
    const specs = specsData.find(spec => spec.model === model);
    if (specs) {
      // Create modal content
      let html = `<h2 class="specs-title">${model} Specs</h2><ul>`;
      for (const [key, value] of Object.entries(specs)) {
        if (key !== "Model" && value && value !== "N/A" && value !== "-") {
          html += `<li><strong>${key.replace(/_/g, ' ')}:</strong> ${value}</li>`;
        }
      }
      html += "</ul>";
      // Show in modal
      modalMainImage.src = ""; // Hide main image for specs
      modalImages.innerHTML = html;
      modal.classList.remove('hidden');
    }
  }

  function closeModal() {
    const cameFromList = window.history.state && window.history.state.modal;
    hideModal();
    if (cameFromList) {
      backPending = true;
      window.history.back(); // Undo the step added when it was opened
    } else {
      window.history.replaceState(null, '', addressFor(null));
    }
  }

  function hideModal() {
    openSlug = null;
    const modal = document.getElementById('modal');
    const modalMainImage = document.getElementById('modal-main-image');
    const modalImages = document.getElementById('modal-images');
    const modalDetails = document.getElementById('modal-details');

    if (modal) {
    modal.classList.add('hidden');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
    if (modalMainImage) modalMainImage.src = '';
    if (modalImages) modalImages.innerHTML = '';
    if (modalDetails) modalDetails.innerHTML = '';

    // Return focus to the last focused element
    const lastFocusedElement = document.querySelector('.yoyo-card:focus');
    if (lastFocusedElement) {
      lastFocusedElement.focus();
    }
  }

  function setupModalListeners() {
    const modal = document.getElementById('modal');
    const modalOverlay = document.getElementById('modal-overlay');
    const closeModalBtn = document.getElementById('close-modal');
    const modalMainImage = document.getElementById('modal-main-image');
    const modalImages = document.getElementById('modal-images');
    const modalContent = modal.querySelector('.modal-content');

    // Only add touch events on mobile devices
    if (window.innerWidth <= 768) {
      // Touch event variables
      let touchStartY = 0;
      let touchEndY = 0;
      let canSwipeClose = false;
      const swipeThreshold = 100; // Minimum distance for swipe

      // Handle touch start
      modalContent.addEventListener('touchstart', (e) => {
        touchStartY = e.touches[0].clientY;
        touchEndY = touchStartY; // A tap with no movement is not a swipe
        canSwipeClose = modalContent.scrollTop <= 0; // Otherwise the visitor is scrolling back up
      }, { passive: true });

      // Handle touch move
      modalContent.addEventListener('touchmove', (e) => {
        if (!canSwipeClose) return;
        touchEndY = e.touches[0].clientY;
        const swipeDistance = touchEndY - touchStartY;
        
        // Only allow downward swipe
        if (swipeDistance > 0) {
          // Add transform to follow finger
          modalContent.style.transform = `translateY(${swipeDistance}px)`;
          // Add opacity to overlay based on swipe distance
          modalOverlay.style.opacity = 1 - (swipeDistance / 500);
        }
      }, { passive: true });

      // Handle touch end
      modalContent.addEventListener('touchend', () => {
        const swipeDistance = touchEndY - touchStartY;
        
        // Reset transform and opacity
        modalContent.style.transform = '';
        modalOverlay.style.opacity = '';
        
        // If swipe distance is greater than threshold, close modal
        if (swipeDistance > swipeThreshold) {
          closeModal();
        }
      }, { passive: true });
    }

    // Handle escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
        closeModal();
      }
    });

    // Handle keyboard navigation in modal
    modal.addEventListener('keydown', (e) => {
      if (modal.classList.contains('hidden')) return;

      switch (e.key) {
        case 'ArrowLeft':
          const prevThumb = document.querySelector('.modal-thumbnail.active')?.previousElementSibling;
          if (prevThumb) prevThumb.click();
          break;
        case 'ArrowRight':
          const nextThumb = document.querySelector('.modal-thumbnail.active')?.nextElementSibling;
          if (nextThumb) nextThumb.click();
          break;
      }
    });

    // Close modal when clicking the overlay
    modalOverlay.addEventListener('click', () => {
      closeModal();
    });

    if (closeModalBtn) {
      closeModalBtn.addEventListener('click', closeModal);
      closeModalBtn.setAttribute('aria-label', 'Close modal');
    }

    // Prevent clicks inside modal content from closing the modal
    if (modalContent) {
      modalContent.addEventListener('click', (e) => {
        e.stopPropagation();
      });
    }
  }

  function updateThumbnails(images, activeIndex, modalMainImage, mainImageSpinner) {
    const modalImages = document.getElementById('modal-images');
    modalImages.innerHTML = '';
    modalImages.style.display = images.length > 1 ? 'flex' : 'none';
    
    if (images.length > 1) {
      // Create thumbnails for all images, highlighting the active one
      images.forEach((url, index) => {
        const thumbContainer = document.createElement('div');
        thumbContainer.classList.add('thumbnail-container');
        
        const thumb = document.createElement('img');
        thumb.src = CONFIG.placeholderImage;
        thumb.loading = 'lazy';
        thumb.classList.add('modal-thumbnail');
        
        // Add active class to the current thumbnail
        if (index === activeIndex) {
          thumb.classList.add('active');
        }
        
        const thumbSpinner = document.createElement('div');
        thumbSpinner.classList.add('loading-spinner');
        thumbContainer.appendChild(thumbSpinner);
        thumbContainer.appendChild(thumb);
        
        // Load the actual thumbnail image
        const actualThumb = new Image();
        actualThumb.onload = () => {
          thumb.src = url;
          thumbSpinner.style.display = 'none';
        };
        actualThumb.onerror = () => {
          thumbSpinner.style.display = 'none';
        };
        actualThumb.src = url;
        
        thumb.addEventListener('click', () => {
          modalMainImage.src = CONFIG.placeholderImage;
          if (mainImageSpinner) {
            mainImageSpinner.style.display = 'block';
          }
          
          const newMainImage = new Image();
          newMainImage.onload = () => {
            modalMainImage.src = url;
            if (mainImageSpinner) {
              mainImageSpinner.style.display = 'none';
            }
            // Update thumbnails after loading new image
            updateThumbnails(images, index, modalMainImage, mainImageSpinner);
          };
          newMainImage.onerror = () => {
            if (mainImageSpinner) {
              mainImageSpinner.style.display = 'none';
            }
          };
          newMainImage.src = url;
        });
        
        modalImages.appendChild(thumbContainer);
      });
    }
  }

  // history: 'push' from a click, 'replace' from a link, 'none' for Back/Forward
  function openModal(yoyo, history = 'push') {
    if (backPending && history === 'push') {
      afterBack = () => openModal(yoyo);
      return;
    }
    openSlug = yoyo.slug;
    if (history === 'push') {
      window.history.pushState({ modal: true }, '', addressFor(openSlug));
    } else if (history === 'replace') {
      window.history.replaceState(null, '', addressFor(openSlug));
    }

    const modal = document.getElementById('modal');
    const modalMainImage = document.getElementById('modal-main-image');
    const modalImages = document.getElementById('modal-images');
    const modalDetails = document.getElementById('modal-details');
    const modalContent = modal.querySelector('.modal-content');
  
    paint(modal, yoyo.slug);

    // Show modal and set focus
    modal.classList.remove('hidden');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    
    // Focus the close button
    const closeModalBtn = document.getElementById('close-modal');
    if (closeModalBtn) {
      closeModalBtn.focus();
    }
  
    // Create array of all images
    const images = [yoyo.image_url || CONFIG.placeholderImage];
    if (yoyo.additional_images) {
      const additionalImages = yoyo.additional_images
        .split(',')
        .map(url => url.trim())
        .filter(url => url.length > 0);
      images.push(...additionalImages);
    }
  
    // Load main image with loading state
    modalMainImage.src = CONFIG.placeholderImage;
    const mainImageContainer = modalMainImage.parentElement;
    const mainImageSpinner = mainImageContainer.querySelector('.loading-spinner');
    
    if (mainImageSpinner) {
      mainImageSpinner.style.display = 'block';
    }
    
    const tempImage = new Image();
    tempImage.onload = () => {
      modalMainImage.src = images[0];
      if (mainImageSpinner) {
        mainImageSpinner.style.display = 'none';
      }
      // Initialize thumbnails after loading first image
      updateThumbnails(images, 0, modalMainImage, mainImageSpinner);
    };
    tempImage.onerror = () => {
      if (mainImageSpinner) {
        mainImageSpinner.style.display = 'none';
      }
    };
    tempImage.src = images[0];
  
    // Show loading state for specs
    modalDetails.innerHTML = `
      <div class="modal-details-content">
        <div class="modal-header">
          <h2><button type="button" class="modal-title" title="See every ${escapeHtml(yoyo.model)}">${escapeHtml(yoyo.model)}</button></h2>
          ${yoyo.colorway ? `<p><button type="button" class="modal-subtitle" title="See every yoyo in ${escapeHtml(yoyo.colorway)}">${escapeHtml(yoyo.colorway)}</button></p>` : ''}
        </div>

        <div class="modal-actions"></div>

        <div class="modal-info">
          ${yoyo.release_date && formatDate(yoyo.release_date) !== 'Unknown' ? `
            <p class="modal-info-row">
              <span class="modal-label">Released:</span>
              <span class="modal-value">${formatDate(yoyo.release_date)}</span>
            </p>
          ` : ''}
          ${yoyo.quantity ? `
            <p class="modal-info-row">
              <span class="modal-label">Quantity:</span>
              <span class="modal-value">${escapeHtml(yoyo.quantity)}</span>
            </p>
          ` : ''}
          ${yoyo.type ? `
            <p class="modal-info-row">
              <span class="modal-label">Sold through:</span>
              <span class="modal-value">${escapeHtml(yoyo.type)}</span>
            </p>
          ` : ''}
        </div>

        ${yoyo.description ? `
          <div class="modal-description">
            <h3 class="modal-section-title">Description</h3>
            <p class="modal-description-text">${escapeHtml(yoyo.description)}</p>
          </div>
        ` : ''}

        <div class="modal-specs">
          <div class="modal-specs-grid">
            <div class="loading-spinner-container">
              <div class="loading-spinner"></div>
              <p class="loading-text">Loading specs...</p>
            </div>
          </div>
        </div>
      </div>
    `;
    modalDetails.querySelector('.modal-title').addEventListener('click', () => showAllLike('model', yoyo.model));
    const colorwayButton = modalDetails.querySelector('.modal-subtitle');
    if (colorwayButton) colorwayButton.addEventListener('click', () => showAllLike('colorway', String(yoyo.colorway)));

    const modalActions = modalDetails.querySelector('.modal-actions');
    modalActions.appendChild(createMarkButtons(yoyo));
    const shareButton = document.createElement('button');
    shareButton.type = 'button';
    shareButton.classList.add('share-btn');
    shareButton.textContent = 'Copy link';
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) shareButton.textContent = 'Share';
    shareButton.addEventListener('click', () => shareYoyo(yoyo));
    modalActions.appendChild(shareButton);

    // Load specs data if not already loaded
    if (!specsData || specsData.length === 0) {
      fetchSpecsData().then(() => {
        updateModalSpecs(yoyo.model);
      });
    } else {
      updateModalSpecs(yoyo.model);
    }

    // Track modal view
    trackEvent('Content', 'View Yoyo Details', `${yoyo.model} - ${yoyo.colorway}`, null,
      { model: yoyo.model, colorway: yoyo.colorway });

    // Add swipe indicator only on mobile devices
    if (window.innerWidth <= 768) {
      modalContent.querySelectorAll('.modal-swipe-indicator').forEach(el => el.remove());
      const swipeIndicator = document.createElement('div');
      swipeIndicator.className = 'modal-swipe-indicator';
      swipeIndicator.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 19v-14M5 12l7 7 7-7"/>
        </svg>
        <span>Swipe down to close</span>
      `;
      modalContent.insertBefore(swipeIndicator, modalContent.firstChild);

      // Hide swipe indicator after 3 seconds
      setTimeout(() => {
        swipeIndicator.classList.add('hidden');
      }, 3000);
    }
  }

  function updateModalSpecs(model) {
    const modalDetails = document.getElementById('modal-details');
    const specs = specsData.find(spec => spec.model === model);
    
    if (!specs) {
        const specsGrid = modalDetails.querySelector('.modal-specs-grid');
        if (specsGrid) {
            specsGrid.innerHTML = '<div class="modal-specs-empty">No specifications available</div>';
        }
        return;
    }

    // Compose 'Composition' from Body and Rims
    let composition = '';
    const body = specs['body'];
    const rims = specs['rims'];
    if (body && body !== 'N/A' && body !== '-') {
        if (rims && rims !== 'N/A' && rims !== '-') {
            composition = `${body} with ${rims} rings`;
        } else {
            composition = body;
        }
    }

    const specFields = [
        { key: 'info', label: 'Additional Info' },
        { key: 'dia', label: 'Diameter', unit: 'mm' },
        { key: 'wid', label: 'Width', unit: 'mm' },
        { key: 'wt', label: 'Weight', unit: 'g' },
        { key: 'pads', label: 'Response' },
        { key: 'bearing', label: 'Bearing' },
        { key: 'axle', label: 'Axle', unit: 'mm' },     
        { key: 'released', label: 'Model Released' },
        { key: 'status', label: 'Status' },
        { key: 'source', label: 'Source' }
    ];

    let specHtml = '';
    if (composition) {
        specHtml += `<div class="modal-specs-label">Composition:</div><div class="modal-specs-value">${composition}</div>`;
    }
    
    specHtml += specFields
        .filter(field => specs[field.key] && specs[field.key] !== 'N/A' && specs[field.key] !== '-')
        .map(field => {
            let value = specs[field.key];
            if (field.key === 'released') {
                const date = new Date(value);
                if (!isNaN(date)) {
                    value = date.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
                }
            } else if (field.unit && value && !String(value).includes(field.unit)) {
                value = `${value} ${field.unit}`;
            }
            return `<div class="modal-specs-label">${field.label}:</div><div class="modal-specs-value">${value}</div>`;
        })
        .join('');

    const specsSection = modalDetails.querySelector('.modal-specs');
    if (specsSection) {
        specsSection.innerHTML = `
            <h3 class="modal-section-title">
                Specifications
                <a href="specs.html" class="specs-comparison-link" title="Compare specs across models">
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
                        <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
                        <line x1="12" y1="22.08" x2="12" y2="12"></line>
                    </svg>
                    Compare Specs
                </a>
            </h3>
            <div class="modal-specs-grid">
                ${specHtml}
            </div>
        `;
    }
  }

  // Wishlist and Owned replace each other, and combine with the other filters
  document.getElementById('show-wishlist').addEventListener('click', () => {
    showWishlist = !showWishlist;
    showOwned = false;
    filtersChanged();
    trackEvent('Engagement', 'Filter', showWishlist ? 'Show Wishlist' : 'Hide Wishlist');
  });

  document.getElementById('show-owned').addEventListener('click', () => {
    showOwned = !showOwned;
    showWishlist = false;
    filtersChanged();
    trackEvent('Engagement', 'Filter', showOwned ? 'Show Owned' : 'Hide Owned');
  });

// Add helper for smooth scroll-to-top
function scrollToTopSmooth() {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

  function resetFilters() {
    document.getElementById('search').value = '';
    searchTerm = '';
    selectedModel = '';
    selectedFamily = '';
    selectedColorway = '';
    showWishlist = false;
    showOwned = false;
    sizeFilter = window.SizeFilter.empty();
    sortBy = window.SizeFilter.DEFAULT_SORT;
  }

  function clearAllFilters() {
    resetFilters();
    filtersChanged();
  }

  // Add event listener for clear filters button
  document.getElementById('clear-filters').addEventListener('click', () => {
    clearAllFilters();
    trackEvent('Engagement', 'Clear Filters');
  });

  setupModalListeners();

  // Now fetch data (after Choices.js is ready)
  async function initializeApp() {
    loadColors();
    await Promise.all([fetchYoyoData(), fetchSpecsData()]);
  }
  // Call the new initializer
  initializeApp();

  // Scroll to top button functionality
  const scrollBtn = document.getElementById('scroll-to-top');
  if (scrollBtn) {
    // start hidden
    scrollBtn.classList.add('hidden');

    // toggle visibility on real window scroll
    window.addEventListener('scroll', () => {
      const shouldShow = window.scrollY > 300;
      scrollBtn.classList.toggle('hidden', !shouldShow);
    });

    // wire click to your smooth-scroll helper
    scrollBtn.addEventListener('click', () => {
      scrollToTopSmooth();
      trackEvent('Engagement', 'Scroll To Top');
    });
  }

  // Analytics helper function
  function trackEvent(category, action, label = null, value = null, details = {}) {
    if (typeof gtag === 'function') {
      gtag('event', action, {
        'event_category': category,
        'event_label': label,
        'value': value,
        ...details
      });
    }
  }

  document.querySelectorAll('.gradient-button').forEach(btn => {
    btn.addEventListener('click', (e) => {
      trackEvent('Engagement', 'Footer Link Click', btn.textContent.trim());
    });
  });

  // Update scroll event listener for infinite scroll
  let isLoadingMore = false;
  window.addEventListener('scroll', debounce(() => {
    if (isLoadingMore) return;

    const scrollPosition = window.innerHeight + window.scrollY;
    const scrollThreshold = document.documentElement.scrollHeight - 800;
    const footer = document.querySelector('.app-footer');
    const footerRect = footer.getBoundingClientRect();
    const footerVisible = footerRect.top <= window.innerHeight;

    // Load more if we're near the bottom (before footer becomes visible)
    if (scrollPosition >= scrollThreshold) {
      const filtered = filterYoyos(yoyoData);
      const startIndex = (currentPage - 1) * itemsPerPage;
      const endIndex = currentPage * itemsPerPage;
      
      if (endIndex < filtered.length) {
        isLoadingMore = true;
        currentPage++;
        displayYoyoCards(false);
        isLoadingMore = false;
      }
    }
  }, 100));

  // Add resize handler to ensure proper layout on orientation changes
  window.addEventListener('resize', debounce(() => {
    const newItemsPerPage = getItemsPerPage();
    if (newItemsPerPage !== itemsPerPage) {
      itemsPerPage = newItemsPerPage;
      currentPage = 1;
      displayYoyoCards(true);
    }
  }, 250));
});
