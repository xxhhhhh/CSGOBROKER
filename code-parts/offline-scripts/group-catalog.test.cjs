"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {caseRarePool} = require("../topics/case-rare-pool.cjs");
const {renderGroup} = require("../topics/group-catalog.cjs");
const index = require("../topics/skin-page-index.json");
const base = path.join(__dirname, "../../ru/topic");

function html(file) {
  return fs.readFileSync(path.join(base, file + ".html"),"utf8");
}

function entries(page, id = "kc-data") {
  return JSON.parse(page.match(new RegExp('id="'+id+'">([\\s\\S]*?)</script>'))[1]);
}

test("all Russian group catalogs have a full search index and bounded first batch", () => {
  const groups = ["tournament-stickers","stickers","collections","cases","charms"];
  const paths = groups.flatMap(group => fs.readdirSync(path.join(base,group))
    .filter(f=>f.endsWith(".html")).map(f=>group+"/"+f.slice(0,-5)));
  const containers = new Set([...Object.values(index.cases),...Object.values(index.capsules)]);
  for (const file of [...paths,"items/agents","items/pets"]) {
    const page = html(file);
    const main = page.split('<template id="wc-rare"')[0];
    const rows = Object.entries(entries(main));
    const id = file.split("/")[1];
    const batch = Number(page.match(/data-step-size="(\d+)"/)?.[1]) || Infinity;
    assert.ok(rows.length,file);
    assert.equal((main.match(/class="kc-card wc-skin"/g)||[]).length, Math.min(batch,rows.length),file);
    assert.ok(rows.length<100 || batch<100,file);
    const link = page.match(/class="wc-quote" href="([^"]+)"/)?.[1];
    assert.equal(link,containers.has(id) ? "/ru/topic/skin/"+id+".html" : undefined,file);
    if (file==="items/pets") {
      assert.doesNotMatch(page,/class="wc-inspect"|class="kc-price"|class="wc-name"[^>]+href=|id="Price-Toggle"/);
    }
    if (!/^(cases|collections)\//.test(file)) assert.doesNotMatch(page,/data-kc="color"/);
    for (const [slug,row] of rows) {
      assert.ok(row.name && row.en && row.image,file+" / "+slug);
      if (id!=="pets") assert.equal(index[row.weapon]?.[row.id],slug,file);
    }
  }
});

test("case previews link to the correct pool and feature four top-priced items", () => {
  const dead = "sealed-dead-hand-terminal";
  const page = html("cases/"+dead);
  assert.match(page,/class="kc-card wc-pool" href="\/ru\/topic\/cases\/sealed-dead-hand-terminal-gloves.html"/);
  assert.match(html("cases/"+dead+"-gloves"),/class="kc-card wc-pool" href="\/ru\/topic\/cases\/sealed-dead-hand-terminal.html"/);
  assert.doesNotMatch(html("cases/sealed-genesis-terminal"),/class="kc-card wc-pool"/);
  for (const {id} of require("../topics/cases.json").items) {
    const pool = caseRarePool(id);
    if (!pool.length) continue;
    const source = html("cases/"+id);
    const data = id===dead ? entries(html("cases/"+dead+"-gloves")) : entries(source,"wc-rare-data");
    const slugs = pool.map(r=>index[r.weapon][r.id]);
    assert.deepEqual(Object.keys(data).sort(),slugs.sort(),id);
    const top = Object.values(data).sort((a,b)=>(b.min||0)-(a.min||0)).slice(0,4);
    const sample = source.match(/class="wc-four">([\s\S]*?)<\/span>/)[1];
    assert.deepEqual(Array.from(sample.matchAll(/src="([^"]+)"/g),m=>m[1]),top.map(row=>row.image),id);
  }
  assert.ok(entries(html("collections/the-2021-train-collection"))["glock-18-gamma-doppler"]);
});

test("container price comes from its own live quote, including after a price refresh", () => {
  const name = "Test Capsule", slug = "test-capsule";
  const item = {name:"Sticker | Test", image:"/test.webp", class:"blue"};
  const quotes = new Map([[item.name,{price_status:"live",min_price:.01}]]);
  const ctx = {
    info:{title:name,type:"Капсула с наклейками",img:"/capsule.webp"}, section:"stickers", id:slug,
    items:[{weapon:slug,skinId:"Test",skinData:item}], alternate:[], container:{name,slug},
    index:{[slug]:{Test:"test"}}, pages:new Map([["test",{}]]),quotes,
    esc:String, usd:n=>"$"+n/100, picker:key=>key,
  };
  assert.match(renderGroup(ctx).sidebar,/Цены</);
  quotes.set(name,{price_status:"live",min_price:1.75});
  assert.match(renderGroup(ctx).sidebar,/class="wc-quote"[^>]*>[\s\S]*?\$1\.75/);
  assert.match(renderGroup(ctx).content,/class="kc-price">.*\$0\.01/);
  assert.doesNotMatch(renderGroup({...ctx,container:null}).sidebar,/wc-quote/);
});

test("English catalogs share the Russian item order without the name toggle or Russian detail links", () => {
  for (const dir of ["items","tournament-stickers","stickers","collections","cases","charms"]) {
    for (const name of fs.readdirSync(path.join(base,dir))) {
      if (!name.endsWith(".html")) continue;
      const file = path.join(dir,name);
      const ru = fs.readFileSync(path.join(base,file),"utf8");
      const en = fs.readFileSync(path.join(base,"../../topic",file),"utf8");
      assert.ok(ru.includes('class="wc-language"'),file);
      assert.ok(!/wc-language|wc-pre-en|weaponCatalog\.nameLanguage/.test(en),file);
      const body = en.slice(en.indexOf('class="wc-side'),en.indexOf('src="/code-parts/topics/item-catalog.js"'));
      assert.ok(body.includes('class="wc-density"') && !/[\u0400-\u04ff]|href="\/ru\/topic\/(?:skin|cases)\//.test(body),file);
      const price = page => page.match(/class="wc-quote" href="([^"]+)"/)?.[1];
      assert.equal(price(en),price(ru)?.replace(/^\/ru/,""),file);
      const sections = ru.includes('id="wc-rare-data"') ? ["kc-data","wc-rare-data"] : ["kc-data"];
      for (const key of sections) {
        const local = entries(en,key);
        assert.deepEqual(Object.keys(local),Object.keys(entries(ru,key)),file);
        for (const item of Object.values(local)) {
          if (item.en) assert.equal(item.name,item.en,file);
        }
      }
    }
  }
});
