// Run from the repository root after generating player pages.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { populateSkinOwners } from './skin-owner-names.mjs';

const read = file => readFileSync(file, 'utf8');
const decode = name => name.replaceAll('&amp;','&').replaceAll('&quot;',String.fromCharCode(34)).replaceAll('&lt;','<').replaceAll('&gt;','>');
const pages = [];
const owners = new Map();
const marker = /(<script type="application\/json" data-skin-owners="([^"]+)">)[^<]*(<\/script>)/g;
for (const root of ['', 'ru/']) {
  const dir = root + 'topic/skin/';
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter(name => name.endsWith('.html'))) {
    const html = read(dir + file);
    const matches = [...html.matchAll(marker)];
    if (!matches.length) continue;
    pages.push(dir + file);
    for (const match of matches) owners.set(decode(match[2]), []);
  }
}

populateSkinOwners(owners);

for (const file of pages) {
  const html = read(file);
  const updated = html.replace(marker, (_, start, name, end) =>
    start + JSON.stringify(owners.get(decode(name))).replace(/</g,'\\u003c') + end);
  if (updated !== html) writeFileSync(file, updated);
}
