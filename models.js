// Puts models into families for the dropdowns on both pages.
// sort_key is "<name>_<variants>", such as "banshee 18_al7/ss". The first word is the family.
window.groupModels = function (rows) {
  const keys = new Map();
  rows.forEach(row => {
    if (!keys.has(row.model)) keys.set(row.model, String(row.sort_key || row.model).toLowerCase());
  });

  const families = new Map();
  keys.forEach((key, model) => {
    const [base, variants = '0'] = key.split('_');
    const family = base.split(' ')[0];
    if (!families.has(family)) families.set(family, []);
    // "al7/ss" sorts as "ss/al7", next to the plain "ss" model. "0" (no variant) comes first.
    families.get(family).push({ model, base, variants: variants.split('/').reverse().join('/') });
  });

  const compare = (a, b) => a.localeCompare(b, undefined, { numeric: true });
  return [...families.keys()].sort(compare).map(id => {
    const members = families.get(id)
      .sort((a, b) => compare(a.base, b.base) || compare(a.variants, b.variants) || compare(a.model, b.model));
    const models = members.map(m => m.model);
    // The family's name as written in its models, so "llt" shows as "LLT"
    const name = models.join(' ').split(' ').find(word => word.toLowerCase() === id) || id;
    return { id, name, models };
  });
};
