// The panel for choosing a model or colorway: photo tiles, with a search box.
// script.js supplies the choices and handles the result.
//
// getChoices(field) returns { title, allLabel, selected, sections: [{ heading, plain, items }], searchable }
// An item is { value, label, count, yoyo, children, note }. A note replaces the number of releases. Items with children open a second set of tiles.
window.createPicker = function ({ getChoices, onPick, setPhoto }) {
  const dialog = document.getElementById('picker');
  const title = document.getElementById('picker-title');
  const back = document.getElementById('picker-back');
  const search = document.getElementById('picker-search');
  const status = document.getElementById('picker-status');
  const body = document.getElementById('picker-body');
  let field = '';
  let choices = null;
  let family = null;

  // Ignore case, accents and apostrophes, so "arbys" finds "Arby’s Sauce"
  const simplify = text => text.normalize('NFD').replace(/[\u0300-\u036f'’‘]/g, '').toLowerCase().trim();

  function matches(query) {
    const terms = query.split(/\s+/);
    const found = choices.searchable.filter(item => {
      const label = simplify(item.label);
      const joined = label.replace(/\s/g, '');
      return terms.every(term => label.includes(term) || joined.includes(term));
    });
    const isExact = item => simplify(item.label) === query;
    return [...found.filter(isExact), ...found.filter(item => !isExact(item))];
  }

  function createItem(item, plain) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = plain ? 'picker-plain' : 'picker-tile';
    button.dataset.value = item.value;
    // A family is marked too when one of its models is selected
    if ([item, ...(item.children || [])].some(({ value }) => value === choices.selected)) {
      button.setAttribute('aria-current', 'true');
    }

    if (!plain) {
      const image = document.createElement('img');
      image.alt = '';
      image.loading = 'lazy';
      setPhoto(image, item.yoyo);
      button.appendChild(image);
    }
    const label = document.createElement('span');
    label.className = 'picker-label';
    label.textContent = item.label;
    button.appendChild(label);
    if (!plain) {
      const count = document.createElement('span');
      count.className = 'picker-count';
      const models = (item.children || []).filter(({ value }) => !value.startsWith('family:')); // Without "All ..."
      count.textContent = item.note || `${item.count} ${item.count === 1 ? 'release' : 'releases'}`
        + (item.children ? ` · ${models.length} models ›` : '');
      button.appendChild(count);
    }

    button.addEventListener('click', () => {
      if (item.children) {
        family = item;
        search.value = '';
        render();
        body.querySelector('button').focus();
      } else {
        pick(item);
      }
    });
    return button;
  }

  function addSection({ heading, plain, items }) {
    if (items.length === 0) return;
    if (heading) {
      const h3 = document.createElement('h3');
      h3.textContent = `${heading} (${items.length})`;
      body.appendChild(h3);
    }
    const group = document.createElement('div');
    group.className = plain ? 'picker-list' : 'picker-tiles';
    items.forEach(item => group.appendChild(createItem(item, plain)));
    body.appendChild(group);
  }

  function render() {
    const query = simplify(search.value);
    body.innerHTML = '';
    body.scrollTop = 0;
    title.textContent = family ? family.label : choices.title;
    back.hidden = !family;
    status.textContent = '';

    if (query) {
      const items = matches(query);
      addSection({ items });
      status.textContent = items.length === 0
        ? `Nothing matches "${search.value.trim()}"`
        : `${items.length} ${items.length === 1 ? 'match' : 'matches'}`;
    } else if (family) {
      addSection({ items: family.children });
    } else {
      if (choices.selected) addSection({ plain: true, items: [{ value: '', label: choices.allLabel }] });
      choices.sections.forEach(addSection);
    }
  }

  function pick(item) {
    dialog.close();
    onPick(field, item.value, item.label);
  }

  search.addEventListener('input', () => {
    family = null; // Searching always covers everything
    render();
  });
  search.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !search.value.trim()) return;
    e.preventDefault();
    const first = matches(simplify(search.value))[0];
    if (first) pick(first);
  });
  back.addEventListener('click', () => {
    const { value } = family;
    family = null;
    render();
    const tile = [...body.querySelectorAll('button')].find(button => button.dataset.value === value);
    if (tile) tile.focus();
  });
  document.getElementById('picker-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close(); // The dimmed area outside the panel
  });

  return function open(newField) {
    field = newField;
    choices = getChoices(field);
    family = null;
    search.value = '';
    search.placeholder = choices.placeholder;
    dialog.showModal();
    render();
    // On a touch screen the keyboard would cover the tiles, so wait for a tap
    if (window.matchMedia('(pointer: coarse)').matches) {
      title.focus();
    } else {
      search.focus();
    }
  };
};
