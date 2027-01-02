// Positive list of tradable market items. A sticker set or an operation
// collection does not become a capsule just because its URL says "capsule".
export function capsuleCatalog(catalog, directories, events, existing) {
  const sources = new Map(directories.flatMap(group => group.items.map(x => [x.id, x])));
  const tournaments = new Set(events.items.map(x => x.id));
  const names = new Set(existing.map(p => p.en.name.toLowerCase()));
  const slugs = new Set(existing.map(p => p.slug));
  const pages = [];
  for (const [name, row] of Object.entries(catalog)) {
    const {slug, image, kind, event, date, archive} = row;
    const source = sources.get(slug);
    if (!name || row.name !== name || !slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
        !/^\/img\/skins\/sticker-capsules\/[a-z0-9-]+\.webp$/.test(image) ||
        !['autograph', 'sticker'].includes(kind) || !/^\d\d\.\d\d\.\d\d$/.test(date) ||
        (event && !tournaments.has(event)) || (archive ? !event || source : source?.img !== image))
      throw Error('Invalid capsule entry: ' + name);
    if (names.has(name.toLowerCase()) || slugs.has(slug)) throw Error('Duplicate capsule: ' + name);
    names.add(name.toLowerCase());
    slugs.add(slug);
    const [day, month, year] = date.split('.');
    pages.push({
      weapon: 'capsules', kind: 'capsule', id: name, slug, float: null, catalog: true,
      released: '20' + year + '-' + month + '-' + day, en: {name}, ru: {name},
      section: archive ? 'tournament-stickers/' + event : 'stickers/' + slug,
      directory: archive ? 'tournament-stickers' : kind + '-capsules',
    });
  }
  return pages;
}

export function capsuleDescription(page, ru, esc) {
  const prefix = ru ? '/ru' : '';
  const list = page.examples.map(s => '<a href="' + prefix + '/topic/skin/' + s.slug + '">' +
    esc(s[ru ? 'ru' : 'en'].name) + '</a>').join(ru ? ' и ' : ' and ');
  const name = esc(page.en.name);
  if (ru) return 'Здесь можно сравнить цены на запечатанную капсулу ' + name +
    '. При открытии выпадает одна случайная наклейка.' + (list ? ' Среди возможных вариантов — ' + list + '.' : '');
  return 'Compare offers for the unopened ' + name +
    '. Opening the capsule gives you one random sticker.' + (list ? ' Possible drops include ' + list + '.' : '');
}
