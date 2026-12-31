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

test('topic menus keep lazy images and indentation across rebuilds, excluding item details', t => {
  const root = temp(t);
  const write = (name, value) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value);
  };
  const page = '<div class="topic-centralizer">\n  <div class="sitetoppannel">\n    <!-- AUTO:topic-nav-desktop:start -->\n    <!-- AUTO:topic-nav-desktop:end -->\n  </div>\n  <div class="topicpage">\n    <!-- AUTO:topic-nav-mobile:start -->\n    <!-- AUTO:topic-nav-mobile:end -->\n  </div>\n</div>';
  for (const prefix of ['', 'ru/']) {
    write(prefix + 'topic/items/knife.html', page);
    write(prefix + 'topic/skin/test.html', '<header><nav><div class="singlemod-box"><a class="singlemod-select back-button"></a></div></nav></header>');
  }
  const run = name => {
    write('code-parts/topics/topics-nav-items.json', JSON.stringify([{ name: 'Knives', items: [{name, link:'/topic/items/knife', image:'/knife.webp'}] }]));
    return execFileSync(process.execPath, [path.join(__dirname, 'static-topics-fill.js'), '--root', root], {encoding:'utf8'});
  };
  assert.match(run('First'), /Updated: 2, skipped: 0, total: 2/);
  assert.match(run('Classic Knife'), /Updated: 2, skipped: 0, total: 2/);
  assert.match(run('Classic Knife'), /Updated: 0, skipped: 2, total: 2/);
  for (const prefix of ['', 'ru/']) {
    const html = fs.readFileSync(path.join(root, prefix + 'topic/items/knife.html'), 'utf8');
    assert.equal(html, lazyMenu(html));
    assert.equal(html.match(/<img loading="lazy" decoding="async" src="\/knife.webp"/g)?.length, 2);
    assert.match(html, /\n  <div class="sitetoppannel">/);
  }
});

test('fullfill runs producers before their consumers and propagates errors', t => {
  const root = temp(t);
  const scripts = ['static-players-fill', 'static-topics-fill', 'freebies-fill', 'generate-go-redirects', 'static-pages-fill', 'alt-langs', 'build-search-config', 'meta-and-sitemap', 'schema-inject'];
  const runner = path.resolve(__dirname, '../../fullfill.js');
  const run = (...args) => spawnSync(process.execPath, [runner, '--dir', root, ...args], {cwd: root, encoding:'utf8'});
  for (const name of scripts) fs.writeFileSync(path.join(root, name + '.js'), 'console.log("ran ' + name + '");');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.split(/\r?\n/).filter(s => s.startsWith('ran ')), scripts.map(s => 'ran ' + s));
  fs.writeFileSync(path.join(root, scripts[0] + '.js'), 'process.exitCode = 7;');
  const failed = run();
  assert.equal(failed.status, 7);
  assert.doesNotMatch(failed.stdout, /ran static-topics-fill/);
  assert.notEqual(run('--only').status, 0);
});
