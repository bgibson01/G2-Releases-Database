// The Help Identify page, for yoyos whose model or colorway is unknown. The list is data/unknown.json.
// Nothing is sent anywhere: the answers stay in the browser until they are copied into a message.
// Never reuse an id, because saved answers and copied messages refer to it.
(async function () {
  const STORAGE_KEY = 'unknown_answers';
  const FIELDS = { model: 'Model', colorway: 'Colorway', note: 'How do you know? Anything else?' };

  const list = document.getElementById('identify-list');
  const status = document.getElementById('identify-status');
  const copy = document.getElementById('identify-copy');
  const message = document.getElementById('identify-message');
  const box = document.getElementById('identify-answers');
  const COPY_TEXT = copy.textContent;
  let items = [];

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

  function answerLines() {
    return items.map(item => {
      const given = answers[item.id] || {};
      const parts = Object.keys(FIELDS).filter(key => given[key]).map(key => `${key} = ${given[key]}`);
      return parts.length > 0 ? `#${item.id} (${nameOf(item)}) ${parts.join('; ')}` : '';
    }).filter(Boolean);
  }

  function update() {
    const count = answerLines().length;
    status.textContent = count === 0 ? `${items.length} to identify` : `${count} of ${items.length} filled in`;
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

    const fields = make('div', 'identify-fields');
    [...item.ask, 'note'].forEach(key => {
      const label = make('label', '', FIELDS[key]);
      const input = make('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.maxLength = 200;
      input.value = answers[item.id]?.[key] || '';
      input.setAttribute('aria-label', `#${item.id} ${nameOf(item)}: ${FIELDS[key]}`);
      input.addEventListener('input', () => {
        answers[item.id] = { ...answers[item.id], [key]: input.value.trim() };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(answers));
        } catch { /* Private browsing: still works until the page is closed */ }
        update();
      });
      label.appendChild(input);
      fields.appendChild(label);
    });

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
    items.forEach(addItem);
    update();
  } catch (error) {
    console.error('Error loading the unknown yoyos:', error);
    list.appendChild(make('p', '', "The list couldn't load. Please refresh the page."));
  }
})();
