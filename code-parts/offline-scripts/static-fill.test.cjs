const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { execFileSync, spawnSync } = require('node:child_process');
const { lazyMenu } = require('./seo-snapshot');

function temp(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'static-fill-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('one responsive topic menu, shared by language, leaves item details intact', t => {
  const root = temp(t);
  const write = (name, value) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  const page = [
    '<div class="category-selector"><div class="category">CS2</div></div><div class="siteleftpannel"></div>',
    '<div class="topicpage">    <!-- AUTO:topic-nav-mobile:start -->',
    '<div class="topic-nav-selector">Legacy mobile</div><!-- AUTO:topic-nav-mobile:end -->',
    '<div class="topic-centralizer">', '  <div class="sitetoppannel">',
    '    <!-- AUTO:topic-nav-desktop:start -->', '    <!-- AUTO:topic-nav-desktop:end -->',
    '  </div>', '</div>', '</div>'
  ].join('\n');
  for (const prefix of ['', 'ru/']) {
    write(prefix + 'topic/items/ak-47.html', page);
    write(prefix + 'topic/items/knife.html', page);
    write(prefix + 'topic/skin/test.html', 'untouched');
  }
  const run = name => {
    write('code-parts/topics/topics-nav-items.json', JSON.stringify([{
      name: 'Knives', 'name-ru': 'Ножи', image:'/knives.svg',
      items: [{name, link:'/topic/items/knife', image:'/knife.webp'}]
    }]));
    return execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'), '--root', root], {encoding:'utf8'});
  };
  assert.match(run('First'), /Updated: 4, skipped: 0, total: 4/);
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const first = read('topic/items/knife.html');
  assert.match(run('Classic Knife'), /Updated: 2, skipped: 2, total: 4/);
  assert.match(run('Classic Knife'), /Updated: 0, skipped: 4, total: 4/);
  assert.equal(first, read('topic/items/knife.html'));
  for (const [prefix, lang] of [['', 'en'], ['ru/', 'ru']]) {
    const source = read(prefix + 'topic/items/ak-47.html');
    const page = read(prefix + 'topic/items/knife.html');
    assert.equal(source, lazyMenu(source));
    assert.equal(source.match(/<img loading="lazy" decoding="async" src="\/knife.webp"/g)?.length, 1);
    assert.match(source, /\n  <div class="sitetoppannel">/);
    assert.ok(source.includes('href="/' + prefix + 'topic/items/knife"'));
    assert.ok(source.includes(lang === 'ru' ? '>Ножи<' : '>Knives<'));
    assert.doesNotMatch(source + page, /topic-nav-selector|topic-nav-mobile/);
    assert.ok(page.includes('href="/' + prefix + 'topic/items"'));
    assert.ok(page.includes('skin-nav-' + lang + '.js'));
    assert.match(read('code-parts/topics/skin-nav-' + lang + '.js'), /Classic Knife/);
    assert.equal(read(prefix + 'topic/skin/test.html'), 'untouched');
  }
});

test('fullfill runs producers before their consumers and propagates errors', t => {
  const root = temp(t);
  const dir = path.join(root, 'code-parts/offline-scripts');
  const scripts = ['static-players-fill.js', 'build-craft-totals.mjs', 'static-topics-fill.js', 'freebies-fill.js',
    'generate-go-redirects.js', 'static-pages-fill.js', 'alt-langs.js', 'build-search-config.js', 'meta-and-sitemap.js', 'schema-inject.js'];
  const runner = path.resolve(__dirname, '../../fullfill.js');
  const run = (...args) => spawnSync(process.execPath, [runner, '--dir', dir, ...args], {cwd:root, encoding:'utf8'});
  const craft = path.join(root, 'code-parts/topics/skins-data/pages/build-craft-totals.mjs');
  fs.mkdirSync(dir, {recursive:true});
  fs.mkdirSync(path.dirname(craft), {recursive:true});
  for (const name of scripts) {
    const file = name === 'build-craft-totals.mjs' ? craft : path.join(dir, name);
    fs.writeFileSync(file, 'console.log("ran ' + name + '");');
  }
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.split(/\r?\n/).filter(s => s.startsWith('ran ')), scripts.map(s => 'ran ' + s));
  fs.writeFileSync(craft, 'process.exitCode = 7;');
  const failed = run();
  assert.equal(failed.status, 7);
  assert.doesNotMatch(failed.stdout, /ran static-topics-fill/);
  assert.notEqual(run('--only').status, 0);
});

test('wiki homepages refresh top 14 from localized inventories, including souvenirs', t => {
  const root = temp(t);
  const write = (name, value) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  const page = '<div class="topic-boxes-holder no-pagination">\n  <div class="topic-filter">\n    <input>\n  </div>\n</div>';
  write('code-parts/topics/topics-nav.json', JSON.stringify([
    {href:'/topic/items', img:'/items.svg', 'data-title-ru':'Все предметы', alt:'All items'}
  ]));
  const items = Array.from({length: 14}, (_, i) => ({ name: 'AK-47 | Item ' + i, min_price: i + 1 }));
  const rare = { name: 'Souvenir AK-47 | Gold (Factory New)', min_price: 500 };
  const inventory = (list, locale) => '<div class="box-skins-list">' + list.map(({name}) =>
    '<div class="skin red" weapon="ak-47"><img src="/' + locale + '.webp">' +
    '<div class="skin-desc-name">' + name + '</div><div class="skin-price-info loading"></div></div>'
  ).join('') + '</div>';
  const run = () => execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'),
    '--root', root, '--paths', '/topic.html,/ru/topic.html'], {encoding: 'utf8'});
  const read = prefix => fs.readFileSync(path.join(root, prefix + 'topic.html'), 'utf8');
  const prefixes = ['', 'ru/'];
  write('code-parts/topics/skins-data/skins-prices.json', JSON.stringify([...items, rare]));
  write('code-parts/topics/players-data/players-list/players.json', JSON.stringify({players: [
    {slug:'donk', fetchOk:true, inventoryVisible:true, totalItemsGrouped:items.length}
  ]}));
  for (const prefix of prefixes) {
    write(prefix + 'topic.html', page);
    write(prefix + 'topic/sticker-crafts.html', Array.from({length:7}, (_, i) =>
      `<a class="topic-grandbox sticker" href="/topic/sticker-crafts/craft-${i}">` +
      `<img src="/${i}.png" alt="Craft ${i}"><span class="craft-name">AK-47</span></a>`
    ).join(''));
    write(prefix + 'topic/players/inventories/donk.html', inventory(items, prefix ? 'ru' : 'en'));
  }
  run();
  for (const prefix of prefixes) {
    assert.ok(!read(prefix).includes(rare.name));
    write(prefix + 'topic/players/inventories/donk.html', inventory([...items, rare], prefix ? 'ru' : 'en'));
  }
  run();
  const updated = prefixes.map(read);
  const [en, ru] = updated;
  assert.match(en, /data-wiki-search aria-label="Open search"/);
  assert.match(en, /href="\/topic\/items" class="singlemod-select"/);
  assert.doesNotMatch(en, /href="\/ru\/|[а-яА-Я]|<input [^>]*topic-filter-tab/);
  assert.match(en, /How to use the catalog/);
  assert.equal((ru.match(/class="topic-filter"/g) || []).length, 1);
  const search = ru.match(/<button [^>]*topic-filter-tab[^>]*data-wiki-search[^]*?<\/button>/)?.[0] || '';
  assert.match(search, /aria-label="Открыть поиск"/);
  assert.match(search, /<svg /);
  assert.equal(search.replace(/<[^>]*>/g, '').trim(), '');
  assert.match(ru, /<a href="\/ru\/topic\/items" class="singlemod-select">/);
  assert.doesNotMatch(ru, /<input [^>]*topic-filter-tab/);
  assert.match(ru, /class="main-guide-accordion faq"/);
  assert.match(ru, /class="main-guide-details" id="wiki-valuation"/);
  // updateURLs prefixes relative links with /ru/ unless the anchor is marked notupdt.
  assert.match(ru, /class="wh-estimate notupdt" href="#wiki-valuation"/);
  for (const [index, html] of updated.entries()) {
    const slides = [0,1,2,3,4,5];
    assert.deepEqual([...html.matchAll(/data-home-craft-index="(\d+)"/g)].map(m => Number(m[1])), slides);
    assert.deepEqual([...html.matchAll(/data-home-craft-switch="(\d+)"/g)].map(m => Number(m[1])), slides);
    const grid = html.split('data-home-inventory-showcase')[1].split('<template')[0];
    const template = html.match(/<template [^>]*data-player-slug="donk">([^]*?)<\/template>/)[1];
    for (const block of [grid, template]) {
      const names = /<img [^>]+alt="(AK-47 [^"]+|Souvenir AK-47 [^"]+)"/g;
      const labels = Array.from(block.matchAll(names), m => m[1]);
      assert.deepEqual(labels, [rare, ...items.slice(1).reverse()].map(item => item.name));
      assert.ok(block.includes(index ? "$500,00" : "$500.00"));
      assert.ok(block.includes(index ? '/ru.webp' : '/en.webp'));
    }
  }
  run();
  assert.deepEqual(prefixes.map(read), updated);
});

test('wiki ranks full public inventories by quoted value, with counts and a stable tie break', t => {
  const root = temp(t);
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), {recursive:true});
    fs.writeFileSync(path.join(root, file), text);
  };
  const inventories = {
    hidden: [['Gold', 100]], failed: [['Gold', 100]], empty: [],
    // The 15th position puts stack ahead of solo. Its missing quote is skipped.
    stack: [['Small', 100], ...Array(14).fill(['Medium', 1]), ['Unknown', 1]],
    solo: [['Gold', 1]], bravo: [['Medium', 5]], alpha: [['Medium', 5]],
    fifth: [['Small', 3]], seventh: [['Small', 1]], sixth: [['Small', 2]],
    noquote: [['Unknown', 10000]]
  };
  const players = Object.entries(inventories).map(([slug, items]) => ({
    slug, fetchOk: slug !== 'failed', inventoryVisible: slug !== 'hidden', totalItemsGrouped: items.length
  }));
  write('code-parts/topics/players-data/players-list/players.json', JSON.stringify({players}));
  const profiles = {stack: {team:'WW Team'}, solo: {isContentCreator:true},
    alpha: {team:'Free Agent'}, bravo: {team:'Missing Logo'}};
  for (const [slug, profile] of Object.entries(profiles)) {
    write('code-parts/topics/players-data/players-inventories/' + slug + '.json', JSON.stringify(profile));
  }
  for (const badge of ['ww-team', 'free-agent', 'content-creator']) {
    write('img/skins/teams/' + badge + '.webp', '');
  }
  const prices = small => write('code-parts/topics/skins-data/skins-prices.json', JSON.stringify([
    {name:'Gold', min_price:90}, {name:'Medium', min_price:5}, {name:'Small', min_price:small}
  ]));
  for (const prefix of ['', 'ru/']) {
    write(prefix + 'topic.html', '<div class="topic-boxes-holder no-pagination"></div>');
    for (const [slug, items] of Object.entries(inventories)) {
      const cards = items.map(([name, count]) => '<div class="skin red" weapon="ak-47"><img src="/a.webp">' +
        '<div class="skin-amount">' + count + '</div><div class="skin-desc-name">' + name +
        '</div><div class="skin-price-info loading"></div></div>').join('');
      write(prefix + 'topic/players/inventories/' + slug + '.html', '<div class="box-skins-list">' + cards + '</div>');
    }
  }
  function check(expected) {
    execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'),
      '--root', root, '--paths', '/topic.html,/ru/topic.html']);
    for (const prefix of ['', 'ru/']) {
      const html = fs.readFileSync(path.join(root, prefix + 'topic.html'), 'utf8');
      const leaders = [...expected, 'fifth', 'sixth'];
      assert.deepEqual([...html.matchAll(/data-player-nickname="([^"]+)"/g)].map(m => m[1]), leaders);
      assert.deepEqual([...html.matchAll(/<template [^>]*data-player-slug="([^"]+)"/g)].map(m => m[1]), leaders);
      assert.ok(html.includes('data-home-player-box data-player-slug="' + expected[0] + '"'));
      assert.ok(html.includes('href="/' + prefix + 'topic/players/inventories/' + expected[0] + '" data-home-player-link'));
      assert.ok(html.includes('data-player-image="/img/skins/players/unknown.webp"'));
      assert.doesNotMatch(html, /players\/crop\//);
      if (prefix) {
        const stack = html.match(/<template [^>]*data-player-slug="stack">([^]*?)<\/template>/)[1];
        const logos = [...html.matchAll(/<template [^>]*data-player-slug="([^"]+)">([^]*?)<\/template>/g)]
          .map(([,slug,body]) => [slug, body.match(/class="wh-team-mark" src="([^"]+)"/)?.[1]]);
        assert.deepEqual(Object.fromEntries(logos), {
          stack: '/img/skins/teams/ww-team.webp', solo: '/img/skins/teams/content-creator.webp',
          alpha: '/img/skins/teams/free-agent.webp', bravo: undefined, fifth: undefined, sixth: undefined
        });
        assert.doesNotMatch(html, /wh-weapons|missing-logo\.webp/);
        assert.match(stack, /115 предметов/);
        assert.match(stack, /Оценено 114 из 115/);
        assert.match(stack, /×100/);
        assert.match(stack, /×14/);
        assert.equal((stack.match(/class="wh-item"/g) || []).length, 2);
        assert.ok(stack.includes(expected[0] === 'stack' ? "$95,00" : "$80,00"));
      }
    }
  }
  prices(0.25);
  check(['stack', 'solo', 'alpha', 'bravo']);
  prices(0.10);
  check(['solo', 'stack', 'alpha', 'bravo']);
});

test('Both wiki pages count distinct public owners and price crafts using live standard skins', t => {
  const root = temp(t);
  const write = (name, value) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value));
  };
  const base = 'AK-47 | Slate';
  const prices = [
    {name: base + ' (Factory New)', min_price: 12, price_status: 'live'},
    {name: base + ' (Field-Tested)', min_price: 3.12, price_status: 'live'},
    {name: base + ' (Well-Worn)', min_price: 1, price_status: 'last_seen'},
    {name: 'StatTrak™ ' + base + ' (Minimal Wear)', min_price: 2, price_status: 'live'},
    {name: 'Souvenir ' + base + ' (Factory New)', min_price: 1.5, price_status: 'live'},
    {name: 'Sticker | Dragon', min_price: 0.73, price_status: 'live'}
  ];
  write('code-parts/topics/skins-data/skins-prices.json', prices);
  write('code-parts/topics/skin-page-index.json', {'ak-47': {Slate: 'ak47-slate'}});
  write('code-parts/topics/skins-list/ak-47.json', {Slate: {name: base, image: '/img/slate.webp', class: 'purple'}});
  write('img/slate.webp', 'fixture');
  write('ru/topic/skin/ak47-slate.html', '<main></main>');
  write('topic/skin/ak47-slate.html', '<main></main>');
  const owners = {alpha: [0, 1, 4], bravo: [3], hidden: [0], failed: [1]};
  write('code-parts/topics/players-data/players-list/players.json', {
    players: Object.entries(owners).map(([slug, items]) => ({
      slug, fetchOk: slug !== 'failed', inventoryVisible: slug !== 'hidden', totalItemsGrouped: items.length
    }))
  });
  for (const prefix of ['', 'ru/']) {
    write(prefix + 'topic.html', '<div class="topic-boxes-holder no-pagination"></div>');
    write(prefix + 'topic/sticker-crafts.html',
      '<a class="topic-grandbox sticker" href="/topic/sticker-crafts/slate">' +
      '<div class="topic-box">\n    <img src="/craft.png" alt="Craft"><span class="craft-name">AK-47 | Slate</span>' +
      '<div class="skin"><img src="/sticker.png" alt="Sticker"><span class="skin-desc-name">Sticker | Dragon</span>' +
      '<span class="skin-amount">5</span></div></div></a>');
    for (const [slug, items] of Object.entries(owners)) {
      const skins = items.map(i => '<div class="skin purple" skin-id="Slate" weapon="ak-47">' +
        '<img src="/img/slate.webp"><div class="skin-amount">3</div>' +
        '<div class="skin-desc-name">' + prices[i].name + '</div><div class="skin-price-info loading"></div></div>');
      write(prefix + 'topic/players/inventories/' + slug + '.html', '<div class="box-skins-list">' + skins.join('') + '</div>');
    }
  }
  const refresh = () => {
    execFileSync(process.execPath, [path.join(__dirname, '../topics/skins-data/pages/build-craft-totals.mjs')], {cwd:root});
    execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'),
      '--root', root, '--paths', '/topic.html,/ru/topic.html']);
  };
  refresh();
  const ru = fs.readFileSync(path.join(root, 'ru/topic.html'), 'utf8');
  const en = fs.readFileSync(path.join(root, 'topic.html'), 'utf8');
  assert.match(en, /class="wh-finish" href="\/topic\/skin\/ak47-slate" data-bands="all"/);
  assert.match(en, /aria-label="2 players"/);
  assert.match(en, /Total from <b>\$6\.77<\/b>/);
  assert.doesNotMatch(en, /data-budget="low"|data-budget="mid"/);
  const cards = ru.match(/<a class="wh-finish"[^]*?<\/a>/g) || [];
  assert.equal(cards.length, 1);
  assert.match(cards[0], /href="\/ru\/topic\/skin\/ak47-slate" data-bands="all"/);
  assert.match(cards[0], /aria-label="2 игрока"/);
  assert.match(cards[0], /от \$3,12/);
  assert.match(ru, /Наклейки\s*<b>\$3,65<\/b>/);
  assert.match(ru, /Сборка от\s*<b>\$6,77<\/b>/);

  prices[1].min_price = 10;
  prices[5].min_price = 1.20;
  write('code-parts/topics/skins-data/skins-prices.json', prices);
  refresh();
  const repriced = fs.readFileSync(path.join(root, 'topic.html'), 'utf8');
  assert.match(repriced, /data-bands="all mid"/);
  assert.match(repriced, /Total from <b>\$16\.00<\/b>/);
  assert.match(fs.readFileSync(path.join(root, 'ru/topic.html'), 'utf8'), /Сборка от <b>\$16,00<\/b>/);
  prices[5].price_status = 'last_seen';
  write('code-parts/topics/skins-data/skins-prices.json', prices);
  refresh();
  assert.doesNotMatch(fs.readFileSync(path.join(root,'topic.html'),'utf8'), /class="wh-cost"/);
});

test('knives have a separate tab and retain phases, prices and unique owners on rebuild', t => {
  const root = temp(t);
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), {recursive:true});
    fs.writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
  };
  const names = ['Butterfly Knife', 'Butterfly Knife | Fade (Factory New)',
    'Butterfly Knife | Gamma Doppler Emerald (Factory New)', 'Butterfly Knife | Doppler Ruby (Factory New)'];
  const slots = ['Vanilla','Fade','Gamma Doppler Emerald','Doppler Ruby'];
  const slugs = ['vanilla','fade','emerald','ruby'];
  const prices = names.map((name,i) => ({name:'★ ' + name, min_price:1000 + i, price_status:'live'}));
  prices.push({name:'★ StatTrak™ ' + names[1], min_price:500, price_status:'live'},
    {name:'★ Butterfly Knife | Fade (Minimal Wear)', min_price:900, price_status:'live'});
  write('img/knife.webp', 'fixture');
  write('code-parts/topics/skin-page-index.json', {'butterfly-knife':Object.fromEntries(slots.map((id,i)=>[id,slugs[i]]))});
  write('code-parts/topics/skins-list/butterfly-knife.json', Object.fromEntries(slots.map(id=>[id,{image:'/img/knife.webp'}])));
  const owners = {one:[...names,'StatTrak™ ' + names[1]], two:['StatTrak™ ' + names[1]]};
  for (const prefix of ['', 'ru/']) {
    write(prefix+'topic.html','<div class="topic-boxes-holder no-pagination"></div>');
    for (const slug of slugs) write(prefix+'topic/skin/'+slug+'.html','<main></main>');
    for (const [slug, entries] of Object.entries(owners)) {
      const cards = entries.map(name=>'<div class="skin red" weapon="butterfly-knife"><img src="/img/knife.webp">' +
        '<div class="skin-desc-name">'+name+'</div><div class="skin-price-info loading"></div></div>');
      write(prefix+'topic/players/inventories/'+slug+'.html','<div class="box-skins-list">'+cards.join('')+'</div>');
    }
  }
  function run(visible) {
    write('code-parts/topics/players-data/players-list/players.json', {players:Object.keys(owners).map(slug=>({
      slug, fetchOk:true, inventoryVisible:slug==='one'||visible, totalItemsGrouped:owners[slug].length
    }))});
    write('code-parts/topics/skins-data/skins-prices.json', prices);
    execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'), '--root',root,'--paths','/topic.html,/ru/topic.html']);
    return fs.readFileSync(path.join(root,'topic.html'),'utf8');
  }
  const en = run(true);
  assert.match(en, /data-budget="knives">Knives/);
  assert.match(fs.readFileSync(path.join(root,'ru/topic.html'),'utf8'), /data-budget="knives">Ножи/);
  assert.doesNotMatch(en, /data-budget="premium"/);
  const cards = en.match(/<a class="wh-finish"[^]*?<\/a>/g);
  assert.equal(cards.length,4);
  assert.match(cards[0], /skin\/fade" data-bands="all knives"[^]*?aria-label="2 players"[^]*?from \$900\.00/);
  for (const slug of slugs) assert.ok(cards.some(card=>card.includes('/topic/skin/'+slug+'"')));
  prices.at(-1).min_price = 700;
  const updated = run(false);
  assert.match(updated, /class="wh-finish" href="\/topic\/skin\/fade"[^]*?aria-label="1 player"[^]*?from \$700\.00/);
  assert.doesNotMatch(updated, /aria-label="2 players"/);
});

test('both homepages use the latest available category covers and preserve catalog order on ties', t => {
  const root = temp(t);
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), {recursive:true});
    fs.writeFileSync(path.join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
  };
  const keys = ['cases', 'collections', 'tournament-stickers', 'sticker-capsules', 'autograph-capsules', 'charms'];
  write('code-parts/topics/topics-nav.json',keys.map(key=>({href:'/topic/items-type/'+key, alt:key, img:'/fallback.svg'})));
  write('code-parts/topics/skins-data/skins-prices.json', [{name:'Sample',min_price:5}]);
  write('code-parts/topics/players-data/players-list/players.json',
    {players:[{slug:'one',fetchOk:true,inventoryVisible:true,totalItemsGrouped:1}]});
  for (const prefix of ['', 'ru/']) {
    write(prefix+'topic.html','<div class="topic-boxes-holder no-pagination"></div>');
    write(prefix+'topic/players/inventories/one.html','<div class="box-skins-list"><div class="skin red" weapon="ak-47">' +
      '<img src="/s.webp"><div class="skin-desc-name">Sample</div><div class="skin-price-info loading"></div></div></div>');
  }
  write('img/old.webp', 'fixture');
  const covers = keys.map(key => {
    const file = 'img/' + (key === 'cases' ? 'terminal' : key) + '.webp';
    write(file, 'fixture');
    write('code-parts/topics/'+key+'.json',{items:[
      {date:'31.12.26', img:'/img/old.webp'},
      {date:'01.01.27', img:'/'+file},
      {date:'01.01.27', img:'/img/old.webp'},
      {date:'02.01.27', img:'/img/next.webp'},
      {date:'31.02.29', img:'/img/old.webp'},
    ]});
    return '/'+file;
  });
  function check(expected) {
    execFileSync(process.execPath, [path.join(__dirname,'static-topics-fill.js'),'--root',root,'--paths','/topic.html,/ru/topic.html']);
    for (const file of ['topic.html','ru/topic.html']) {
      const area = fs.readFileSync(path.join(root,file),'utf8').match(/class="wh-categories">([^]*?)<\/div>/)[1];
      assert.deepEqual([...area.matchAll(/src="([^"]+)"/g)].map(m=>m[1]), expected);
    }
  }
  check(covers);
  write('img/next.webp','fixture');
  check(keys.map(()=>'/img/next.webp'));
});

test('static page furniture stays outside the wiki grid and skips local previews', t => {
  const root = temp(t);
  const write = (file, html) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), {recursive:true});
    fs.writeFileSync(path.join(root, file), html);
  };
  const page = '<div class="topic-boxes-holder"><main class="wiki-home">' +
    '<section class="main-guide">Wiki FAQ</section></main></div>\n' +
    '<div class="slider-container">Original banner</div>\n<footer></footer>';
  const labels = {p1:'Review text',p2:'Second',p3:'Third',p4:'Fourth'};
  write('code-parts/micro-parts/main-infobox/infobox-translations.json', JSON.stringify({ru:labels,en:labels}));
  const files = ['ru/topic.html','topic.html','ru/temp/wiki-preview/topic.html'];
  for (const f of files) write(f, page);
  write('regular.html','<div class="boxes-holder"></div>\n<section class="main-guide">Guide</section>\n<footer></footer>');
  execFileSync(process.execPath,[path.join(__dirname,'static-pages-fill.js'),'--root',root]);
  for (const f of files) assert.equal(fs.readFileSync(path.join(root,f),'utf8'),page);
  const regular = fs.readFileSync(path.join(root,'regular.html'),'utf8');
  assert.match(regular, /class="main-guide"[^]*class="main-infobox"[^]*class="slider-container"/);
});
