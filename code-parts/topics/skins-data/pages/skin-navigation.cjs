// Item pages share one menu bundle per language. Use the same AK-47 source
// for full item builds and regular static menu updates.
const fs = require('node:fs/promises');
const path = require('node:path');
const seo = require('../../../offline-scripts/seo-snapshot.js');

function buildShell(source, lang) {
  const fragments = {};
  const name = 'skin-nav-' + lang + '.js';
  function shared(key, body) {
    fragments[key] = seo.lazyMenu(body.trim()).replace(/>\s+</g, '><');
    return '<script src="/code-parts/topics/' + name + '" data-part="' + key + '"></script>';
  }
  const html = source.replace(/\r/g, '')
    .replace(/<!-- AUTO:topic-nav-(mobile|desktop):start -->([\s\S]*?)<!-- AUTO:topic-nav-\1:end -->/g,
      (_, key, body) => shared(key, body))
    .replace(/<div class="category-selector">[\s\S]*?(?=<div class="siteleftpannel">)/,
      body => shared('categories', body));
  if (Object.keys(fragments).length !== 3) throw Error('Incomplete navigation template: ' + lang);
  // Older static builds also placed a category-selector immediately before the script.
  const js = '(()=>{const s=document.currentScript;if(s.dataset.part==="categories"&&s.previousElementSibling?.classList.contains("category-selector"))s.previousElementSibling.remove();s.insertAdjacentHTML("beforebegin",'
    + JSON.stringify(fragments) + '[s.dataset.part]);s.remove()})();\n';
  return { html, name, js };
}

async function refreshSkinNav(root, urlPath, source) {
  if (!/^\/(?:ru\/)?topic\/items\/ak-47(?:\.html)?$/.test(urlPath)) return;
  const lang = urlPath.startsWith('/ru/') ? 'ru' : 'en';
  const file = path.join(root, 'code-parts/topics/skin-nav-' + lang + '.js');
  let previous;
  try { previous = await fs.readFile(file, 'utf8'); }
  catch (err) { if (err.code === 'ENOENT') return; throw err; }
  const { js } = buildShell(source, lang);
  if (previous.replace(/\r/g, '') !== js) await fs.writeFile(file, js, 'utf8');
}
module.exports = { buildShell, refreshSkinNav };
