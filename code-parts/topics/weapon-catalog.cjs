"use strict";

const path = require("node:path");
const fs = require("node:fs/promises");
const {createHash} = require("node:crypto");
const icon = require("./wiki-icons.cjs");
const palette = require("./wiki-colors.cjs");
const {wears, inventoryImage} = require("./skins-data/pages/skin-wear.cjs");
const types = {
  Knives: "Нож", Gloves: "Перчатки", Pistols: "Пистолет", SMGs: "Пистолет-пулемёт",
  Shotguns: "Дробовик", Machineguns: "Пулемёт", Rifles: "Штурмовая винтовка", "Sniper Rifles": "Снайперская винтовка",
};

const englishTypes = {
  Knives:"Knife", Gloves:"Gloves", Pistols:"Pistol", SMGs:"Submachine Gun", Shotguns:"Shotgun",
  Machineguns:"Machine Gun", Rifles:"Assault Rifle", "Sniper Rifles":"Sniper Rifle",
};

// Shared by the static build and the price workflow. Only weapon groups have finish grids.
function weaponModels(groups = require("./topics-nav-items.json"), ru = true) {
  return groups.filter(group => Object.hasOwn(types, group.name)).flatMap(group =>
    group.items.map(({link, name, image}) => {
      const weapon = link.split("/").pop();
      const type = weapon === "zeus-x27" ? (ru ? "Электрошокер" : "Taser")
        : weapon === "r8-revolver" ? (ru ? "Револьвер" : "Revolver")
        : (ru ? types : englishTypes)[group.name];
      return {url:(ru ? "/ru" : "") + link, ru, weapon, model:name, base:image, type, category:group.name};
    }));
}

const codes = ["fn","mw","ft","ww","bs"];
const boundaries = [0,.07,.15,.38,.45,1];
const englishGrades = {
  white:"Consumer Grade", lblue:"Industrial Grade", blue:"Mil-Spec Grade", purple:"Restricted",
  pink:"Classified", red:"Covert", gold:"Contraband",
};
const grades = {
  white: ["Ширпотреб","#b0c3d9"], lblue: ["Промышленное","#5e98d9"],
  blue: ["Армейское","#4b69ff"], purple: ["Запрещённое","#8847ff"],
  pink: ["Засекреченное","#d32ce6"], red: ["Тайное","#eb4b4b"],
  gold: ["Контрабанда","#e4ae39"],
};
const hues = {red:0, orange:25, golden:42, yellow:54, green:116, cyan:178, blue:220, purple:275, pink:323};
const distance = (a,b) => Math.min(Math.abs(a-b), 360-Math.abs(a-b));

// Count chromatic pixels, not the transparent background or the dark metal of the rifle.
// A circular histogram keeps warm reds on either side of 0 degrees together.
function measureTone(pixels) {
  const bins = Array(72).fill(0);
  let count = 0, light = 0, saturation = 0;
  for (let i=0; i<pixels.length; i+=4) {
    if (pixels[i+3] < 160) continue;
    const r=pixels[i], g=pixels[i+1], b=pixels[i+2];
    const max=Math.max(r,g,b), min=Math.min(r,g,b), chroma=max-min;
    count++;
    light += .21*r + .72*g + .07*b;
    if (chroma < 18) continue;
    const h = max === r ? (g-b)/chroma : max === g ? (b-r)/chroma+2 : (r-g)/chroma+4;
    const weight = chroma * chroma;
    bins[(Math.round(h * 12) + 72) % 72] += weight;
    saturation += weight;
  }
  const scores = bins.map((v,i) => 3*v + 2*(bins[(i+71)%72]+bins[(i+1)%72]) + bins[(i+70)%72]+bins[(i+2)%72]);
  const peak = scores.indexOf(Math.max(...scores));
  return {h:peak*5, c:Math.round(Math.sqrt(saturation/(count || 1))), l:Math.round(light/(count || 1))};
}

// Cache per asset in the generated page. Price-only builds don't need an image decoder.
async function toneOf(root, src, previous) {
  const bytes = await fs.readFile(path.join(root, src));
  const signature = createHash("sha256").update(bytes).digest("hex").slice(0,16);
  if (previous?.signature === signature) return previous;
  let sharp;
  try { sharp = require("sharp"); }
  catch (error) {
    if (error.code !== "MODULE_NOT_FOUND") throw error;
    return null; // A new image on a price runner can still be grouped by its tags.
  }
  const pixels = await sharp(bytes).resize(144,108,{fit:"contain",background:"#0000"}).ensureAlpha().raw().toBuffer();
  return {signature,...measureTone(pixels)};
}

function spectrum(tags, tone) {
  const {h,c,l} = tone || {h:0,c:0,l:75};
  const colors = tags.map(tag => tag.toLowerCase()).filter(key => palette.some(([id]) => id === key));
  if (!colors.length && tone) {
    const nearest = Object.keys(hues).sort((a,b) => distance(h,hues[a])-distance(h,hues[b]))[0];
    colors.push(c < 14 ? (l < 56 ? "black" : l > 108 ? "white" : "gray")
      : h >= 15 && h < 45 && c < 45 && l < 95 ? "brown" : nearest);
  }
  const chromatic = colors.filter(id => id in hues);
  const closest = chromatic.slice().sort((a,b) => distance(h,hues[a])-distance(h,hues[b]))[0];
  // Wood, gold trim and other bright details can lie outside every tagged color.
  const primary = closest && distance(h,hues[closest]) <= 35 ? closest : chromatic[0];
  // Split the color wheel before red. Browns and neutrals form a second, light-to-dark run.
  const key = primary ? hues[primary] : colors.includes("brown") ? 365 : 400;
  const offset = primary ? Math.max(-35, Math.min(35, (h - key + 540) % 360 - 180)) : 0;
  return {colors, rank:key * 10000 + offset * 100 - l};
}

function offersFor(skin, limits, prices, knife = false) {
  const images = {}, offers = {normal:{}};
  const [low,high] = limits || [0,1];
  // Vanilla knives trade under the model name with no wear suffix.
  const vanilla = knife && !skin.name.includes(" | ");
  const variants = vanilla ? [["", ""]] : [...wears.keys()].flatMap((wear,i) =>
    low < boundaries[i+1] && high > boundaries[i] ? [[codes[i], " (" + wear + ")"]] : []);
  for (const [code,suffix] of variants) {
    const name = skin.name + suffix;
    if (code) images[code] = inventoryImage(skin, name);
    for (const [edition,prefix] of [["normal",""],["stattrak","stattrak "],["souvenir","souvenir "]]) {
      if (edition === "souvenir" && !skin.souvenir) continue;
      const quote = prices.get(prefix + name.toLowerCase());
      if (edition === "stattrak" && !knife && !quote) continue;
      const live = quote?.price_status === "live" && Number.isFinite(quote.min_price) && quote.min_price > 0;
      (offers[edition] ??= {})[code] = live ? Math.round(quote.min_price * 100) : null;
    }
  }
  return {images, offers};
}

// A separately tagged wear (e.g. Rust Coat BS) is a view of one finish.
function finishEntries(skins, index) {
  const entries = [], aliases = new Map();
  for (const [id,skin] of Object.entries(skins)) {
    if (skin.aggregate || skin.class === "notexist") continue;
    const match = id.match(/^(.+) (FN|MW|FT|WW|BS)$/);
    if (match && index[id] && index[id] === index[match[1]]) {
      const byWear = aliases.get(match[1]) || {};
      byWear[match[2].toLowerCase()] = skin;
      aliases.set(match[1], byWear);
    } else entries.push([id,skin]);
  }
  return {entries, aliases};
}

async function renderWeapon({root, ru = true, weapon, model, base, type, category, skins, index, pages, prices, previous, picker, usd, esc, short}) {
  const knife = category === "Knives";
  const {entries, aliases} = finishEntries(skins, index);
  const rows = (await Promise.all(entries.map(async ([id, skin]) => {
    const page = pages.get(index[id]);
    const slug = page?.slug || "pending-" + id;
    if (!skin.image || !skin.name || !grades[skin.class])
      throw Error("Incomplete weapon entry: " + weapon + " / " + id);
    let tone;
    try {
      tone = await toneOf(root, skin.image, previous[slug]?.tone);
    } catch (error) {
      // Some future releases are listed before either their image or price page exists.
      if (error.code === "ENOENT" && !page) return null;
      throw error;
    }
    const {colors,rank} = spectrum(skin.color || [],tone);
    const {images,offers} = offersFor(skin,page?.float,prices,knife);
    const wearColors = {};
    for (const [code,alias] of Object.entries(aliases.get(id) || {})) {
      wearColors[code] = (alias.color || []).map(c => c.toLowerCase());
      images[code] = alias.image;
    }
    const locale = ru ? page?.ru : page?.en;
    const name = ru ? (knife && short[id]) || (locale?.name || skin.name).split(" | ").pop()
      .replace(/ (?:Phase|Фаза) /, " · фаза ") : id === "Vanilla" ? id : skin.name.split(" | ").pop();
    const source = locale?.caseName || locale?.collectionName || skin.case || skin.collection || "";
    const cents = Object.values(offers.normal).filter(Number.isFinite);
    // Souvenir-only drops such as Lab Rats have no ordinary market listing.
    const souvenir = Object.values(offers.souvenir || {}).filter(Number.isFinite);
    const souvenirOnly = !cents.length && souvenir.length > 0;
    const min = cents.length ? Math.min(...cents) : souvenirOnly ? Math.min(...souvenir) : null;
    return {slug,id,name,source,min,grade:skin.class,image:skin.image,market:skin.name,
      group:skin.case || skin.collection || "",colors,rank,tone,images,offers,
      ...(souvenirOnly ? {defaultEdition:"souvenir"} : {}),
      ...(aliases.has(id) ? {wearColors} : {})};
  }))).filter(Boolean);
  if (!rows.length) throw Error("No usable skins for " + weapon);
  rows.sort((a,b) => a.rank-b.rank || a.slug.localeCompare(b.slug,"en"));
  const data = Object.fromEntries(rows.map(({slug,rank,min,...row}) => [slug,row]));
  const total = rows.length;
  const sample = rows.find(row => pages.has(row.slug));
  const localModel = ru && pages.get(sample?.slug)?.ru?.name?.replace(/^★\s*/, "").split(" | ")[0] || model;
  const opts = {ru,esc,usd,picker,weapon,model,base,category,type,pages,localModel};
  return renderFrame({...opts,total,data,controls:catalogFilters(rows,opts),cards:catalogCards(rows,opts)});
}

function catalogFilters(rows,{ru = true, category, picker, group, pets, wearable = true, labels = {}, extraFilters = []}) {
  const t = (r,e) => ru ? r : e;
  const knife = category === "Knives";
  const colors = palette.filter(([id]) => rows.some(r =>
    r.colors?.includes(id) || Object.values(r.wearColors || {}).some(tags => tags.includes(id))));
  const rarity = Object.entries(grades)
    .filter(([id]) => rows.some(row => row.grade === id))
    .map(([id,[label,tint]]) => [id,labels[id] || t(label,englishGrades[id]),tint]);
  const sort = [["",group ? t("По умолчанию","Default") : t("По цвету","By color")]];
  if (!pets) sort.push(["asc",t("Сначала дешевле","Lowest price")],["desc",t("Сначала дороже","Highest price")]);
  if (rarity.length > 1) sort.push(["rare",t("Сначала редкие","Rarest first")],["common",t("Сначала обычные","Most common first")]);
  sort.push(["name",t("По названию","Name")]);
  const wearNames = ru ? ["Прямо с завода", "Немного поношенное", "После полевых испытаний", "Поношенное", "Закалённое в боях"] : [...wears.keys()];
  const wear = [["",t("Любой износ","Any wear")], ...codes.map((code,i)=>[code,code.toUpperCase()+" · "+wearNames[i]])];
  const edition = [["",rows.some(row => row.defaultEdition) ? t("Основная","Default") : t("Обычная","Normal")]];
  if (rows.some(row => row.offers?.stattrak)) edition.push(["stattrak","StatTrak™"]);
  if (rows.some(row => row.offers?.souvenir)) edition.push(["souvenir",t("Сувенирная","Souvenir")]);
  const limits = knife || category === "Gloves" ? [50,100,150,250,500,1000,2500,5000] :
    !wearable ? [.1,.5,1,2,5,10,25,50,100,250,500] : [1,5,10,25,50,100,250,500,1000];
  const budgets = [["",t("Любая цена","Any price")], ...limits.map(n=>[n,ru ? "До $"+String(n).replace(".",",") : "Up to $"+n])];
  return [
    picker("sort",t("Сортировка","Sort by"),sort,"sort"),
    !pets && picker("max",t("Максимальная цена","Maximum price"),budgets,"price"),
    rarity.length > 1 && picker("grade",t("Редкость","Rarity"),[["",t("Все редкости","All rarities")],...rarity],"gem",true),
    ...extraFilters,
    edition.length > 1 && picker("edition",t("Версия","Version"),edition,"layers"),
    wearable && picker("wear",t("Износ","Wear"),wear,"gauge"),
    colors.length && picker("color",t("Цвет скина","Skin color"),[["",t("Все цвета","All colors")],...colors.map(([key,label,tint]) =>
      [key,t(label,key === "golden" ? "Gold" : key[0].toUpperCase()+key.slice(1)),tint])],"palette"),
  ].filter(Boolean);
}

function catalogCards(rows,{ru = true,weapon,usd,esc,pages,pets,labels = {},group,similar = false,container = false}) {
  const inspect = ru ? "Осмотреть" : "Inspect";
  const from = (n,souvenir) => n ? `<small>${souvenir ? (ru ? "Сув. от" : "Souvenir from") : (ru ? "от" : "from")}</small> ${usd(n,ru)}` : "—";
  return rows.map((row,i) => {
    const {slug,name,market,image,min,id,grade} = row;
    const [label,tint] = grades[grade];
    const rarity = labels[grade] || (ru ? label : englishGrades[grade]);
    const english = row.en || (id === "Vanilla" ? "Vanilla" : market.split(" | ").pop());
    const caption = `<strong>${esc(name)}</strong>`;
    const alternate = similar && !ru ? "" : ` data-en="${esc(english)}"`;
    const attrs = `class="wc-name"${alternate} title="${esc(row.title || market)}"`;
    const link = pets ? `<span ${attrs}>${caption}</span>` : pages.has(slug)
      ? `<a ${attrs} href="${ru ? "/ru" : ""}/topic/skin/${esc(slug)}${group || similar || !ru ? ".html" : ""}${row.defaultEdition ? "#souvenir" : ""}">${caption}</a>`
      : `<button type="button" ${attrs}>${caption}</button>`;
    return `<article class="kc-card wc-skin" data-slug="${esc(slug)}" data-rarity="${grade}" style="--grade:${tint}" weapon="${esc(row.weapon || weapon)}" skin-id="${esc(id)}">
      <div class="kc-art"><img alt="${esc(market)}" src="${esc(image)}" draggable="false" decoding="async"${similar || i>=18?' loading="lazy"':""}></div>
      ${link}
      ${group ? `<div class="wc-meta"><span class="wc-sub" data-en="${esc(row.subEn)}">${esc(row.sub)}</span>` : ""}${pets ? "" : `<span class="kc-price">${from(min,row.defaultEdition)}</span>`}${group ? "</div>" : ""}
      ${pets || container ? "" : `<span class="wc-grade" title="${rarity}" aria-label="${rarity}"></span>
      `}${pets ? "" : `<button type="button" class="wc-inspect" title="${inspect}" aria-label="${inspect} ${esc(name)}">${similar ? '<svg class="wh-icon" width="14" height="14" aria-hidden="true"><use href="#rd-expand"/></svg>' : icon("expand",14)}</button>`}
    </article>`;
  }).join("\n");
}

function pickerList(controls) {
  return `<div class="wc-pickers" data-count="${controls.length}">
        ${controls.join("\n        ")}
      </div>`;
}

function catalogOptions(ru, pets = false, container = false) {
  const t = (r,e) => ru ? r : e;
  return pets && !ru ? "" : `      <div class="wc-options" role="group" aria-label="${t("Отображение карточек","Display options")}">
        ${pets ? "" : `${container ? "" : `<button type="button" id="Rarity-Toggle" aria-pressed="true" aria-label="${t("Показывать метку редкости","Show rarity")}" title="${t("Показывать метку редкости","Show rarity")}">${icon("gem",16)}</button>`}
        <button type="button" id="Price-Toggle" aria-pressed="true" aria-label="${t("Показывать цены","Show prices")}" title="${t("Показывать цены","Show prices")}">${icon("price",16)}</button>
        ${container ? "" : `<button type="button" id="Glow-Toggle" aria-pressed="false" aria-label="${t("Постоянная подсветка и блик","Always show glow and shine")}" title="${t("Постоянная подсветка и блик","Always show glow and shine")}">${icon("sparkles",16)}</button>`}`}
${ru ? `        <button type="button" class="wc-language" aria-pressed="false" aria-label="Английские названия скинов" title="Показать названия на английском">${icon("language",19)}</button>
` : ""}        <script>
          // Apply stored choices before the browser reaches the first card.
          (() => {
            const bar = document.currentScript.parentElement;
            try {
${ru ? `              if (localStorage.getItem("weaponCatalog.nameLanguage") === "en") {
                document.documentElement.classList.add("wc-pre-en");
                bar.querySelector(".wc-language").setAttribute("aria-pressed","true");
              }
` : ""}              const state = JSON.parse(localStorage.getItem("SkinsToggleState")) || {};
              for (const [id,key] of ${pets ? "[]" : container ? '[["Price","showprice"]]' : '[["Price","showprice"],["Rarity","showrarity"],["Glow","showglow"]]'}) {
                if (typeof state[key] === "boolean")
                  bar.querySelector("#" + id + "-Toggle").setAttribute("aria-pressed",String(state[key]));
              }
            } catch { /* Use the static defaults when storage is unavailable. */ }
          })();
        </script>
      </div>
`;
}

function renderFrame({ru = true,esc,base,model,localModel,category,type,total,controls,cards,data,
  group = false, pets = false, quote = "", feature = "", extra = ""}) {
  const t = (r,e) => ru ? r : e;
  const options = catalogOptions(ru, pets);
  const sidebar = `<div class="wc-side${group ? " wc-group-side" : ""}">
    <div class="wc-hero">
      <img src="${esc(base)}" alt="${esc(model)}" draggable="false">
${options}    </div>
    <div class="wc-summary" data-group="${esc(category || "Rifles")}">
      <strong data-en="${esc(model)}"><span>${esc(localModel)}</span></strong>
      <span class="wc-type">${esc(type || t(types.Rifles,englishTypes.Rifles))}</span>${quote}
      <span class="wc-count" title="${group ? t("Количество предметов","Item count") : t("Количество скинов","Skin count")}">${icon("layers",16)}<span class="kc-total" role="status" aria-label="${group ? t("Предметов в каталоге","Items in catalog") : t("Скинов в каталоге","Skins in catalog")}">${total}</span></span>
    </div>
  </div>`;
  const content = `<section class="kc kc-weapon${group ? " wc-group" : ""} showprice showrarity" data-group="${esc(category || "Rifles")}" aria-labelledby="kc-heading">
    <script>
      // Deferred handlers take over these same classes after parsing.
      for (const id of ${pets ? "[]" : '["Price","Rarity","Glow"]'}) {
        const button = document.getElementById(id + "-Toggle");
        document.currentScript.parentElement.classList.toggle("show" + id.toLowerCase(), button.getAttribute("aria-pressed") === "true");
      }
    </script>
    <h2 class="kc-label" id="kc-heading">${group ? esc(localModel) : t("Скины " + esc(model),esc(model) + " Skins")}</h2>
    <div class="wc-controls">
      <div class="wc-start">
        <label class="wc-search">${icon("search")}<input type="search" class="kc-search" autocomplete="off" aria-label="${group ? t("Поиск по названию предмета","Search items by name") : t("Поиск по названию скина, кейса или коллекции","Search by skin, case or collection")}"></label>
        <button type="button" class="kc-reset" disabled title="${t("Сбросить фильтры","Reset filters")}" aria-label="${t("Сбросить фильтры","Reset filters")}">${icon("reset")}</button>
      </div>
      ${pickerList(controls)}
      <div class="wc-density" role="group" aria-label="${t("Карточек в ряду","Cards per row")}">
        <button type="button" data-step="-1" aria-label="${t("Меньше карточек в ряду","Fewer cards per row")}" title="${t("Меньше карточек в ряду","Fewer cards per row")}" disabled></button>
        <button type="button" data-step="0" aria-label="${t("Автоматически подбирать число карточек в ряду","Fit cards to the available width")}" title="${t("Автоматический размер","Auto size")}">${icon("grid")}</button>
        <button type="button" data-step="1" aria-label="${t("Больше карточек в ряду","More cards per row")}" title="${t("Больше карточек в ряду","More cards per row")}"></button>
      </div>
    </div>
    <div class="box-skins solo">
      <div class="kc-grid" data-box-id="weapon-catalog">
        ${feature}${cards}
      </div>
    </div>
    <div class="kc-empty" hidden><strong>${group ? t("Нет предметов с такими параметрами","No matching items") : t("Нет скинов с такими параметрами","No matching skins")}</strong><button type="button" data-reset>${t("Сбросить фильтры","Reset filters")}</button></div>
    <script type="application/json" id="kc-data">${JSON.stringify(data).replace(/</g,"\\u003c")}</script>${extra}
  </section>
  <script defer src="/code-parts/topics/item-catalog.js"></script>`;
  return {sidebar,content};
}

module.exports = {renderFrame, catalogOptions, catalogFilters, catalogCards, pickerList, grades, renderWeapon, weaponModels, measureTone, spectrum, offersFor};
