// Comparing models: the bar that collects them, and the pop-up that shows them side by side.
// script.js supplies the data and looks after the address and the Back button.
//
// A pick is { model, slug, yoyo }. Sizes belong to the model, so each model is picked once;
// slug is only there when a particular release was chosen, and yoyo supplies the photo.
// In links a pick is its slug, or the model's name in lowercase with hyphens.
window.createCompare = function ({ getYoyos, getModels, getSpecs, getPhotoOf, setPhoto, addModel, onOpen, onChange, onClose, notify, track }) {
  const MAX = 4;
  const MAX_ON_PHONE = 3;
  const SAVED_KEY = 'compare_models';
  const ROWS = [
    { label: 'Diameter', key: 'dia', unit: 'mm', always: true },
    { label: 'Width', key: 'wid', unit: 'mm', always: true },
    { label: 'Weight', key: 'wt', unit: 'g', always: true },
    { label: 'Material', value: spec => materialOf(spec) },
    { label: 'Response', key: 'pads' },
    { label: 'Bearing', key: 'bearing' },
    { label: 'Axle', key: 'axle', unit: 'mm' },
    { label: 'Model released', value: spec => monthOf(spec.released) },
    { label: 'Status', key: 'status' },
    { label: 'Also', key: 'info' },
    { label: 'Source', key: 'source', quiet: true }
  ];

  const bar = document.getElementById('compare-bar');
  const chips = document.getElementById('compare-chips');
  const barOpen = document.getElementById('compare-open');
  const dialog = document.getElementById('compare-panel');
  const title = document.getElementById('compare-title');
  const note = document.getElementById('compare-note');
  const table = document.getElementById('compare-table');
  const copy = document.getElementById('compare-copy');
  let picks = [];
  let detail = null; // The buttons in the detail view: { element, yoyo }

  const idOf = model => model.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const phone = window.matchMedia('(max-width: 640px)');
  const limit = () => (phone.matches ? MAX_ON_PHONE : MAX);
  const isFull = () => picks.length >= limit();
  const known = value => value !== null && value !== undefined && value !== '' && value !== 'N/A' && value !== '-';

  function materialOf(spec) {
    if (!known(spec.body)) return null;
    return known(spec.rims) ? `${spec.body} with ${spec.rims} rings` : spec.body;
  }

  // Dates are plain days, which JavaScript reads as UTC
  function monthOf(day) {
    const date = new Date(day || '');
    return isNaN(date) ? day : date.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function createButton(className, text, onClick) {
    const button = element('button', className, text);
    button.type = 'button';
    button.addEventListener('click', onClick);
    return button;
  }

  // ---- Choosing ----

  const tokens = () => picks.map(pick => pick.slug || idOf(pick.model));

  function resolve(token) {
    const yoyo = getYoyos().find(y => y.slug === token);
    if (yoyo) return { model: yoyo.model, slug: yoyo.slug, yoyo };
    const model = getModels().find(name => idOf(name) === token);
    return model ? { model, slug: null, yoyo: getPhotoOf(model) } : null;
  }

  // Replace the picks with the ones in a link. Returns how many were found.
  function load(list) {
    const found = [];
    list.forEach(token => {
      const pick = resolve(token);
      if (pick && found.length < MAX && !found.some(({ model }) => model === pick.model)) found.push(pick);
    });
    picks = found;
    changed();
    return picks.length;
  }

  function add(model, yoyo = null) {
    if (picks.some(pick => pick.model === model)) {
      notify(`${model} is already added. Sizes are the same for every colorway.`);
      return;
    }
    if (isFull()) {
      notify(`You can compare ${limit()} at a time. Remove one first.`);
      return;
    }
    picks.push({ model, slug: yoyo && yoyo.slug, yoyo: yoyo || getPhotoOf(model) });
    changed();
    track('Select Model', `${picks.length}: ${model}`, { model });
  }

  function remove(model) {
    picks = picks.filter(pick => pick.model !== model);
    changed();
  }

  function changed() {
    try {
      sessionStorage.setItem(SAVED_KEY, JSON.stringify(tokens()));
    } catch { /* Storage is blocked: the picks last until the page is left */ }
    renderBar();
    renderDetail();
    if (dialog.open) {
      if (picks.length === 0) {
        dialog.close();
        return;
      }
      renderTable();
      onChange();
    }
  }

  // ---- The bar ----

  function renderBar() {
    bar.hidden = picks.length === 0;
    chips.replaceChildren(...picks.map(({ model }, i) => {
      const chip = createButton('filter-tag', undefined, () => {
        remove(model);
        const left = chips.querySelectorAll('button');
        if (left.length > 0) left[Math.min(i, left.length - 1)].focus();
      });
      chip.setAttribute('aria-label', `Remove ${model} from the comparison`);
      chip.append(element('span', '', model), '×');
      return chip;
    }));
    chips.scrollLeft = chips.scrollWidth; // Show the newest when they don't all fit
    document.getElementById('compare-add').hidden = isFull();
    barOpen.textContent = `Compare (${picks.length})`;
    barOpen.disabled = picks.length < 2;
    barOpen.title = picks.length < 2 ? 'Add another model first' : '';
  }

  // ---- The detail view ----

  function createDetailButtons(yoyo) {
    detail = { element: element('span', 'compare-buttons'), yoyo };
    renderDetail();
    return detail.element;
  }

  function renderDetail() {
    if (!detail) return;
    const { element: group, yoyo } = detail;
    const hadFocus = group.contains(document.activeElement);
    const pick = picks.find(({ model }) => model === yoyo.model);
    const isThisOne = Boolean(pick) && (!pick.slug || pick.slug === yoyo.slug);
    const toggle = createButton('compare-toggle', pick ? '✓ Comparing' : '+ Compare', () => {
      if (isThisOne) remove(yoyo.model);
      else add(yoyo.model, yoyo);
    });
    toggle.setAttribute('aria-pressed', String(Boolean(pick)));
    toggle.title = isThisOne ? `Remove ${yoyo.model} from the comparison` : `Compare ${yoyo.model} with other models`;
    group.replaceChildren(toggle);
    if (pick && picks.length > 1) group.append(createButton('compare-toggle compare-view', `View (${picks.length})`, onOpen));
    if (hadFocus) toggle.focus();
  }

  // ---- The pop-up ----

  function createHead({ model, yoyo }) {
    const head = element('div', 'compare-cell compare-head');
    head.setAttribute('role', 'columnheader');
    if (!phone.matches) { // Phones only have room for the names
      const image = element('img');
      image.alt = '';
      setPhoto(image, yoyo);
      head.append(image);
    }
    const close = createButton('picker-icon compare-remove', '×', () => {
      remove(model);
      if (dialog.open) title.focus();
    });
    close.setAttribute('aria-label', `Remove ${model}`);
    head.append(element('span', 'compare-name', model), close);
    return head;
  }

  function createRow(row, specs) {
    const values = specs.map(spec => {
      const value = row.value ? row.value(spec) : spec[row.key];
      return known(value) ? value : null;
    });
    if (!row.always && values.every(value => value === null)) return null;

    const line = element('div', 'compare-row');
    line.setAttribute('role', 'row');
    if (row.quiet) line.classList.add('compare-quiet');
    else if (values.length > 1 && values[0] !== null && values.every(value => value === values[0])) {
      line.classList.add('compare-same');
    }
    const label = element('div', 'compare-label', row.label);
    label.setAttribute('role', 'rowheader');
    line.append(label);

    values.forEach((value, i) => {
      const cell = element('div', 'compare-cell');
      cell.setAttribute('role', 'cell');
      if (value === null) {
        cell.append(element('span', 'compare-missing', 'Not listed'));
      } else {
        cell.append(element('span', '', row.unit ? `${value} ${row.unit}` : String(value)));
        if (i > 0 && typeof value === 'number' && typeof values[0] === 'number' && value !== values[0]) {
          const gap = Number((value - values[0]).toFixed(2));
          cell.append(element('span', `compare-gap ${gap > 0 ? 'compare-more' : 'compare-less'}`, `${gap > 0 ? '+' : '−'}${Math.abs(gap)}`));
        }
      }
      line.append(cell);
    });
    return line;
  }

  function renderTable() {
    const specs = picks.map(({ model }) => getSpecs(model) || {});
    const head = element('div', 'compare-row compare-heads');
    head.setAttribute('role', 'row');
    const corner = element('div', 'compare-label');
    corner.setAttribute('role', 'columnheader');
    head.append(corner, ...picks.map(createHead));
    table.style.setProperty('--models', picks.length);
    table.replaceChildren(head, ...ROWS.map(row => createRow(row, specs)).filter(Boolean));
    note.textContent = picks.length < 2
      ? 'Add another model to compare it with.'
      : `+ and − are compared with ${picks[0].model}. Faded rows are the same.`;
    document.getElementById('compare-add-more').hidden = isFull();
  }

  function show() {
    renderTable();
    if (!dialog.open) {
      dialog.showModal();
      document.getElementById('compare-body').scrollTop = 0;
      title.focus();
    }
    track('Open Comparison', picks.map(({ model }) => model).join(', '));
  }

  async function copyLink() {
    const url = `${window.location.origin}/?compare=${tokens().join(',')}`;
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: picks.map(({ model }) => model).join(' vs '), url });
        track('Share Comparison', 'share menu');
        return;
      } catch (err) {
        if (err.name === 'AbortError') return; // They closed the share menu
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      // The usual message would be hidden behind the pop-up
      copy.textContent = 'Link copied';
      setTimeout(() => { copy.textContent = 'Copy link'; }, 2000);
    } catch {
      window.prompt('Copy this link:', url);
    }
    track('Share Comparison', 'copy');
  }

  document.getElementById('compare-add').addEventListener('click', addModel);
  document.getElementById('compare-add-more').addEventListener('click', addModel);
  barOpen.addEventListener('click', onOpen);
  copy.addEventListener('click', copyLink);
  document.getElementById('compare-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close(); // The dimmed area outside the panel
  });
  dialog.addEventListener('close', onClose);
  phone.addEventListener('change', () => {
    renderBar();
    if (dialog.open) renderTable();
  });

  // The page's own content moves up by the height of the bar
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--compare-height', `${bar.offsetHeight}px`);
  }).observe(bar);

  return {
    add,
    load,
    tokens,
    show,
    createDetailButtons,
    has: model => picks.some(pick => pick.model === model),
    hide: () => dialog.close(),
    // Bring back the picks from earlier in this visit
    restore() {
      if (picks.length > 0) return;
      try {
        const saved = JSON.parse(sessionStorage.getItem(SAVED_KEY));
        if (Array.isArray(saved) && saved.length > 0) load(saved);
      } catch { /* Nothing usable was saved */ }
    },
    // New specs arrived
    refresh() {
      if (dialog.open) renderTable();
    }
  };
};
