// The Help Identify page, for yoyos whose model or colorway is unknown. The list is data/unknown.json.
// Nothing is sent anywhere: the answers stay in the browser until they are copied into a message.
// identify.html?ids=4,11 shows only those yoyos, with a button to show the rest. It is sent to the person
// who posted the photos, so each one gets an X to leave it out.
// Entries with a colorway are ones we think we know. They only show when a link asks for them, to be checked.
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
  const knownList = document.getElementById('identify-known-list');
  const picked = document.getElementById('identify-picked');
  let items = [];
  let shown = [];
  let known = [];
  let chosenIds = new Set();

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
  const nameOf = item => `${item.model || 'Unknown model'}: ${item.colorway || item.looks}`;

  function answerParts(item) {
    const given = answers[item.id] || {};
    if (given.leaveOut) return ['please leave this one out'];
    const parts = Object.keys(FIELDS).filter(key => given[key]).map(key => `${key} = ${given[key]}`);
    if (given.custom) parts.push('probably a custom');
    return parts;
  }
  const isAnswered = item => answerParts(item).length > 0;

  // Includes answers to yoyos the filter hides, so nothing typed earlier is left out
  function answerLines() {
    return [...known, ...items].filter(isAnswered).map(item => `#${item.id} (${nameOf(item)}) ${answerParts(item).join('; ')}`);
  }

  function show(chosen) {
    shown = chosen;
    list.replaceChildren();
    shown.forEach(item => list.appendChild(makeCard(item)));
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

  // With both kinds on the page, the second kind starts below the screen and is easy to miss
  function showJump(unknownCount) {
    const jump = document.getElementById('identify-jump');
    const [text, button] = jump.children;
    text.textContent = `${known.length + unknownCount} yoyos on this page: ${known.length} we think we know, then ${unknownCount} we can't identify.`;
    button.textContent = `Go to the ${unknownCount} below`;
    button.addEventListener('click', () => document.getElementById('identify-unknown-heading').scrollIntoView());
    jump.hidden = false;
  }

  function update() {
    const count = answerLines().length;
    const filled = shown.filter(isAnswered).length;
    const progress = [];
    if (known.length > 0) progress.push(`${known.length} to check`);
    if (shown.length > 0) progress.push(filled === 0 ? `${shown.length} to identify` : `${filled} of ${shown.length} filled in`);
    status.textContent = progress.join(', ');
    // Names that are all right need no typing, so there can be something to send without any answers
    copy.disabled = count === 0 && known.length === 0;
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

  function makeCard(item) {
    const card = make('section', 'card');
    card.style.setProperty('--c1', item.colors[0]);
    card.style.setProperty('--c2', item.colors[1]);

    const photos = make('div', 'card-image-container');
    photos.append(photoLink(item, 0, '', 'card-image'));
    if (item.photos[1]) photos.append(photoLink(item, 1, 'identify-extra', ''));

    const about = make('div', 'card-content');
    about.append(make('p', 'model-name', `#${item.id} ${item.model || 'Unknown model'}`));
    about.append(make(chosenIds.size > 0 ? 'h3' : 'h2', 'colorway-name', item.colorway || item.looks));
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
    const ask = item.ask || ['model', 'colorway'];
    [...ask, 'note'].forEach(key => {
      const title = item.colorway && key === 'note' ? 'Anything else?' : FIELDS[key];
      const original = (item.colorway && item[key]) || '';
      const label = make('label', '', title);
      const input = make('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.maxLength = 200;
      input.value = answers[item.id]?.[key] || original;
      input.setAttribute('aria-label', `#${item.id} ${nameOf(item)}: ${title}`);
      input.addEventListener('input', () => {
        const value = input.value.trim();
        save(key, value === original ? '' : value);
      });
      label.appendChild(input);
      fields.appendChild(label);
    });

    if (!item.colorway && ask.includes('colorway')) {
      const label = make('label', 'identify-custom');
      const box = make('input');
      box.type = 'checkbox';
      box.checked = Boolean(answers[item.id]?.custom);
      box.setAttribute('aria-label', `#${item.id} ${nameOf(item)}: ${CUSTOM}`);
      box.addEventListener('change', () => save('custom', box.checked));
      label.append(box, CUSTOM);
      fields.insertBefore(label, fields.lastChild);
    }

    if (chosenIds.has(item.id)) {
      const button = make('button', 'identify-leave-out');
      button.type = 'button';
      const draw = () => {
        const out = Boolean(answers[item.id]?.leaveOut);
        card.classList.toggle('left-out', out);
        fields.inert = out;
        button.textContent = out ? 'Left out. Undo' : '\u2715';
        button.setAttribute('aria-label', `${out ? 'Put back' : 'Leave out'} #${item.id} ${nameOf(item)}`);
      };
      button.addEventListener('click', () => {
        save('leaveOut', !answers[item.id]?.leaveOut);
        draw();
      });
      draw();
      photos.append(button);
    }

    card.append(photos, about, fields);
    return card;
  }

  copy.addEventListener('click', () => {
    const text = ['Yoyos on g2releases.info', ...answerLines()];
    const unchanged = known.filter(item => !isAnswered(item)).length;
    if (unchanged > 0) text.push(`Names with no changes: ${unchanged} of ${known.length}`);
    copyText(text.join('\n'));
  });

  async function copyText(text) {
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
  }

  try {
    const response = await fetch('data/unknown.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const all = await response.json();
    const ids = (new URLSearchParams(location.search).get('ids') || '').split(',').map(Number);
    // link_only: a second person's photos of a yoyo the page already asks about
    items = all.filter(item => !item.colorway && (!item.link_only || ids.includes(item.id)));
    const chosen = items.filter(item => ids.includes(item.id));
    known = all.filter(item => item.colorway && ids.includes(item.id));
    chosenIds = new Set([...known, ...chosen].map(item => item.id));
    if (known.length > 0) {
      document.getElementById('identify-lead').textContent = "These are the photos of yours we'd like to use.";
      document.getElementById('identify-known').hidden = false;
      document.getElementById('identify-unknown-heading').hidden = chosen.length === 0;
      knownList.append(...known.map(makeCard));
      if (chosen.length > 0) showJump(chosen.length);
    }
    if (chosen.length > 0 && chosen.length < items.length) showPicked(chosen);
    else show(known.length > 0 ? chosen : items);
  } catch (error) {
    console.error('Error loading the unknown yoyos:', error);
    list.appendChild(make('p', '', "The list couldn't load. Please refresh the page."));
  }
})();
