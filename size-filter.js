// Sort, size and material: the panel, the matching, and how it reads in links and tags.
// A filter looks like { dia: [56, null], wid: [null, null], wt: [null, 65], body: ['AL7'], rims: [] }.
window.SizeFilter = (function () {
  const SIZES = [
    { key: 'dia', name: 'Diameter', unit: 'mm' },
    { key: 'wid', name: 'Width', unit: 'mm' },
    { key: 'wt', name: 'Weight', unit: 'g' }
  ];
  const MATERIALS = [
    { key: 'body', name: 'Body', values: { AL6: 'AL6 aluminum', AL7: 'AL7 aluminum', Ti: 'Titanium', SS: 'Steel', Plastic: 'Plastic', PTFE: 'PTFE' } },
    { key: 'rims', name: 'Rings', values: { SS: 'Steel rings', Brass: 'Brass rings', Ti: 'Titanium rings' } }
  ];

  // [value, words] for each direction. The value is what goes in links: ?sort=wid-desc
  const SORTS = [
    { name: 'Date', options: [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['added', 'Recently added']] },
    { name: 'Diameter', options: [['dia-desc', 'Largest first'], ['dia-asc', 'Smallest first']] },
    { name: 'Width', options: [['wid-desc', 'Widest first'], ['wid-asc', 'Narrowest first']] },
    { name: 'Weight', options: [['wt-desc', 'Heaviest first'], ['wt-asc', 'Lightest first']] }
  ];
  const DEFAULT_SORT = 'newest';
  const sortGroup = value => SORTS.find(({ options }) => options.some(([option]) => option === value));

  // On its own, "Largest first" doesn't say largest what
  function sortLabel(value) {
    const { name, options } = sortGroup(value);
    const words = options.find(([option]) => option === value)[1];
    return name === 'Diameter' ? words.replace(' ', ' diameter ') : words;
  }

  const empty = () => ({ dia: [null, null], wid: [null, null], wt: [null, null], body: [], rims: [] });
  const isRange = range => range.some(limit => limit !== null);
  const isActive = filter => SIZES.some(({ key }) => isRange(filter[key])) || MATERIALS.some(({ key }) => filter[key].length > 0);

  // The model name states the material when the specs don't: "AL7 Brass Wraith" is AL7 with brass rings.
  // Brass wins over SS: the Brass Banshee SS is a Banshee SS with brass rings.
  // Sizes are never worked out this way, because each version of a model differs.
  function materialsOf(model, spec = {}) {
    const words = model.split(' ');
    const named = (options) => options.find(word => words.includes(word)) || null;
    const body = spec.body || (words.includes('AL7075') ? 'AL7' : named(['AL7', 'AL6', 'Ti']));
    return { body: body === 'AL7075' ? 'AL7' : body, rims: spec.rims || named(['Brass', 'SS']) };
  }

  // true, false, or null when the details needed to decide are not known
  function matches(filter, model, spec = {}) {
    const materials = materialsOf(model, spec);
    let unknown = false;
    for (const { key } of SIZES) {
      const [min, max] = filter[key];
      if (min === null && max === null) continue;
      const size = spec[key];
      if (typeof size !== 'number') unknown = true;
      else if ((min !== null && size < min) || (max !== null && size > max)) return false;
    }
    for (const { key } of MATERIALS) {
      if (filter[key].length === 0 || filter[key].includes(materials[key])) continue;
      // A model with full specs and blank rims has no rings. Without them, it may just not be recorded.
      const hasNoRings = key === 'rims' && spec.body && typeof spec.dia === 'number';
      if (materials[key] || hasNoRings) return false;
      unknown = true;
    }
    return unknown ? null : true;
  }

  // In links: ?dia=56- (56 and up), ?wt=-65 (up to 65), ?wid=43-45, ?body=AL7,Ti
  function toParams(filter, params) {
    SIZES.forEach(({ key }) => {
      if (isRange(filter[key])) params.set(key, filter[key].map(limit => limit ?? '').join('-'));
    });
    MATERIALS.forEach(({ key }) => {
      if (filter[key].length > 0) params.set(key, filter[key].join(','));
    });
  }

  function fromParams(params) {
    const filter = empty();
    SIZES.forEach(({ key }) => {
      const found = /^(\d+(?:\.\d+)?)?-(\d+(?:\.\d+)?)?$/.exec(params.get(key) || '');
      if (found) filter[key] = [found[1], found[2]].map(limit => (limit === undefined ? null : Number(limit)));
    });
    MATERIALS.forEach(({ key, values }) => {
      filter[key] = (params.get(key) || '').split(',').filter(value => Object.hasOwn(values, value));
    });
    return filter;
  }

  // [{ label, key }], one for each part in use
  function tags(filter) {
    const sizes = SIZES.filter(({ key }) => isRange(filter[key])).map(({ key, name, unit }) => {
      const [min, max] = filter[key];
      const range = max === null ? `${min} ${unit} and up` : min === null ? `up to ${max} ${unit}` : `${min}–${max} ${unit}`;
      return { key, label: `${name} ${range}` };
    });
    const materials = MATERIALS.filter(({ key }) => filter[key].length > 0)
      .map(({ key, values }) => ({ key, label: filter[key].map(value => values[value]).join(' or ') }));
    return [...sizes, ...materials];
  }

  function describe(spec = {}) {
    return SIZES.filter(({ key }) => typeof spec[key] === 'number').map(({ key, unit }) => `${spec[key]} ${unit}`).join(' · ');
  }

  // getInfo(filter) returns { count, unknown }; getRange(key) returns the smallest and largest known size
  function createPanel({ getInfo, getRange, onApply }) {
    const dialog = document.getElementById('size-panel');
    const form = document.getElementById('size-form');
    const fields = document.getElementById('size-fields');
    const submit = document.getElementById('size-submit');
    const note = document.getElementById('size-note');
    let draft = empty();
    let draftSort = DEFAULT_SORT;

    function update() {
      const { count, unknown } = getInfo(draft);
      submit.textContent = `Show ${count} ${count === 1 ? 'yoyo' : 'yoyos'}`;
      note.textContent = unknown > 0 ? `${unknown} more can't be checked, because their details aren't listed yet.` : '';
    }

    // Two rows of choices: what to sort by, then which way. The second row's words follow the first.
    function addSort() {
      const group = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = 'Sort by';
      const fieldRow = document.createElement('div');
      fieldRow.className = 'sort-row';
      const directionRow = document.createElement('div');
      directionRow.className = 'sort-row';

      const addChoice = (row, name, text, checked, onPick) => {
        const label = document.createElement('label');
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = name;
        radio.checked = checked;
        radio.addEventListener('change', onPick);
        label.append(radio, text);
        row.appendChild(label);
      };
      const showDirections = () => {
        directionRow.innerHTML = '';
        sortGroup(draftSort).options.forEach(([value, text]) =>
          addChoice(directionRow, 'sort-direction', text, value === draftSort, () => { draftSort = value; }));
      };

      SORTS.forEach(sort => addChoice(fieldRow, 'sort-field', sort.name, sort === sortGroup(draftSort), () => {
        draftSort = sort.options[0][0];
        showDirections();
      }));
      showDirections();
      group.append(legend, fieldRow, directionRow);
      fields.appendChild(group);
    }

    function addSize({ key, name, unit }) {
      const group = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = `${name} (${unit})`;
      const row = document.createElement('div');
      row.className = 'size-row';
      const limits = getRange(key);
      ['From', 'To'].forEach((word, i) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'number';
        input.inputMode = 'decimal';
        input.min = '0';
        input.step = 'any';
        input.placeholder = limits[i] ?? '';
        input.value = draft[key][i] ?? '';
        input.setAttribute('aria-label', `${name} ${word.toLowerCase()}, ${unit}`);
        input.addEventListener('input', () => {
          draft[key][i] = input.value === '' ? null : Number(input.value);
          update();
        });
        label.append(word, input);
        row.appendChild(label);
      });
      group.append(legend, row);
      fields.appendChild(group);
    }

    function addMaterial({ key, name, values }) {
      const group = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = name;
      const row = document.createElement('div');
      row.className = 'material-row';
      Object.entries(values).forEach(([value, text]) => {
        const label = document.createElement('label');
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.value = value;
        box.checked = draft[key].includes(value);
        box.addEventListener('change', () => {
          draft[key] = Object.keys(values).filter(v => (v === value ? box.checked : draft[key].includes(v)));
          update();
        });
        label.append(box, text);
        row.appendChild(label);
      });
      group.append(legend, row);
      fields.appendChild(group);
    }

    function render() {
      fields.innerHTML = '';
      addSort();
      SIZES.forEach(addSize);
      MATERIALS.forEach(addMaterial);
      update();
    }

    form.addEventListener('submit', e => {
      e.preventDefault();
      dialog.close();
      onApply(draft, draftSort);
    });
    document.getElementById('size-reset').addEventListener('click', () => {
      draft = empty();
      draftSort = DEFAULT_SORT;
      render();
    });
    document.getElementById('size-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => {
      if (e.target === dialog) dialog.close(); // The dimmed area outside the panel
    });

    return function open(current, currentSort) {
      draft = structuredClone(current);
      draftSort = currentSort;
      render();
      dialog.showModal();
      document.getElementById('size-title').focus();
    };
  }

  return { DEFAULT_SORT, isSort: value => Boolean(sortGroup(value)), sortLabel, empty, isActive, matches, materialsOf, toParams, fromParams, tags, describe, createPanel };
})();
