// ======================
// 1. CONFIGURATION
// ======================
const CONFIG = {
  yoyosDataUrl: 'REMOVED?sheet=yoyos',
  specsDataUrl: 'REMOVED?sheet=specs'
};

// ======================
// 2. DOM ELEMENTS
// ======================
const elements = {
  search: document.getElementById('search'),
  container: document.getElementById('yoyo-container'),
  filterButtons: document.querySelectorAll('.filters button'),
  loadingIndicator: document.createElement('div')
};

// ======================
// 3. HELPER FUNCTIONS
// ======================

// Date formatting
function formatDate(dateString) {
  if (!dateString) return 'Unknown date';
  try {
    const options = { year: 'numeric', month: 'short', day: 'numeric' };
    return new Date(dateString).toLocaleDateString(undefined, options);
  } catch (e) {
    console.warn('Invalid date format:', dateString);
    return dateString;
  }
}

// Data fetching
async function fetchData(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error('Fetch failed:', error);
    throw error;
  }
}

// Data processing
ffunction mergeSpecs(yoyos, specs) {
  // First, validate inputs
  if (!Array.isArray(yoyos) || !Array.isArray(specs)) {
    console.error('Invalid data format - expected arrays');
    return [];
  }

  const specsMap = new Map();
  
  // Process specs with null checks
  specs.forEach(spec => {
    if (!spec || typeof spec !== 'object') return;
    
    const model = spec?.model?.toString().trim().toLowerCase();
    if (!model) return;
    
    specsMap.set(model, {
      diameter: spec.diameter,
      width: spec.width,
      weight: spec.weight,
      composition: spec.composition,
      pads: spec.pads,
      bearing: spec.bearing,
      axle: spec.axle,
      finish: spec.finish
    });
  });

  // Process yoyos with null checks
  return yoyos.map(yoyo => {
    if (!yoyo || typeof yoyo !== 'object') {
      console.warn('Invalid yoyo object:', yoyo);
      return null;
    }

    // Preserve original casing while using lowercase for matching
    const originalModel = yoyo?.model?.toString().trim();
    const normalizedModel = originalModel?.toLowerCase();
    const originalColorway = yoyo?.colorway?.toString().trim();
    const normalizedColorway = originalColorway?.toLowerCase() || 'unknown';
    
    if (!originalModel || !normalizedModel) {
      console.warn('Yoyo missing model:', yoyo);
      return null;
    }

    const specsData = specsMap.get(normalizedModel) || {};
    
    // Process type to handle both strings and arrays
    const processedType = yoyo.type 
      ? Array.isArray(yoyo.type) 
        ? yoyo.type.map(t => t.trim()).filter(t => t)
        : yoyo.type.split(',').map(t => t.trim()).filter(t => t)
      : [];

    return {
      ...yoyo,
      ...specsData,
      model: originalModel, // Preserve original casing
      colorway: originalColorway, // Preserve original casing
      type: processedType, // Standardized array format
      id: `${normalizedModel}-${normalizedColorway}-${Date.now()}`.replace(/\s+/g, '-')
    };
  }).filter(Boolean); // Remove any null entries
}

// ======================
// 4. RENDERING FUNCTIONS
// ======================

// Specs rendering
function renderSpecItem(label, value, unit = '') {
  return value ? `
    <div class="spec-item">
      <span>${label}:</span>
      <span>${value}${unit}</span>
    </div>
  ` : '';
}

function renderSpecsSection(yoyo) {
  const hasSpecs = yoyo.diameter || yoyo.width || yoyo.composition;
  if (!hasSpecs) return '';

  return `
    <button class="specs-toggle" onclick="toggleSpecs(this)">
      ▶ Show Specs
    </button>
    <div class="specs-container">
      <div class="specs-grid">
        ${renderSpecItem('Diameter', yoyo.diameter, 'mm')}
        ${renderSpecItem('Width', yoyo.width, 'mm')}
        ${renderSpecItem('Weight', yoyo.weight, 'g')}
        ${renderSpecItem('Response Pads', yoyo.response)}
        ${renderSpecItem('Material', yoyo.composition)}
        ${renderSpecItem('Bearing', yoyo.bearing)}
        ${renderSpecItem('Axle', yoyo.axle, 'mm')}
        ${renderSpecItem('Finish', yoyo.finish)}
      </div>
    </div>
  `;
}

// Main yoyo rendering
function renderYoyos(yoyos) {
  if (!yoyos || !yoyos.length) {
    elements.container.innerHTML = '<p class="no-results">No yoyos found matching your criteria.</p>';
    return;
  }

  elements.container.innerHTML = yoyos.map(yoyo => `
    <div class="yoyo-card" data-id="${yoyo.id}">
      <img src="${yoyo.image_url}" 
           alt="${yoyo.model} ${yoyo.colorway}" 
           class="yoyo-image"
           loading="lazy"
           onerror="this.src='assets/placeholder.jpg'">
      <div class="yoyo-info">
        <h2 class="yoyo-model">${yoyo.model}</h2> <p class="yoyo-colorway">${yoyo.colorway}</p>
		<p class="yoyo-model">${yoyo.type}</p>
        
        <div class="yoyo-meta">
          ${yoyo.release_date ? `<p><strong>Released:</strong> ${formatDate(yoyo.release_date)}</p>` : ''}
          ${yoyo.quantity ? `<p><strong>Quantity:</strong> ${yoyo.quantity}</p>` : ''}
          ${yoyo.glitch_quantity > 0 ? `<p><strong>Glitch Versions:</strong> ${yoyo.glitch_quantity}</p>` : ''}
          ${yoyo.price ? `<p><strong>Price: $</strong> ${yoyo.price}</p>` : ''}
        </div>
        
        ${yoyo.description ? `<div class="yoyo-description">${yoyo.description}</div>` : ''}
        
        ${renderSpecsSection(yoyo)}
      </div>
    </div>
  `).join('');
}

// ======================
// 5. UI FUNCTIONS
// ======================
function showLoading() {
  elements.loadingIndicator.className = 'loading';
  elements.loadingIndicator.innerHTML = `
    <div class="loading-spinner"></div>
    <p>Loading yoyo database...</p>
  `;
  elements.container.replaceWith(elements.loadingIndicator);
}

function hideLoading() {
  if (elements.loadingIndicator.parentNode) {
    elements.loadingIndicator.replaceWith(elements.container);
  }
}

function showError(error) {
  console.error('Error:', error);
  elements.container.innerHTML = `
    <div class="error">
      <p>Failed to load data. Please try again later.</p>
      <p><small>${error.message}</small></p>
    </div>
  `;
}

function toggleSpecs(element) {
  const container = element.nextElementSibling;
  container.classList.toggle('expanded');
  element.textContent = container.classList.contains('expanded') 
    ? '▼ Hide Specs' 
    : '▶ Show Specs';
}

// ======================
// 6. EVENT HANDLERS
// ======================
function setupEventListeners() {
  elements.search.addEventListener('input', (e) => {
    const term = e.target.value.toLowerCase().trim();
    filteredYoyos = allYoyos.filter(yoyo => 
      yoyo.model.toLowerCase().includes(term) || 
      yoyo.colorway.toLowerCase().includes(term) ||
      (yoyo.description && yoyo.description.toLowerCase().includes(term))
    );
    renderYoyos(filteredYoyos);
  });

  elements.filterButtons.forEach(button => {
    button.addEventListener('click', () => {
      const filter = button.dataset.filter;
      elements.filterButtons.forEach(btn => btn.classList.remove('active'));
      button.classList.add('active');
      
      filteredYoyos = filter === 'all' 
        ? [...allYoyos] 
        : allYoyos.filter(yoyo => yoyo.type === filter);
      
      renderYoyos(filteredYoyos);
    });
  });
}

// ======================
// 7. APPLICATION STATE
// ======================
let allYoyos = [];
let filteredYoyos = [];

// ======================
// 8. INITIALIZATION
// ======================
async function init() {
  showLoading();
  try {
    const [yoyos, specs] = await Promise.all([
      fetchData(CONFIG.yoyosDataUrl),
      fetchData(CONFIG.specsDataUrl)
    ]);
    
    allYoyos = mergeSpecs(yoyos, specs);
    filteredYoyos = [...allYoyos];
    
    renderYoyos(filteredYoyos);
    setupEventListeners();
    
  } catch (error) {
    showError(error);
  } finally {
    hideLoading();
  }
}

// Start the application
document.addEventListener('DOMContentLoaded', init);

// Make toggleSpecs available globally
window.toggleSpecs = toggleSpecs;
