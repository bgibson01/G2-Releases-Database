// The Help Identify page, for yoyos whose model or colorway is unknown. The list is data/unknown.json.
// Nothing is sent anywhere: the answers stay in the browser until they are copied into a message.
// identify.html?ids=4,11 shows only those yoyos, with a button to show the rest.
// Never reuse an id, because saved answers and copied messages refer to it.
(async function () {
  const STORAGE_KEY = 'unknown_answers';
  const FIELDS = { model: 'Model', colorway: 'Colorway', note: 'How do you know? Anything else?' };
  const CUSTOM = 'I think this is a custom';

  const list = document.getElementById('identify-list');
  const status = document.getElementById('identify-status');
  const copy = document.getElementById('identify-copy');
  const message = document.getElementById('identify-message');
  const box = document.getElementById('identify-answers');
  const COPY_TEXT = copy.textContent;
  const picked = document.getElementById('identify-picked');
  let items = [];
  let shown = [];

  let answers = {};
  try {
    answers = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
  } catch { /* Start empty */ }

  const make = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  const nameOf = item => `${item.model || 'Unknown model'}: ${item.looks}`;

  function answerParts(item) {
    const given = answers[item.id] || {};
    const parts = Object.keys(FIELDS).filter(key => given[key]).map(key => `${key} = ${given[key]}`);
    if (given.custom) parts.push('probably a custom');
    return parts;
  }
  const isAnswered = item => answerParts(item).length > 0;

  // Includes answers to yoyos the filter hides, so nothing typed earlier is left out
  function answerLines() {
    return items.filter(isAnswered).map(item => `#${item.id} (${nameOf(item)}) ${answerParts(item).join('; ')}`);
  }

  function show(chosen) {
    shown = chosen;
    list.replaceChildren();
    shown.forEach(addItem);
    update();
  }

  // Someone sent a link to certain yoyos: start with those, and let them switch to all and back
  function showPicked(chosen) {
    const [text, button] = picked.children;
    const describe = all => {
      text.textContent = all ? `Showing all ${items.length} yoyos.` : `Showing ${chosen.length} of ${items.length} yoyos, picked for you.`;
      button.textContent = all ? `Show only my ${chosen.length}` : `Show all ${items.length}`;
      show(all ? items : chosen);
    };
    button.addEventListener('click', () => describe(shown === chosen));
    picked.hidden = false;
    describe(false);
  }

  function update() {
    const count = answerLines().length;
    const filled = shown.filter(isAnswered).length;
    status.textContent = filled === 0 ? `${shown.length} to identify` : `${filled} of ${shown.length} filled in`;
    copy.disabled = count === 0;
    copy.textContent = COPY_TEXT;
    box.hidden = true;
    message.hidden = true;
  }

  function photoLink(item, index, linkClass, imageClass) {
    const link = make('a', linkClass);
    link.href = item.photos[index];
    link.target = '_blank';
    link.rel = 'noopener';
    const image = make('img', imageClass);
    image.src = item.photos[index];
    image.loading = 'lazy';
    image.alt = `${nameOf(item)}, photo ${index + 1}. Opens full size.`;
    link.appendChild(image);
    return link;
  }

  function addItem(item) {
    const card = make('section', 'card');
    card.style.setProperty('--c1', item.colors[0]);
    card.style.setProperty('--c2', item.colors[1]);

    const photos = make('div', 'card-image-container');
    photos.append(photoLink(item, 0, '', 'card-image'));
    if (item.photos[1]) photos.append(photoLink(item, 1, 'identify-extra', ''));

    const about = make('div', 'card-content');
    about.append(make('p', 'model-name', `#${item.id} ${item.model || 'Unknown model'}`));
    about.append(make('h2', 'colorway-name', item.looks));
    const details = make('div', 'card-details');
    details.append(make('p', '', `Photo from ${item.photo_date}`));
    if (item.hint) details.append(make('p', '', item.hint));
    about.append(details);

    const save = (key, value) => {
      answers[item.id] = { ...answers[item.id], [key]: value };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
      } catch { /* Private browsing: still works until the page is closed */ }
      update();
    };

    const fields = make('div', 'identify-fields');
    [...item.ask, 'note'].forEach(key => {
      const label = make('label', '', FIELDS[key]);
      const input = make('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.maxLength = 200;
      input.value = answers[item.id]?.[key] || '';
      input.setAttribute('aria-label', `#${item.id} ${nameOf(item)}: ${FIELDS[key]}`);
      input.addEventListener('input', () => save(key, input.value.trim()));
      label.appendChild(input);
      fields.appendChild(label);
    });

    if (item.ask.includes('colorway')) {
      const label = make('label', 'identify-custom');
      const box = make('input');
      box.type = 'checkbox';
      box.checked = Boolean(answers[item.id]?.custom);
      box.setAttribute('aria-label', `#${item.id} ${nameOf(item)}: ${CUSTOM}`);
      box.addEventListener('change', () => save('custom', box.checked));
      label.append(box, CUSTOM);
      fields.insertBefore(label, fields.lastChild);
    }

    card.append(photos, about, fields);
    list.appendChild(card);
  }

  copy.addEventListener('click', async () => {
    const text = ['Unknown yoyos on g2releases.info', ...answerLines()].join('\n');
    message.hidden = false;
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Copied';
      status.textContent = 'Now paste it in a message';
    } catch {
      box.value = text;
      box.hidden = false;
      box.focus();
      box.select();
      status.textContent = 'Copy the text in the box';
    }
  });

  try {
    const response = await fetch('data/unknown.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    items = await response.json();
    const ids = (new URLSearchParams(location.search).get('ids') || '').split(',').map(Number);
    const chosen = items.filter(item => ids.includes(item.id));
    if (chosen.length > 0 && chosen.length < items.length) showPicked(chosen);
    else show(items);
  } catch (error) {
    console.error('Error loading the unknown yoyos:', error);
    list.appendChild(make('p', '', "The list couldn't load. Please refresh the page."));
  }
})();
