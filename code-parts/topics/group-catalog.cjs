"use strict";

const icon = require("./wiki-icons.cjs");
const {renderFrame, catalogFilters, catalogCards, pickerList, grades, offersFor} = require("./weapon-catalog.cjs");
const BATCH = 36;
const deadHand = "sealed-dead-hand-terminal";
const cosmetics = {blue:"Высшего класса", purple:"Примечательный", pink:"Экзотический", red:"Экстраординарный"};
const agentRanks = {blue:"Особый", purple:"Исключительный", pink:"Превосходный", red:"Мастер"};
const effects = {paper:"Бумажная", holo:"Голографическая", foil:"Металлическая", glitter:"С блёстками",
  gold:"Золотая", lenticular:"Лентикулярная", embroidered:"Вышитая"};
const counterTerrorists = new Set(["fbi","gendarmerie-nationale","ksk","nswc-seal","sas","seal-frogman","swat","tacp"]);
const breeds = {Silkie:"Шёлковая", Catalana:"Каталонская", Polish:"Польская хохлатая"};
const styles = {
  "Aqua With Yellow":"Бирюзовая с жёлтым", "Black":"Чёрная", "Black White Head":"Чёрная с белой головой",
  "Black With White Head":"Чёрная с белой головой", "Black With Red Head":"Чёрная с красной головой",
  "Blue":"Синяя", "Blue And Light Orange":"Синяя со светло-оранжевым", "Blue With Red Beard":"Синяя с красной бородкой",
  "Blue Yellow":"Сине-жёлтая", "Brown":"Коричневая", "Brown With Black Wing Tips":"Коричневая с чёрными кончиками крыльев",
  "Dark Orange":"Тёмно-оранжевая", "Green":"Зелёная", "Green With Red Head":"Зелёная с красной головой",
  "Grey":"Серая", "Leopard":"Леопардовая", "Light Blue And Red":"Голубая с красным", "Orange":"Оранжевая",
  "Orange Blue Neck":"Оранжевая с синей шеей", "Orange White Blue":"Оранжево-бело-синяя",
  "Orange With Black Stripes":"Оранжевая с чёрными полосками", "Pink":"Розовая", "Purple":"Фиолетовая",
  "Red":"Красная", "Red Beetle":"Красный жук", "Splash":"Пёстрая", "Tan":"Палевая", "White":"Белая",
  "White Black Head":"Белая с чёрной головой", "White With Black Wing Tips":"Белая с чёрными кончиками крыльев",
  "Yellow And Red":"Жёлто-красная", "Yellow Red Gradient":"Жёлто-красный градиент",
};
const cents = q => q?.price_status === "live" && q.min_price > 0 ? Math.round(q.min_price * 100) : null;

function petLabels(id) {
  const match = id.match(/^(\w+) \((.+)\)$/);
  if (!match) return {name:({"Pet Chick":"Цыплёнок","Chicken Egg":"Яйцо"})[id] || id, en:id, sub:"", subEn:"", kind:"other"};
  const [,kind,style] = match;
  return {name:styles[style] || style, en:style, sub:breeds[kind] || kind, subEn:kind, kind};
}

function stickerLabel(s) {
  const title = s.split(" | ")[1] || s;
  const match = title.match(/ \((Holo|Foil|Gold|Glitter|Lenticular|Embroidered)(?:, [^)]*)?\)$/i);
  return {title, effect:match ? match[1].toLowerCase() : "paper"};
}

function simpleLabels(weapon,skin,market,ru,section) {
  const en = market.split(" | "), local = ru.split(" | ");
  if (section === "agents") {
    const team = counterTerrorists.has(weapon.slice(7)) ? "ct" : "t";
    return {name:local[0],en:en[0],sub:local[1],subEn:en[1],kind:team,
      collection:skin.collection?.replace("FBI Special Agent Ava","Shattered Web Agents").replace(/ Agents$/,"")};
  }
  if (section === "charms") return {name:local.at(-1), en:en.at(-1),sub:"",subEn:""};
  const {title,effect} = stickerLabel(market);
  // Keep the modifier (Ranked, Champion...) visible along with the finish.
  const split = t => effect === "paper" ? [t] : t.replace(/ \(([^()]+)\)$/, "|$1").split("|");
  const [name, finish] = split(local[1] || title);
  const [english,finishEn] = split(title);
  return {name,en:english,sub:finish ? finish[0].toUpperCase()+finish.slice(1) : effects[effect],
    subEn:finishEn || "Paper",effect};
}

function wearableRow(skin,page,ctx,weapon,id) {
  const knife = ctx.knives.has(weapon);
  const {offers,images} = offersFor(skin,page?.float,ctx.prices,knife);
  const normal = Object.values(offers.normal).filter(Number.isFinite);
  const souvenir = Object.values(offers.souvenir || {}).filter(Number.isFinite);
  const [sub,name] = (page?.ru?.name || skin.name).replace(/^★\s*/, "").split(" | ");
  const [subEn,en] = skin.name.split(" | ");
  const colors = (skin.color || []).map(s=>s.toLowerCase());
  const alias = ctx.wearAliases.get(weapon);
  const row = {name:(knife && ctx.short[id]) || name || (id==="Vanilla" ? "Ванилла" : id),
    en:en || id, sub,subEn,offers,images,colors,
    min:normal.length ? Math.min(...normal) : souvenir.length ? Math.min(...souvenir) : null};
  if (!normal.length && souvenir.length) row.defaultEdition = "souvenir";
  if (alias && id==="Rust Coat") {
    row.wearColors = {bs:alias.color.map(c=>c.toLowerCase())};
    row.images.bs = alias.image;
  }
  return row;
}

function buildRows(items,ctx) {
  const {section,index,pages,quotes,pets,wearable} = ctx;
  const result = new Map();
  for (const {weapon,skinId:id,skinData:skin} of items) {
    if (!skin?.image || skin.class==="notexist") continue;
    const slug = index[weapon]?.[id] || "pending-" + weapon + "-" + id;
    const page = pages.get(slug);
    const market = page?.en?.name || skin.name;
    const ru = page?.ru?.name || market;
    const row = {slug,id,weapon,grade:skin.class,market,image:skin.image};
    if (pets) Object.assign(row,petLabels(id));
    else if (wearable) Object.assign(row,wearableRow(skin,page,ctx,weapon,id));
    else Object.assign(row,simpleLabels(weapon,skin,market,ru,section),{min:cents(quotes.get(market))});
    if (!ctx.ru) {
      row.name = row.en;
      row.sub = row.subEn;
    }
    // Two old spellings may refer to a single sticker. Never fold case for player signatures.
    const key = skin["image-slab"]?.match(/\/slab-(\d+)\.webp$/)?.[1] || slug;
    if (result.has(key) && (result.get(key).min || !row.min)) continue;
    result.set(key,row);
  }
  if (!result.size) throw Error("Empty catalog: " + ctx.id);
  return [...result.values()];
}

function filters(rows,ctx) {
  const t = (r,e) => ctx.ru ? r : e;
  const extraFilters = [];
  function add(key,label,all,options,symbol) {
    if (options.length>1) extraFilters.push(ctx.picker(key,label,[["",all],...options],symbol));
  }
  const options = (key,map) => Object.entries(map).filter(([id])=>rows.some(row=>row[key]===id));
  if (ctx.wearable) {
    const models = new Map(rows.map(r=>[r.weapon,r.sub]));
    add("weapon",t("Модель","Model"),t("Все модели","All models"),[...models].sort((a,b)=>a[1].localeCompare(b[1],t("ru","en"))),"layers");
  } else if (ctx.pets) {
    add("kind",t("Порода","Breed"),t("Все породы","All breeds"),options("kind",t({...breeds,other:"Яйцо и цыплёнок"},{Silkie:"Silkie",Catalana:"Catalana",Polish:"Polish",other:"Egg and chick"})),"layers");
  } else if (ctx.section==="agents") {
    add("kind",t("Сторона","Side"),t("Обе стороны","Both sides"),[["ct",t("Спецназ","Counter-Terrorists")],["t",t("Террористы","Terrorists")]],"people");
    add("collection",t("Операция","Operation"),t("Все операции","All operations"),[...new Set(rows.map(r=>r.collection).filter(Boolean))].map(k=>[k,k]),"layers");
  } else {
    add("effect",t("Эффект","Finish"),t("Все эффекты","All finishes"),options("effect",ctx.ru ? effects : Object.fromEntries(Object.keys(effects).map(key=>[key,key[0].toUpperCase()+key.slice(1)]))),"sticker");
    if (rows.some(r=>/\b(Ranked|Champion)\)/.test(r.market))) {
      for (const row of rows) row.kind = row.market.match(/\b(Ranked|Champion)\)/)?.[1] || "regular";
      add("kind",t("Серия","Series"),t("Все серии","All series"),options("kind",t({regular:"Стандартная",Ranked:"Итоговая",Champion:"Чемпионская"},
        {regular:"Standard",Ranked:"Ranked",Champion:"Champion"})),"layers");
    }
  }
  return catalogFilters(rows,{...ctx,extraFilters});
}

// Four most expensive finishes by their current starting prices, independent of the filters.
function switchCard(rows,label,href,esc) {
  const best = rows.slice().sort((a,b)=>(b.min||0)-(a.min||0)).slice(0,4);
  return `<a class="kc-card wc-pool" href="${esc(href)}" aria-label="${label} · ${rows.length}">
    <span class="wc-four">${best.map(row=>`<img src="${esc(row.image)}" alt="${esc(row.market)}" draggable="false" decoding="async">`).join("")}</span>
    <strong>${label}${icon("arrow",14)}</strong>
    <span>${icon("layers",13)}${rows.length}</span>
  </a>`;
}

function serialize(rows) {
  return Object.fromEntries(rows.map(({slug,...row})=>[slug,row]));
}

function renderGroup(ctx) {
  const {id,section,items,alternate,container,esc,usd,info,ru = true} = ctx;
  const t = (r,e) => ru ? r : e;
  const prefix = ru ? "/ru" : "";
  const pets = section==="pets", agents = section==="agents";
  const wearable = section==="collections" || section==="cases";
  const labels = agents ? t(agentRanks,{blue:"Distinguished",purple:"Exceptional",pink:"Superior",red:"Master"})
    : wearable ? {} : t(cosmetics,{blue:"High Grade",purple:"Remarkable",pink:"Exotic",red:"Extraordinary"});
  const options = {...ctx,ru,wearable,pets,labels,group:true,category:ctx.gloves ? "Gloves" : section};
  const rows = buildRows(items,options);
  const controls = filters(rows,options);
  const data = serialize(rows);
  const root = prefix + "/topic/cases/" + deadHand + ".html";
  let feature = "", extra = "";
  if (alternate.length) {
    const gloves = alternate[0].weapon.includes("gloves") || alternate[0].weapon==="hand-wraps";
    const alt = {...options,category:gloves ? "Gloves" : "Knives"};
    const other = buildRows(alternate,alt).sort((a,b)=>(b.min||0)-(a.min||0));
    const label = ctx.gloves ? t("Скины","Skins") : gloves ? t("Перчатки","Gloves") : t("Ножи","Knives");
    if (id.startsWith(deadHand)) {
      feature = switchCard(other,label,ctx.gloves ? root : root.replace(".html","-gloves.html"),esc);
    } else {
      feature = switchCard(other,label,"?pool=rare",esc);
      // A template keeps the alternate toolbar and images inert on the regular listing.
      extra += `
    <template id="wc-rare" data-category="${alt.category}">
      ${pickerList(filters(other,alt))}
      ${switchCard(rows,t("Скины","Skins"),prefix+"/topic/cases/"+id+".html",esc)}
      ${catalogCards(other.slice(0,BATCH),alt)}
      <script type="application/json" id="wc-rare-data">${JSON.stringify(serialize(other)).replace(/</g,"\\u003c")}</script>
    </template>
    <script>
      // Choose the correct pool before the deferred catalog and image handlers run.
      (() => {
        const root = document.currentScript.parentElement;
        const alternate = root.querySelector("#wc-rare");
        if (new URLSearchParams(location.search).get("pool") === "rare") {
          const view = alternate.content;
          root.dataset.group = alternate.dataset.category;
          root.querySelector(".wc-pickers").replaceWith(view.querySelector(".wc-pickers"));
          const payload = view.querySelector("#wc-rare-data");
          payload.id = "kc-data";
          root.querySelector("#kc-data").replaceWith(payload);
          root.querySelector(".kc-grid").replaceChildren(view);
          document.querySelector(".wc-count .kc-total").textContent = "${other.length}";
        }
        alternate.remove();
      })();
    </script>`;
    }
  }
  const large = rows.length > BATCH || alternate.length > BATCH;
  if (large) extra += `
    <button class="wc-more" type="button" hidden data-step-size="${BATCH}">${t("Показать ещё","Show more")} <span></span>${icon("down",14)}</button>`;
  if (rows.length>BATCH) {
    const links = rows.slice(BATCH).filter(r=>ctx.pages.has(r.slug)).map(r=>
      `<a href="${prefix}/topic/skin/${esc(r.slug)}.html">${esc(r.market)}</a>`);
    extra += `<noscript><div class="wc-index">${links.join(" ")}</div></noscript>`;
  }

  let quote = "";
  if (container) {
    const price = cents(ctx.quotes.get(container.name));
    const label = section==="cases" ? t("Цена кейса","Case price") : t("Цена капсулы","Capsule price");
    quote = `<a class="wc-quote" href="${prefix}/topic/skin/${esc(container.slug)}.html" title="${label} · ${esc(container.name)}" aria-label="${label}${price ? t(" от "," from ")+usd(price,ru) : ""}">
      ${price ? `<small>${t("от","from")}</small> ${usd(price,ru)}` : t("Цены","Prices")}${icon("open",13)}</a>`;
  }
  return renderFrame({...options,model:info.title,localModel:ru && info.local || info.title,base:info.img,type:info.type,
    total:rows.length,quote,controls,cards:catalogCards(rows.slice(0,BATCH),options),data,feature,extra});
}

module.exports = {renderGroup};
