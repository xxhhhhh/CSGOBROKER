// From the repository root: node --test code-parts/topics/skins-data/pages/gamma-doppler-pages.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { skinOwnerNames } from './skin-owner-names.mjs';

const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const base = 'code-parts/topics/';
const routes = json(base + 'skin-page-index.json');
const sites = new Set(json('code-parts/search-config/config.json').sites);
const ids = ['', ' Phase 1', ' Phase 2', ' Phase 3', ' Phase 4', ' Emerald'].map(s => 'Gamma Doppler' + s);

for (const weapon of ['glock-18', 'karambit']) test(weapon + ' Gamma Doppler routes, variants and images', () => {
  const skins = json(base + 'skins-list/' + weapon + '.json');
  const slugs = ids.map(id => routes[weapon][id]);
  assert.equal(new Set(slugs).size, ids.length);
  assert.deepEqual(ids.filter(id => skins[id].aggregate), ['Gamma Doppler']);
  const wears = weapon === 'karambit' ? ['fn', 'mw'] : ['fn', 'mw', 'ft', 'ww', 'bs'];
  for (const wear of wears) {
    const pictures = ids.slice(1).map(id => skins[id]['image-' + wear] || skins[id].image);
    assert.equal(new Set(pictures).size, 5);
    for (const src of pictures) assert.ok(fs.existsSync('.' + src), src);
  }
  for (const id of ids) {
    const key = '/topic/skin/' + routes[weapon][id];
    assert.ok(sites.has(key), key);
    for (const prefix of ['', '/ru']) {
      const html = fs.readFileSync('.' + prefix + key + '.html', 'utf8');
      const market = (weapon === 'karambit' ? '★ ' : '') + skins[id].name;
      assert.ok(html.includes('data-market-name="' + market + '"'));
      assert.equal((html.match(/data-wear="/g) || []).length, wears.length);
      const nav = html.match(/<nav class="rd-phases"[^>]*>(.*?)<\/nav>/)?.[1];
      assert.ok(nav);
      assert.equal((nav.match(/aria-current="page"/g) || []).length, 1);
      for (const slug of slugs) assert.ok(nav.includes('href="' + prefix + '/topic/skin/' + slug + '"'));
    }
  }
});

test('Owners match both their finishes and the shared page once per inventory', () => {
  const name = '★ Karambit | Doppler';
  const gamma = 'Glock-18 | Gamma Doppler';
  const keys = skinOwnerNames([
    { name, phase: 'Phase 2' },
    { name: '★ StatTrak™ Karambit | Doppler', phase: 'Ruby' },
    { name: name + ' Black Pearl' }, { name, phase: 'Ruby' },
    { name: gamma, phase: 'Emerald' }, { name: 'Souvenir AK-47 | Safari Mesh' },
  ]);
  assert.deepEqual(keys, new Set([name, name + ' Phase 2', name + ' Ruby', name + ' Black Pearl',
    gamma, gamma + ' Emerald', 'AK-47 | Safari Mesh']));
});

test('Each weapon links its own Doppler and Gamma Doppler finishes in the current language', () => {
  const weapons = json(base + 'topics-nav-items.json').find(group => group.name === 'Knives')
    .items.map(item => item.link.split('/').pop());
  const phaseNames = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4'];
  for (const weapon of [...weapons, 'glock-18']) {
    const index = routes[weapon] || {};
    for (const family of ['Doppler', 'Gamma Doppler']) {
      const suffixes = family === 'Doppler' ? ['Ruby', 'Sapphire', 'Black Pearl'] : ['Emerald'];
      const variants = [...phaseNames, ...suffixes].map(suffix => family + ' ' + suffix);
      if (!variants.some(id => index[id])) continue;
      assert.ok(index[family], weapon + ': ' + family);
      assert.ok(sites.has('/topic/skin/' + index[family]));
      assert.equal(json(base + 'skins-list/' + weapon + '.json')[family].aggregate, true);
      variants.unshift(family);
      const slugs = variants.map(id => index[id]);
      assert.ok(slugs.every(Boolean), weapon + ': ' + family);
      for (const prefix of ['', '/ru']) {
        const urls = slugs.map(slug => prefix + '/topic/skin/' + slug);
        let allOwners;
        for (const url of urls) {
          const html = fs.readFileSync('.' + url + '.html', 'utf8');
          const nav = html.match(/<nav class="rd-phases" aria-label="([^"]+)">(.*?)<\/nav>/);
          assert.equal(nav?.[1], family, url);
          const overview = url === urls[0];
          assert.equal(html.includes('id="history"'), !overview, url);
          assert.equal(html.includes('class="chart"'), !overview, url);
          assert.equal(html.includes('class="period"'), !overview, url);
          assert.equal((html.match(/id="sourceDate"/g) || []).length, 1, url);
          const section = overview ? 'markets' : 'history';
          const panel = html.split('id="' + section + '"')[1].split('</section>')[0];
          assert.ok(panel.includes('id="sourceDate"'), url);
          const links = [...nav[2].matchAll(/<a href="([^"]+)"([^>]*)>([^<]+)<\/a>/g)];
          assert.equal(links[0][3], prefix ? 'Все' : 'All', url);
          const owners = JSON.parse(html.match(/data-skin-owners="[^"]+">([^<]+)<\/script>/)[1]);
          const players = new Set(owners.map(player => player.slug));
          assert.equal(players.size, owners.length, url);
          if (url === urls[0]) allOwners = players;
          for (const slug of players) assert.ok(allOwners.has(slug), url + ': ' + slug);
          assert.deepEqual(links.map(m => m[1]), urls, url);
          assert.deepEqual(links.filter(m => m[2].includes('aria-current="page"')).map(m => m[1]), [url]);
          assert.deepEqual(links.slice(-suffixes.length).map(m => m[3]), suffixes);
        }
      }
    }
  }
});
