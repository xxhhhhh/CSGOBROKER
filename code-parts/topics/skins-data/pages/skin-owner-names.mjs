import { existsSync, readFileSync } from 'node:fs';

const data = 'code-parts/topics/players-data/';
const json = file => JSON.parse(readFileSync(data + file, 'utf8'));

// Match the English market names embedded in the pages. A player can own
// several copies or finishes, but appears only once on each matching page.
export function skinOwnerNames(items) {
  const names = new Set();
  for (const item of items) {
    const name = (item.name || '').replace(/^(★\s*)?(?:StatTrak™|Souvenir)\s+/, '$1');
    if (!name) continue;
    names.add(name);
    const family = /^(.* \| (?:Gamma )?Doppler)(?: Phase [1-4]| Ruby| Sapphire| Emerald| Black Pearl)?$/.exec(name);
    if (!family) continue;
    names.add(family[1]);
    if (item.phase && name === family[1]) names.add(name + ' ' + item.phase);
  }
  return names;
}

export function populateSkinOwners(owners) {
  for (const { slug, nickname, popularity } of json('players-list/players.json').players) {
    const file = 'players-inventories/' + slug + '.json';
    if (!existsSync(data + file) || !existsSync('img/skins/players/crop/' + slug + '.webp') ||
        !existsSync('ru/topic/players/inventories/' + slug + '.html')) continue;
    const inv = json(file);
    if (!inv.fetchOk || !inv.inventoryVisible) continue;
    const player = { slug, nickname };
    if (Number.isFinite(popularity) && popularity > 0) player.popularity = popularity;
    for (const name of skinOwnerNames(inv.items)) owners.get(name)?.push(player);
  }
}
