"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const {measureTone, spectrum, offersFor, weaponModels} = require("../topics/weapon-catalog.cjs");
const {renderWeapon} = require("../topics/item-catalog.cjs");

test("ignore transparent pixels, distinguish paint from dark metal and honor explicit colors", () => {
  const red = measureTone([0,255,0,0, 0,255,0,0, 25,25,26,255, 202,13,16,255]);
  const blue = measureTone([0,0,255,255]);
  assert.deepEqual(spectrum([],red).colors,["red"]);
  assert.deepEqual(spectrum([],blue).colors,["blue"]);
  assert.deepEqual(spectrum([],measureTone([27,27,27,255])).colors,["black"]);
  assert.ok(spectrum(["Green","Pink"],{...red,h:10}).rank < spectrum([],blue).rank);
  assert.ok(spectrum(["Red","Blue"],blue).rank > spectrum(["Green"],red).rank);
});

test("use eligible wear and version prices and keep unpriced finishes visible", () => {
  const skin = {name:"AK-47 | Test", image:"base.webp", "image-ft":"ft.webp"};
  const live = {price_status:"live", min_price:1.75};
  const prices = new Map([
    ["ak-47 | test (field-tested)",live],
    ["ak-47 | test (well-worn)",{...live,price_status:"stale"}],
    ["stattrak ak-47 | test (field-tested)",live],
    ["souvenir ak-47 | test (field-tested)",live],
  ]);
  const {images,offers} = offersFor(skin,[.15,.45],prices);
  assert.deepEqual(images,{ft:"ft.webp",ww:"base.webp"});
  assert.deepEqual(offers,{normal:{ft:175,ww:null},stattrak:{ft:175}});
  assert.equal(offersFor({...skin,souvenir:true},[0,1],prices).offers.souvenir.ft,175);
});

test("weapon pages follow the navigation and exclude non-weapon categories", () => {
  const groups = [["Rifles","ak-47"],["Knives","karambit"],["Gloves","sport-gloves"],
    ["Stickers","stickers"],["Charms","charms"],["Pets","pets"],["Agents","agents"]]
    .map(([name,id])=>({name,items:[{link:"/topic/items/"+id,name:id,image:"/"+id+".webp"}]}));
  assert.deepEqual(weaponModels(groups).map(row=>row.url),[
    "/ru/topic/items/ak-47","/ru/topic/items/karambit","/ru/topic/items/sport-gloves",
  ]);
});

test("vanilla knife listings have no wear suffix and painted knives retain StatTrak without quotes", () => {
  const live = min_price => ({min_price,price_status:"live"});
  const prices = new Map([["karambit",live(74)],["stattrak karambit",live(80)]]);
  const skin = {name:"Karambit",image:"base.webp"};
  assert.deepEqual(offersFor(skin,null,prices,true),{
    images:{},offers:{normal:{"":7400},stattrak:{"":8000}},
  });
  assert.deepEqual(offersFor({...skin,name:"Karambit | Fade"},[0,.08],prices,true).offers.stattrak,
    {fn:null,mw:null});
});

test("one card per finish keeps wear-specific colors, skips aggregates and omits unavailable filters", async t => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),"knife-catalog-"));
  t.after(() => fs.rm(root,{recursive:true,force:true}));
  await require("sharp")({create:{width:24,height:12,channels:4,background:"#aaaaaa"}})
    .webp().toFile(path.join(root,"test.webp"));
  const skin = {class:"red",image:"/test.webp",name:"Karambit | Rust Coat",color:["Gray"]};
  const {content} = await renderWeapon({root,weapon:"karambit",model:"Karambit",category:"Knives",
    base:"/base.webp",skins:{"Rust Coat":skin,"Rust Coat BS":{...skin,image:"/bs.webp",color:["Brown"]},
      Doppler:{aggregate:true},Unavailable:{class:"notexist"}},
    previous:{},index:{"Rust Coat":"rust","Rust Coat BS":"rust"},
    pages:new Map([["rust",{slug:"rust",float:[.4,1],ru:{name:"Керамбит | Пыльник"}}]]),prices:new Map()});
  const rows = JSON.parse(content.match(/id="kc-data">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(Object.keys(rows),["rust"]);
  assert.deepEqual(rows.rust.wearColors,{bs:["brown"]});
  assert.equal(rows.rust.images.bs,"/bs.webp");
  assert.deepEqual(rows.rust.offers.stattrak,{ww:null,bs:null});
  assert.deepEqual(Array.from(content.matchAll(/data-kc="([^"]+)"/g),m=>m[1]),["sort","max","edition","wear","color"]);
  assert.doesNotMatch(content,/value="souvenir"/);
});

test("appending an untagged skin to JSON inserts it between red and blue before a price page exists", async t => {
  const sharp = require("sharp");
  const root = await fs.mkdtemp(path.join(os.tmpdir(),"ak-catalog-"));
  t.after(() => fs.rm(root,{recursive:true,force:true}));
  const image = (name,color) => sharp({create:{width:24,height:12,channels:4,background:color}})
    .webp({lossless:true}).toFile(path.join(root,name+".webp"));
  const file = path.join(root,"ak-47.json");
  const skin = id => ({class:"blue",image:"/"+id+".webp",name:"AK-47 | "+id});
  const skins = {Blue:skin("Blue"), Red:skin("Red")};
  const build = async (previous={}) => {
    await fs.writeFile(file,JSON.stringify(skins));
    const {content,sidebar} = await renderWeapon({root,weapon:"ak-47",model:"AK-47",base:"/base.webp",
      skins:JSON.parse(await fs.readFile(file,"utf8")),previous,index:{},pages:new Map(),prices:new Map()});
    const rows = JSON.parse(content.match(/id="kc-data">([\s\S]*?)<\/script>/)[1]);
    return {content,sidebar,rows, order:Object.values(rows).map(r=>r.id)};
  };
  await image("Red","#f00010");
  await image("Blue","#0033ff");
  const before = await build();
  assert.deepEqual(before.order,["Red","Blue"]);
  skins.New = skin("New");
  await image("New","#22ff22");
  const added = await build(before.rows);
  assert.deepEqual(added.order,["Red","New","Blue"]);
  assert.match(added.sidebar,/class="kc-total"[^>]*>3<\/span>/);
  assert.doesNotMatch(added.sidebar,/wc-quote/);
  assert.doesNotMatch(added.content,/kc-total|class="kc-search"[^>]*placeholder/);
  assert.match(added.sidebar,/class="wc-hero">[\s\S]*id="Glow-Toggle"[^>]*aria-pressed="false"/);
  assert.doesNotMatch(added.content,/\bshowglow\b/);
  assert.match(added.sidebar,/class="wc-language" aria-pressed="false"[^>]*><svg [^>]+>[^<]*<path class="lang-en"/);
  assert.deepEqual(added.rows["pending-New"].colors,["green"]);
  assert.doesNotMatch(added.content,/href="\/ru\/topic\/skin\/pending-/);
  assert.equal((await build(added.rows)).content,added.content);
  await image("New","#fc00aa");
  const changed = await build(added.rows);
  assert.deepEqual(changed.order,["Red","Blue","New"]);
  assert.deepEqual(changed.rows["pending-New"].colors,["pink"]);
});
