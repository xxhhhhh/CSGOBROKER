import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { capsuleCatalog } from './capsule-pages.mjs';

const root = 'code-parts/topics/';
const json = file => JSON.parse(fs.readFileSync(root + file + '.json', 'utf8'));
const catalog = json('skins-list/capsules');
const directories = ['sticker-capsules', 'autograph-capsules'].map(json);
const events = json('tournament-stickers');
const links = json('skin-page-index').capsules;

test('Only registered capsules have a price route, including names with no Capsule suffix', () => {
  const pages = capsuleCatalog(catalog, directories, events, []);
  assert.equal(pages.length, Object.keys(links).length);
  assert.equal(links['2020 RMR Legends'], '2020-rmr-legends-sticker-capsule');
  assert.equal(links['Berlin 2019 Legends (Holo-Foil)'], 'berlin-2019-legends-holo-foil-sticker-capsule');
  assert.equal(links['Budapest 2025 Champions Autograph Capsule'], 'budapest-2025-champions-autograph-capsule');
  for (const id of ['auto-racing-stickers', 'fruits-and-veggies-stickers', 'recoil-sticker-capsule',
    'broken-fang-sticker-capsule', 'operation-riptide-sticker-capsule']) {
    assert.ok(!Object.values(links).includes(id));
  }
  for (const page of pages) {
    assert.equal(links[page.id], page.slug);
    assert.ok(fs.existsSync('.' + catalog[page.id].image));
    for (const prefix of ['', 'ru/']) {
      const file = prefix + 'topic/skin/' + page.slug + '.html';
      const html = fs.readFileSync(file, 'utf8');
      assert.ok(html.includes('data-weapon="capsules" data-case="1" data-market-name="' + page.id.replaceAll('&','&amp;') + '"'), file);
      assert.ok(html.includes('href="/' + prefix + 'topic/' + page.section + '"'), file);
      assert.ok(html.includes('href="/' + prefix + 'topic/items-type/' + page.directory + '"'), file);
      assert.ok(html.includes('id="offers"') && html.includes('class="rd-from"'), file);
      assert.doesNotMatch(html, /id="wears"|data-wear=|class="rd-versions"|class="rd-float"|{{\w+}}/);
      const paragraph = html.match(/<h2>(?:Описание|Description)<\/h2><p>(.*?)<\/p>/)?.[1];
      assert.ok(paragraph?.includes('href="/' + prefix + 'topic/skin/sticker-'), file);
    }
  }
});

test('Reject duplicate routes and missing target collections', () => {
  const [name, row] = Object.entries(catalog)[0];
  const sample = {[name]:row};
  assert.throws(() => capsuleCatalog(sample, directories, events, [{slug:row.slug, en:{name:'Other'}}]), /Duplicate/);
  assert.throws(() => capsuleCatalog(sample, [], events, []), /Invalid/);
  assert.throws(() => capsuleCatalog({[name]:{...row, slug:'../invalid'}}, directories, events, []), /Invalid/);
});
