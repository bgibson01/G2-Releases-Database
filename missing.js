// The page for collecting missing sizes. It lists what the data lacks, so it shrinks as specs are added.
// Nothing is sent anywhere: the answers stay in the browser until they are copied into a message.
(async function () {
  const CONFIG = window.APP_CONFIG || self.APP_CONFIG;
  const STORAGE_KEY = 'missing_sizes_answers';
  const SIZES = { dia: 'Diameter (mm)', wid: 'Width (mm)', wt: 'Weight (g)' };
  const LABELS = { dia: 'dia', wid: 'width', wt: 'weight', body: 'body', rims: 'rings', note: 'note' };

  // Listed numbers that look wrong. Remove a line once it is settled.
  const CHECK = {
    'AL7 Arbiter X Brass': 'Listed at 58.9 g, which is lighter than the steel version (60.75 g). Are the two swapped?',
    'AL7 Wolf': 'Listed at 59 mm across, but the regular Wolf is 56 mm. Which is right?',
    'Encore': 'Listed at 43.9 mm wide. Should it be 42.9 mm?'
  };

  const list = document.getElementById('missing-list');
  const status = document.getElementById('missing-status');
  const copy = document.getElementById('missing-copy');
  const box = document.getElementById('missing-text');

  let answers = {};
  try {
    answers = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch { /* Start empty */ }

  const make = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  };

  function answerLines() {
    return Object.entries(answers).map(([model, fields]) => {
      const parts = Object.keys(LABELS).filter(key => fields[key]).map(key => `${LABELS[key]} ${fields[key]}`);
      return parts.length > 0 ? `${model}: ${parts.join(', ')}` : '';
    }).filter(Boolean);
  }

  function update() {
    const count = answerLines().length;
    status.textContent = count === 0 ? 'Nothing filled in yet' : `${count} ${count === 1 ? 'model' : 'models'} filled in`;
    copy.disabled = count === 0;
    copy.textContent = 'Copy';
    box.hidden = true;
  }

  function addField(row, model, key, text, className, placeholder = '') {
    const label = make('label', text, className);
    const input = make('input');
    input.type = 'text';
    if (key in SIZES) input.inputMode = 'decimal';
    input.placeholder = placeholder;
    input.autocomplete = 'off';
    input.value = answers[model]?.[key] || '';
    input.setAttribute('aria-label', `${model}: ${text}`);
    input.addEventListener('input', () => {
      answers[model] = { ...answers[model], [key]: input.value.trim() };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
      } catch { /* Private browsing: still works until the page is closed */ }
      update();
    });
    label.appendChild(input);
    row.appendChild(label);
  }

  function addItem({ model, releases, spec, question }) {
    const item = make('section', '', 'missing-item');
    const newest = releases.filter(y => y.image_url)
      .sort((a, b) => String(b.release_date).localeCompare(String(a.release_date)))[0];
    const photo = make('img');
    photo.alt = '';
    photo.loading = 'lazy';
    photo.onerror = () => {
      photo.onerror = null;
      photo.src = newest ? newest.image_url : CONFIG.ASSETS.PLACEHOLDER_IMAGE;
    };
    photo.src = newest
      ? newest.image_url.replace('assets/', 'thumbs/').replace(/\.\w+$/, '.jpg')
      : CONFIG.ASSETS.PLACEHOLDER_IMAGE;

    const { body, rims } = window.SizeFilter.materialsOf(model, spec);
    const known = [window.SizeFilter.describe(spec), body && `${body} body`, rims && `${rims} rings`].filter(Boolean);
    const about = make('div');
    about.append(make('h3', model));
    about.append(make('p', question || [
      `${releases.length} ${releases.length === 1 ? 'release' : 'releases'}`,
      newest && newest.colorway && `pictured: ${newest.colorway}`,
      known.length > 0 && `listed: ${known.join(', ')}`
    ].filter(Boolean).join(' · ')));

    const row = make('div', '', 'missing-fields');
    if (!question) {
      const missing = Object.keys(SIZES).filter(key => typeof spec[key] !== 'number');
      missing.forEach(key => addField(row, model, key, SIZES[key]));
      if (!body) addField(row, model, 'body', 'Body', 'half', 'AL6, AL7, Ti');
      if (!rims) addField(row, model, 'rims', 'Rings', 'half', 'SS, brass, none');
    }
    addField(row, model, 'note', question ? 'Answer' : 'Anything else', 'wide', question ? '' : 'Same as another model, bearing, pads…');
    item.append(photo, about, row);
    list.appendChild(item);
  }

  copy.addEventListener('click', async () => {
    const text = ['Sizes for g2releases.info', ...answerLines()].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied';
      status.textContent = 'Now paste it to Sploozel on Discord';
    } catch {
      box.value = text;
      box.hidden = false;
      box.focus();
      box.select();
      status.textContent = 'Copy the text in the box, then paste it on Discord';
    }
  });

  try {
    const load = url => fetch(url, { cache: 'no-cache' }).then(response => response.json());
    const [yoyos, specs] = await Promise.all([load(CONFIG.API.YOYOS_URL), load(CONFIG.API.SPECS_URL)]);
    const specOf = new Map(specs.map(spec => [spec.model, spec]));
    const models = new Map();
    yoyos.filter(y => y.model).forEach(y => models.set(y.model, [...(models.get(y.model) || []), y]));

    const items = [...models].map(([model, releases]) => ({ model, releases, spec: specOf.get(model) || {} }));
    const missing = items
      .filter(({ model, spec }) => !(model in CHECK) && Object.keys(SIZES).some(key => typeof spec[key] !== 'number'))
      .sort((a, b) => b.releases.length - a.releases.length);

    list.innerHTML = '';
    list.appendChild(make('h2', `Missing a size (${missing.length})`));
    missing.forEach(addItem);
    const checks = items.filter(({ model }) => model in CHECK);
    if (checks.length > 0) {
      list.appendChild(make('h2', 'Numbers that look off'));
      checks.forEach(item => addItem({ ...item, question: CHECK[item.model] }));
    }
    update();
  } catch (error) {
    console.error('Error loading the missing sizes:', error);
    list.innerHTML = '';
    list.appendChild(make('p', "The list couldn't load. Please refresh the page."));
  }
})();
