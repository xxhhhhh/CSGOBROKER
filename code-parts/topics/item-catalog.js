// Static model links stay usable without JavaScript. Switching finish compares
// the same variant on each available model and links to the specific skin.
(() => {
  const root = document.querySelector(".kc");
  if (!root) return;
  const related = root.closest("#rd-similar");
  const grid = related ? root : root.querySelector(".kc-grid");
  const weaponPage = root.classList.contains("kc-weapon");
  const input = (root.closest(".topic-boxes-holder") || root).querySelector(".kc-search");
  const ru = document.documentElement.lang === "ru";
  const palette = root.classList.contains("kc-shades");
  const masked = weaponPage || palette || root.querySelector('[data-kc="finish"]') !== null;
  const motion = catalogMotion();
  if (weaponPage) bindInspect();
  if (related) return initRelated(related);
  if (palette) return initColorDirectory();
  const directory = root.classList.contains("kc-directory");
  const data = directory ? null : JSON.parse(root.querySelector("#kc-data").textContent);
  const fields = [...root.querySelectorAll("select[data-kc]")];
  const { finish, sort, max, color, kind, weapon, year, grade, effect, collection } = Object.fromEntries(fields.map(el => [el.dataset.kc, el]));
  const tiles = [...root.querySelectorAll("[data-finish]")];
  const clear = root.querySelector(".kc-clear");
  const switchView = root.querySelector(".kc-switch");
  const resetFilters = root.querySelector(".kc-reset");
  const heading = root.querySelector(".kc-label");
  const modelHeading = heading.textContent;
  const firearm = root.classList.contains("kc-firearms");
  const pages = root.querySelector(".kc-pages");
  const numbers = pages?.querySelector(".kc-numbers");
  const isSetCatalog = root.classList.contains("kc-sets");
  const accessories = root.classList.contains("kc-accessories");
  const capsuleList = root.classList.contains("kc-capsules");
  const allLabel = switchView?.querySelector("span")?.textContent;
  const skinPath = (ru ? "/ru" : "") + "/topic/skin/";
  const priceLabel = ru ? "Минимальная цена · " : "Lowest price · ";
  const pageSize = isSetCatalog ? 12 : 20;
  let page = 1, showSkins = false, skinRows;
  let skinCards = new Map();
  const total = weaponPage ? document.querySelector(".wc-count .kc-total") : root.querySelector(".kc-total");
  const empty = root.querySelector(".kc-empty");
  const normalize = s => s.toLowerCase().replace(/ё/g,"е").replace(/[öā]/g, ch => ch === "ö" ? "o" : "a")
    .replace("карамбит","керамбит").replace(/[^\p{L}\d]/gu, "");
  const usd = new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
  const aliases = { "AK-47":"АК-47", "AWP":"АВП", "M4A1-S":"М4А1-С", "M4A4":"М4А4", "Glock-18":"Глок-18", "Desert Eagle":"Дигл" };
  const sets = isSetCatalog ? [...grid.children].map(accessories ? readAccessories : readSet) : null;
  const models = weaponPage || sets || directory ? [] : [...grid.children].map(card => {
    const image = card.querySelector("img");
    const name = card.querySelector("strong").textContent;
    const alias = card.dataset.alias || card.querySelector(".kc-en")?.textContent || "";
    const price = card.querySelector(".kc-price");
    return {
      card, name, alias, image, price, variants: data[card.dataset.model],
      original: { src:image.getAttribute("src"), href:card.getAttribute("href"),
        cents:Number(card.dataset.cents) || null, title:price.title },
    };
  });

  // A single visible listbox per picker. Keep the select as the source for
  // option labels, initial state and history, outside the pointer/tab order.
  let opened;
  const pickers = fields.map(createPicker);

  function createPicker(field) {
    const box = field.parentElement;
    const trigger = box.querySelector(".kc-trigger");
    const current = box.querySelector(".kc-current");
    const list = box.querySelector(".kc-list");
    const items = Array.from(field.options, (option, i) => {
      const row = document.createElement("div");
      row.id = list.id + "-" + i;
      row.setAttribute("role", "option");
      row.textContent = option.textContent;
      if (option.dataset.tint) {
        row.classList.add("kc-tint");
        row.style.setProperty("--tint", option.dataset.tint);
      }
      list.append(row);
      return row;
    });
    let cursor = 0;
    let buffer = "", typedAt = 0;
    const picker = { box, close, sync, place };

    // Model-only sort options come last so keyboard navigation can skip them.
    const modelSorts = directory ? ["asc", "desc"] : ["count"];
    const modelOptions = field === sort ? items.filter((_, i) => modelSorts.includes(field.options[i].value)) : [];
    const lastIndex = () => items.length - 1 - (modelOptions[0]?.hidden ? modelOptions.length : 0);
    function sync() {
      for (const option of modelOptions) {
        option.hidden = directory ? !grid.hidden : root.classList.contains("kc-skins");
      }
      if (field.multiple) {
        const chosen = Array.from(field.selectedOptions);
        const first = chosen[0];
        const tint = chosen.length === 1 && first.dataset.tint;
        current.textContent = chosen.length > 1 ? field.getAttribute("aria-label") + " · " + chosen.length
          : (first || field.options[0]).textContent;
        current.classList.toggle("kc-tint", !!tint);
        current.style.setProperty("--tint", tint || "");
        trigger.title = chosen.map(option => option.textContent).join(", ");
        box.classList.toggle("kc-active", !!first);
        items.forEach((row,i) => row.setAttribute("aria-selected", String(i ? field.options[i].selected : !first)));
        return;
      }
      const selected = field.selectedIndex;
      if (items[selected].getAttribute("aria-selected") === "true") return;
      const label = items[selected].textContent;
      current.textContent = label;
      if (weaponPage && field.value) {
        // Keep the full descriptions in the dropdown, including the five wear names.
        if (field.dataset.kc === "wear") current.textContent = field.value.toUpperCase();
        if (field === sort) current.textContent = (ru ? {
          asc:"Цена ↑", desc:"Цена ↓", rare:"Редкость ↓", common:"Редкость ↑", name:"А – Я",
        } : {
          asc:"Price ↑", desc:"Price ↓", rare:"Rarity ↓", common:"Rarity ↑", name:"A – Z",
        })[field.value] || label;
        trigger.title = label;
      } else if (weaponPage) trigger.removeAttribute("title");
      if (field === color || field === grade) {
        const tint = field.selectedOptions[0].dataset.tint;
        current.classList.toggle("kc-tint", !!tint);
        current.style.setProperty("--tint", tint || "");
      }
      box.classList.toggle("kc-active", !!field.value);
      items.forEach((row, i) => row.setAttribute("aria-selected", String(i === selected)));
    }

    function place() {
      const rect = trigger.getBoundingClientRect();
      const gap = 7;
      const below = window.innerHeight - rect.bottom - 2 * gap;
      // Leave space for the fixed header and its wrapping page title.
      const top = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom || 0,
        document.getElementById("PageTitle")?.getBoundingClientRect().bottom || 0,
        weaponPage ? document.querySelector(".category-selector")?.getBoundingClientRect().bottom || 0 : 0);
      const above = rect.top - top - 2 * gap;
      const up = below < Math.min(list.scrollHeight, 320) && above > below;
      list.classList.toggle("kc-up", up);
      list.style.maxHeight = Math.min(320, up ? above : below) + "px";
      const limit = document.documentElement.clientWidth - list.offsetWidth - gap;
      const left = Math.max(gap, Math.min(rect.right - list.offsetWidth, limit));
      list.style.left = (left - box.getBoundingClientRect().left) + "px";
    }

    function point(index) {
      items[cursor].classList.remove("kc-point");
      cursor = Math.max(0, Math.min(index, lastIndex()));
      const row = items[cursor];
      row.classList.add("kc-point");
      trigger.setAttribute("aria-activedescendant", row.id);
      if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop - 5;
      if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight + 5;
    }

    function open() {
      if (opened === picker) return;
      opened?.close();
      opened = picker;
      trigger.setAttribute("aria-expanded", "true");
      list.hidden = false;
      place();
      point(field.selectedIndex);
    }

    function close() {
      if (opened !== picker) return;
      opened = null;
      buffer = "";
      trigger.removeAttribute("aria-activedescendant");
      trigger.setAttribute("aria-expanded", "false");
      list.hidden = true;
    }

    function commit(index) {
      if (field.multiple && index > 0) {
        field.options[index].selected = !field.options[index].selected;
        point(index);
      } else {
        close();
        field.selectedIndex = field.multiple ? -1 : index;
      }
      field.dispatchEvent(new Event("change"));
      trigger.focus({preventScroll: true});
    }

    trigger.addEventListener("click", () => opened === picker ? close() : open());
    list.addEventListener("click", e => {
      const index = items.indexOf(e.target);
      if (index >= 0) commit(index);
    });
    trigger.addEventListener("keydown", e => {
      if (e.key === "Tab") return close();
      if (e.key === "Escape" && opened === picker) {
        e.preventDefault();
        e.stopPropagation();
        return close();
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        return opened === picker ? commit(cursor) : open();
      }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        e.preventDefault();
        open();
        if (e.key === "Home" || e.key === "End") point(e.key === "Home" ? 0 : lastIndex());
        else point(cursor + (e.key === "ArrowDown" ? 1 : -1));
      } else if (e.key.length === 1 && normalize(e.key)) {
        e.preventDefault();
        open();
        buffer = (e.timeStamp - typedAt < 700 ? buffer : "") + normalize(e.key);
        typedAt = e.timeStamp;
        const i = items.findIndex(row => !row.hidden && normalize(row.textContent).startsWith(buffer));
        if (i !== -1) point(i);
      }
    });
    return picker;
  }

  const outside = event => {
    if (opened && !opened.box.contains(event.target)) opened.close();
  };
  document.addEventListener("pointerdown", outside, true);
  document.addEventListener("focusin", outside);
  window.addEventListener("resize", () => opened?.place());

  if (directory) return initDirectory();
  if (weaponPage) return initWeapon();

  // Geometry is captured before and after the synchronous filter/render pass.
  // Animations never delay the new links, counts, pagination or history.
  function catalogMotion() {
    if (!root.animate) return {update: render => render(), stop() {}};
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    const transitions = new Set();
    let frame, hovered;

    function clearDrift() {
      cancelAnimationFrame(frame);
      if (!hovered) return;
      hovered.style.removeProperty("--drift-x");
      hovered.style.removeProperty("--drift-y");
      hovered = null;
    }

    root.addEventListener("pointermove", e => {
      if (reduced.matches || !fine.matches || e.pointerType === "touch") return;
      if (root.classList.contains("kc-names")) return;
      const card = e.target.closest(".kc-samples a, .kc-tile, .kc-card");
      if (hovered !== card) clearDrift();
      if (!card) return;
      hovered = card;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const {left, top, width, height} = card.getBoundingClientRect();
        if (!width || !height) return clearDrift();
        const range = Math.min(9, height * .09);
        card.style.setProperty("--drift-x", ((e.clientX - left) / width - .5) * range + "px");
        card.style.setProperty("--drift-y", ((e.clientY - top) / height - .5) * range * .8 + "px");
      });
    });
    root.addEventListener("pointerleave", clearDrift);

    function stopMotion() {
      clearDrift();
      for (const cancel of transitions) cancel();
    }
    reduced.addEventListener?.("change", stopMotion);

    // The clipping plane follows the skew of the palette. The old picture
    // stays visible while its replacement decodes, without copying any links.
    function reveal(slot, previous, delay) {
      const {image, target, x, y, w, h} = slot;
      if (!previous?.loaded || previous.src === slot.src || !image.decode) return;
      const layer = document.createElement("i");
      layer.className = "kc-wipe";
      layer.setAttribute("aria-hidden", "true");
      Object.assign(layer.style, {left:x+"px", top:y+"px", width:w+"px", height:h+"px"});
      const old = document.createElement("i");
      const copy = new Image();
      copy.src = previous.src;
      copy.alt = "";
      copy.style.width = previous.shape === "wide" ? "82%" : previous.shape ? "65%" : "100%";
      old.append(copy);
      const sweep = document.createElement("i");
      sweep.className = "kc-sweep";
      const cover = slot.shape;
      layer.append(old);
      // The cover clips and moves with the pointer. Keep its light in the same frame.
      (cover ? target : layer).append(sweep);
      target.after(layer);

      const timing = {duration: h < 80 ? 275 : 380, delay, easing: "cubic-bezier(.45,0,.2,1)", fill: "both"};
      const incoming = [
        {clipPath:"polygon(0 0,0 0,-21% 100%,0 100%)"},
        {clipPath:"polygon(0 0,121% 0,100% 100%,0 100%)"},
      ];
      if (masked) {
        sweep.classList.add("kc-masked");
        // Keep the alpha mask still. Only the light moves along the revealed edge.
        sweep.style.maskImage = "url(" + JSON.stringify(slot.src) + ")";
        sweep.style.setProperty("--slope", Math.atan(.21 * w / h) + "rad");
      }
      const animations = [
        old.animate([
          {clipPath:"polygon(0 0,100% 0,100% 100%,-21% 100%)"},
          {clipPath:"polygon(121% 0,100% 0,100% 100%,100% 100%)"},
        ], timing),
        target.animate(incoming, timing),
        sweep.animate(masked ? [
          {...(!cover && incoming[0]), backgroundPositionX:"100%"},
          {...(!cover && incoming[1]), backgroundPositionX:"0%"},
        ] : [
          {transform:"translateX(-60.5%) skewX(-19deg)", opacity:0},
          {opacity:.33, offset:.32}, {opacity:.33, offset:.7},
          {transform:"translateX(60.5%) skewX(-19deg)", opacity:0},
        ], timing),
      ];
      const finish = () => {
        clearTimeout(timeout);
        transitions.delete(finish);
        for (const animation of animations) animation.cancel();
        if (cover) sweep.remove();
        layer.remove();
      };
      transitions.add(finish);
      const timeout = setTimeout(finish, 2500);
      animations[1].onfinish = finish;
      if (!image.complete) {
        for (const animation of animations) animation.pause();
        const started = performance.now();
        image.loading = "eager";
        image.decode().then(() => {
          if (!transitions.has(finish)) return;
          if (performance.now() - started > 600) return finish();
          for (const animation of animations) animation.play();
        }, finish);
      }
    }

    function play(node, frames, duration, delay = 0) {
      const animation = node.animate(frames, {
        duration, delay, easing:"cubic-bezier(.2,.7,.25,1)", fill:"backwards",
      });
      const cancel = () => { animation.cancel(); transitions.delete(cancel); };
      transitions.add(cancel);
      animation.onfinish = cancel;
    }

    function snapshot() {
      const list = root.classList.contains("kc-names");
      const cards = new Map();
      for (const card of root.querySelectorAll(related ? ":scope > .wc-skin" : ".kc-grid:not([hidden]) > .kc-card:not([hidden])")) {
        const rect = card.getBoundingClientRect();
        if (!rect.width || rect.bottom < 0 || rect.top > innerHeight) continue;
        // A knife keeps its model node when its finish and URL change. The
        // colors and the separately rendered sticker pages use semantic keys.
        const key = card.dataset.terms || (card.classList.contains("kc-piece") ? card.href + card.title : card);
        const selector = palette && !list ? ".kc-art a[data-cover] img" : ".kc-art img";
        const slots = [...card.querySelectorAll(selector)].map(image => {
          const target = palette && !list ? image.parentElement : image;
          return {
            image, target, src:image.src, loaded:!!image.naturalWidth, shape:target.dataset.cover,
            x:target.offsetLeft, y:target.offsetTop, w:target.offsetWidth, h:target.offsetHeight,
          };
        });
        const strip = card.querySelector(".kc-samples");
        const samples = strip && [...strip.querySelectorAll("img")].map(img => img.src).join("\n");
        cards.set(key, {card, rect, slots, strip, samples});
      }
      return {cards, list};
    }

    function update(render) {
      stopMotion();
      if (reduced.matches) return render();
      const before = snapshot();
      render();
      const after = snapshot();
      const layout = before.list !== after.list;
      let delay = 0;
      for (const [key, {card, rect, slots, strip, samples}] of after.cards) {
        const prior = before.cards.get(key);
        const dx = prior ? prior.rect.left - rect.left : 0;
        const dy = prior ? prior.rect.top - rect.top : 0;
        const far = Math.abs(dx) > rect.width * 2.2 || Math.abs(dy) > rect.height * 2.2;
        // Avoid flying across the page on large reorders or column changes.
        if (!prior || far || layout) {
          const shift = layout ? (after.list ? 10 : -10) : 9;
          play(card, [{opacity:0, transform:"translateY(" + shift + "px)"}, {opacity:1, transform:"none"}],
            245, delay + (!prior && palette ? 85 : 0));
        } else if (Math.abs(dx) > .5 || Math.abs(dy) > .5) {
          play(card, [{transform:"translate(" + dx + "px," + dy + "px)"}, {transform:"none"}], 320);
        }

        if (layout && after.list) {
          card.querySelectorAll(".kc-art a").forEach((row, i) =>
            play(row, [{opacity:0, transform:"translateX(-12px)"}, {opacity:1, transform:"none"}], 265, delay + i*36));
        } else if (layout && slots[0]) {
          play(slots[0].target, [{transform:"scale(.78)"}, {transform:"scale(1)"}], 320, delay);
        } else if (prior) {
          slots.forEach((slot, i) => reveal(slot, prior.slots[i], delay + i * 18));
          // Cases and capsules change a whole row of thumbnails at once.
          if (strip && samples !== prior.samples) {
            play(strip, [
              {clipPath:"polygon(0 0,10% 0,0 100%,0 100%)", opacity:.25},
              {clipPath:"polygon(0 0,110% 0,100% 100%,0 100%)", opacity:1},
            ], 300, delay);
          }
        }
        delay = Math.min(90, delay + 9);
      }
    }
    return {update, stop:stopMotion};
  }

  function initColorDirectory() {
    const groups = [...root.querySelectorAll("[data-section]")];
    const modes = [...root.querySelectorAll("[data-mode]")];
    const layouts = [...root.querySelectorAll("[data-layout]")];
    const count = root.querySelector(".kc-total");
    const empty = root.querySelector(".kc-empty");
    const clean = value => value.toLowerCase().replace(/ё/g,"е").replace(/[^\p{L}\d]/gu,"");
    let mode, list;

    function display() {
      const term = clean(input.value.trim().replace(/скины?|skins?|cs2/gi, ""));
      root.classList.toggle("kc-names", list);
      for (const button of modes) button.setAttribute("aria-pressed", String(mode === button.dataset.mode));
      for (const button of layouts) button.setAttribute("aria-pressed", String(list === (button.dataset.layout === "list")));
      let visible = 0;
      for (const group of groups) {
        group.hidden = group.dataset.section !== mode;
        if (group.hidden) continue;
        for (const card of group.children) {
          card.hidden = !card.dataset.terms.split(" ").some(s => clean(s).includes(term));
          card.querySelector(".kc-art").inert = !list;
          if (!card.hidden) visible++;
        }
      }
      count.textContent = visible;
      empty.hidden = visible > 0;
    }

    function sync(push) {
      motion.update(display);
      const url = new URL(location.href);
      url.searchParams.delete("page");
      for (const [key, value] of [["view",mode === "all" ? "" : mode], ["layout",list ? "list" : ""], ["search",input.value.trim()]]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      if (url.href !== location.href) history[push ? "pushState" : "replaceState"](history.state, "", url);
    }

    function restore() {
      motion.stop();
      const params = new URLSearchParams(location.search);
      mode = modes.find(b => b.dataset.mode === params.get("view"))?.dataset.mode || "all";
      list = params.get("layout") === "list";
      input.value = params.get("search") || "";
      display();
    }
    for (const button of modes) button.addEventListener("click", () => {
      if (mode === button.dataset.mode) return;
      mode = button.dataset.mode;
      sync(true);
    });
    for (const button of layouts) button.addEventListener("click", () => {
      const next = button.dataset.layout === "list";
      if (list === next) return;
      list = next;
      sync(true);
    });
    input.addEventListener("input", () => sync(false));
    empty.querySelector("button").addEventListener("click", () => {
      input.value = "";
      mode = "all";
      sync(true);
      input.focus();
    });
    window.addEventListener("popstate", restore);
    restore();
  }

  function bindInspect() {
    // A mouse can pull the corner into the card. Let the native click open the
    // preview on release, and leave touch scrolling and keyboard activation alone.
    grid.addEventListener("pointerdown", event => {
      const button = event.target.closest(".wc-inspect");
      if (!button || event.button !== 0 || event.pointerType !== "mouse") return;
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const bounds = button.closest(".wc-skin").getBoundingClientRect();
      const {pointerId,clientX,clientY} = event;
      button.setPointerCapture(pointerId);
      function pull(move) {
        if (move.pointerId !== pointerId) return;
        const {clientX:x,clientY:y} = move;
        if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) {
          button.releasePointerCapture(pointerId);
          return;
        }
        const distance = Math.max(0, clientX - x + y - clientY);
        button.style.setProperty("--pull", 1 + distance / 200);
      }
      button.addEventListener("pointermove", pull);
      button.addEventListener("lostpointercapture", () => {
        button.removeEventListener("pointermove", pull);
        button.style.removeProperty("--pull");
      }, {once:true});
    });
  }

  function initRelated(section) {
    // Sorting is handled in topicscripts, with the same motion and corner as the full catalog.
    root.animateReorder = motion.update;
    const language = section.querySelector(".wc-language");
    if (!language) return;
    const key = "weaponCatalog.nameLanguage";
    const labels = [...root.querySelectorAll(".wc-name")].map(link => ({
      link, label: link.querySelector("strong"), name: link.textContent, title: link.title,
      card: link.closest(".wc-skin")
    }));
    function setEnglish(english) {
      language.setAttribute("aria-pressed", String(english));
      language.title = english ? "Показать названия на русском" : "Показать названия на английском";
      for (const {link, label, name, title, card} of labels) {
        link.lang = english ? "en" : "ru";
        label.textContent = english ? link.dataset.en : name;
        link.title = english ? card.querySelector(".kc-art img").alt : title;
        card.querySelector(".wc-inspect").setAttribute("aria-label", "Осмотреть " + link.title);
      }
    }
    setEnglish(language.getAttribute("aria-pressed") === "true");
    document.documentElement.classList.remove("wc-pre-en");
    language.addEventListener("click", () => {
      const english = language.getAttribute("aria-pressed") !== "true";
      setEnglish(english);
      try { localStorage.setItem(key, english ? "en" : "ru"); } catch { /* Optional preference. */ }
    });
  }

  function initWeapon() {
    const edition = root.querySelector('[data-kc="edition"]');
    const wear = root.querySelector('[data-kc="wear"]');
    const grades = Array.from(grade?.options || [],option => option.value).filter(Boolean);
    const modelTitle = document.querySelector(".wc-summary strong");
    const model = modelTitle.dataset.en || modelTitle.textContent;
    const localModel = modelTitle.textContent;
    const modelTerms = [model, aliases[model], localModel].filter(Boolean).map(normalize);
    const group = root.classList.contains("wc-group");
    const pets = root.dataset.group === "pets";
    const moreItems = root.querySelector(".wc-more");
    const batch = Number(moreItems?.dataset.stepSize) || Infinity;
    const feature = grid.querySelector(".wc-pool");
    const extraFields = fields.filter(f=>["weapon","kind","effect","collection"].includes(f.dataset.kc));
    const prototype = grid.querySelector(".wc-skin").cloneNode(true);
    const seeded = new Map([...grid.querySelectorAll(".wc-skin")].map(card=>[card.dataset.slug,card]));
    const rows = Object.entries(data).map(([slug,row]) => {
      const card = seeded.get(slug);
      const en = row.en || card?.querySelector(".wc-name").dataset.en || row.name;
      return {slug,card,row,en,name:row.name,rarity:grades.indexOf(row.grade),
        terms:[row.market,row.name,row.id,row.source,row.group,row.sub,row.subEn,row.collection,
          aliases[row.subEn],row.sub && row.sub+row.name,row.sub && row.name+row.sub].filter(Boolean).map(normalize)};
    });
    let matching = [], rendered = 0;
    const tints = Object.fromEntries(Array.from(grade?.options || [], o=>[o.value,o]));
    // Only the first batch is in the HTML. Fill later cards with text and attributes, never innerHTML.
    function getCard(entry) {
      const {row,slug} = entry;
      if (!entry.card) {
        const card = prototype.cloneNode(true);
        card.dataset.slug = slug;
        card.dataset.rarity = row.grade;
        card.setAttribute("weapon",row.weapon);
        card.setAttribute("skin-id",row.id);
        const info = tints[row.grade];
        if (info) {
          card.style.setProperty("--grade",info.dataset.tint);
          const badge = card.querySelector(".wc-grade");
          badge.title = info.textContent;
          badge.setAttribute("aria-label",info.textContent);
        }
        const img = card.querySelector(".kc-art img");
        img.alt = row.market;
        img.loading = "lazy";
        const caption = card.querySelector(".wc-name");
        const tag = pets ? "span" : slug.startsWith("pending-") ? "button" : "a";
        if (caption.localName !== tag) {
          const next = document.createElement(tag);
          next.className = "wc-name";
          next.append(document.createElement("strong"));
          caption.replaceWith(next);
        }
        const link = card.querySelector("a.wc-name");
        if (link) link.href = skinPath + slug + ".html";
        entry.card = card;
      }
      const card = entry.card;
      const {code,version,cents,high} = entry;
      paintName(entry);
      const img = card.querySelector(".kc-art img");
      const src = row.images?.[code] || row.image;
      if (img.getAttribute("src") !== src) img.src = src;
      if (pets) return card;
      const price = card.querySelector(".kc-price");
      card.dataset.range = cents ? money(cents) + (high > cents ? " – " + money(high) : "") : "—";
      card.dataset.cents = cents || "";
      price.title = card.dataset.range;
      setPrice(price,cents,row.defaultEdition && !edition?.value ? (ru ? "Сув. от" : "Souvenir from") : "");
      const link = card.querySelector("a.wc-name");
      if (link) {
        const variant = version !== "normal" ? version : code ? "wear" : "";
        link.hash = [variant,code].filter(Boolean).join("-");
      }
      return card;
    }
    const money = n => "$" + usd.format(n / 100);

    // Only the displayed names change. Keep both search languages and the original market name.
    const language = ru && document.querySelector(".wc-language");
    const nameKey = "weaponCatalog.nameLanguage";
    let nameLocale = ru ? "ru" : "en";
    function paintName(entry) {
      const {row,card} = entry;
      const english = nameLocale === "en";
      const caption = card.querySelector(".wc-name");
      const sub = english ? row.subEn : row.sub;
      let title = modelTitle.textContent + " | " + entry.name;
      if (group) {
        if (english) title = row.market;
        else if (row.effect) title = entry.name + " (" + sub.toLocaleLowerCase("ru") + ")";
        else if (root.dataset.group === "agents") title = [entry.name,sub].filter(Boolean).join(" | ");
        else title = [sub,entry.name].filter(Boolean).join(" | ");
      }
      caption.lang = nameLocale;
      caption.dataset.en = entry.en;
      caption.title = title;
      caption.querySelector("strong").textContent = entry.name;
      const secondary = card.querySelector(".wc-sub");
      if (secondary) {
        secondary.textContent = sub || "";
        secondary.dataset.en = row.subEn || "";
      }
      const inspect = card.querySelector(".wc-inspect");
      if (inspect) inspect.setAttribute("aria-label", (ru ? "Осмотреть " : "Inspect ") + title);
    }
    function setNameLocale(locale) {
      nameLocale = locale;
      const english = locale === "en";
      language.title = english ? "Показать названия на русском" : "Показать названия на английском";
      language.setAttribute("aria-pressed", String(english));
      modelTitle.textContent = english ? model : localModel;
      modelTitle.lang = locale;
      for (const entry of rows) {
        entry.name = english ? entry.en : entry.row.name;
        if (entry.card?.isConnected) paintName(entry);
      }
    }
    if (language) {
      try {
        if (localStorage.getItem(nameKey) === "en") nameLocale = "en";
      } catch { /* Storage may be disabled. */ }
      setNameLocale(nameLocale);
      document.documentElement.classList.remove("wc-pre-en");
      language.addEventListener("click", () => {
        setNameLocale(nameLocale === "ru" ? "en" : "ru");
        try { localStorage.setItem(nameKey, nameLocale); } catch { /* Keep the current choice for this page. */ }
        if (sort.value === "name") motion.update(display);
      });
    }

    const tools = root.querySelector(".wc-density");
    const less = tools.querySelector('[data-step="-1"]');
    const more = tools.querySelector('[data-step="1"]');
    const auto = tools.querySelector('[data-step="0"]');
    const storageKey = "weaponCatalog.columns";
    let preferred = 0, columns;
    try {
      const n = Number(localStorage.getItem(storageKey));
      if (Number.isInteger(n) && n >= 6 && n <= 12) preferred = n;
    } catch { /* local storage can be disabled */ }

    function sizeGrid() {
      const css = getComputedStyle(grid);
      const natural = parseInt(css.getPropertyValue("--wc-auto"),10);
      // A narrow viewport keeps its own layout without losing the desktop preference.
      const limit = Math.max(6, Math.min(12, Math.floor((grid.clientWidth + 8) / 126)));
      const manual = natural >= 6 && preferred;
      const next = manual ? Math.min(preferred,limit) : natural;
      columns = next;
      if (manual) grid.style.setProperty("--columns",String(next));
      else grid.style.removeProperty("--columns");
      auto.setAttribute("aria-label", ru ? "Автоматический размер. Сейчас в ряду " + next : "Auto size. Currently " + next + " cards per row");
      less.disabled = columns <= 6;
      more.disabled = columns >= limit;
      auto.setAttribute("aria-pressed",String(!manual));
      auto.title = ru ? "Автоматический размер · " + natural + " в ряду" : "Auto size · " + natural + " per row";
    }
    tools.addEventListener("click", event => {
      const button = event.target.closest("[data-step]");
      if (!button || button.disabled) return;
      const delta = Number(button.dataset.step);
      preferred = delta ? columns + delta : 0;
      try {
        if (preferred) localStorage.setItem(storageKey,String(preferred));
        else localStorage.removeItem(storageKey);
      } catch { /* The preference still works for the open page. */ }
      motion.update(sizeGrid);
    });
    sizeGrid();
    if (window.ResizeObserver) new ResizeObserver(sizeGrid).observe(root);
    else window.addEventListener("resize",sizeGrid);

    function showNext() {
      if (rendered >= matching.length) return;
      grid.append(...matching.slice(rendered,rendered+batch).map(getCard));
      rendered = Math.min(rendered+batch,matching.length);
      syncMore();
    }
    function syncMore() {
      if (!moreItems) return;
      moreItems.hidden = rendered >= matching.length;
      moreItems.querySelector("span").textContent = rendered + "/" + matching.length;
    }
    if (moreItems) {
      moreItems.addEventListener("click",showNext);
      if (window.IntersectionObserver) {
        const observer = new IntersectionObserver(entries=>{
          if (entries.some(r=>r.isIntersecting)) showNext();
        },{rootMargin:"420px 0px"});
        observer.observe(moreItems);
      }
    }

    function display() {
      let term = normalize(input.value);
      const prefix = !group && modelTerms.find(name => term.startsWith(name));
      if (prefix) term = term.slice(prefix.length);
      const rarities = new Set(Array.from(grade?.selectedOptions || [],option => option.value));
      const shown = [];
      for (const entry of rows) {
        const {row,terms} = entry;
        if (rarities.size && !rarities.has(row.grade)) continue;
        if (term && !terms.some(label => label.includes(term))) continue;
        if (extraFields.some(f=>f.value && row[f.dataset.kc] !== f.value)) continue;
        let code = wear?.value || "";
        if (color?.value && !(row.wearColors?.[code] || row.colors).includes(color.value)) {
          if (code) continue;
          code = Object.keys(row.wearColors || {}).find(k => row.wearColors[k].includes(color.value));
          if (!code) continue;
        }
        const version = edition?.value || row.defaultEdition || "normal";
        let cents = row.min, high;
        if (row.offers) {
          const offers = row.offers[version];
          if (!offers || (code && !Object.hasOwn(offers,code))) continue;
          const values = (code ? [offers[code]] : Object.values(offers)).filter(Number.isFinite);
          cents = values.length ? Math.min(...values) : null;
          high = values.length ? Math.max(...values) : null;
        }
        if (max?.value && (!cents || cents > 100 * Number(max.value))) continue;
        Object.assign(entry,{cents,high,version,code});
        shown.push(entry);
      }
      switch (sort.value) {
        case "asc": case "desc": {
          const sign = sort.value === "asc" ? 1 : -1;
          shown.sort((a,b) => Number(!a.cents)-Number(!b.cents) || sign * (a.cents-b.cents));
          break;
        }
        case "common": case "rare":
          shown.sort((a,b) => (a.rarity-b.rarity) * (sort.value === "rare" ? -1 : 1));
          break;
        case "name":
          shown.sort((a,b) => a.name.localeCompare(b.name,nameLocale));
      }
      matching = shown;
      rendered = Math.min(batch,matching.length);
      const cards = matching.slice(0,rendered).map(getCard);
      if (feature && (!input.value && !fields.some(f=>f!==sort && f.value))) cards.unshift(feature);
      if (cards.length !== grid.children.length || cards.some((card,i)=>grid.children[i]!==card))
        grid.replaceChildren(...cards);
      syncMore();
      empty.hidden = !!shown.length;
      total.textContent = shown.length === rows.length ? String(rows.length) : shown.length + "/" + rows.length;
      resetFilters.disabled = !(input.value || fields.some(field => field.value));
      pickers.forEach(p => p.sync());
    }

    function change(replace = false) {
      motion.update(display);
      const url = new URL(location.href);
      const set = (key,value) => value ? url.searchParams.set(key,value) : url.searchParams.delete(key);
      for (const field of fields) {
        const value = field.multiple ? Array.from(field.selectedOptions,opt => opt.value).join(",") : field.value;
        set(field.dataset.kc,value);
      }
      set("q",input.value.trim());
      if (url.href !== location.href) history[replace ? "replaceState" : "pushState"](history.state,"",url);
    }

    function restore(params) {
      for (const field of fields) {
        const value = params.get(field.dataset.kc) || "";
        if (field.multiple) {
          const values = new Set(value.split(",").filter(Boolean));
          for (const option of field.options) option.selected = values.has(option.value);
        } else {
          field.value = value;
          if (field.selectedIndex < 0) field.selectedIndex = 0;
        }
      }
      input.value = params.get("q") || "";
    }

    fields.forEach(field => field.addEventListener("change", () => change()));
    input.addEventListener("input", () => change(true));
    for (const button of [resetFilters,empty.querySelector("[data-reset]")]) {
      button.addEventListener("click", () => {
        restore(new URLSearchParams());
        change();
      });
    }
    function load() {
      motion.stop();
      restore(new URLSearchParams(location.search));
      display();
    }
    window.addEventListener("popstate",load);
    load();
  }

  function initDirectory() {
    const modelGrid = root.querySelector("#kc-models");
    const secondary = root.querySelector(".kc-other");
    const describe = card => {
      const name = card.querySelector("strong").textContent;
      const terms = [name, card.dataset.alias, aliases[name]].filter(Boolean)
        .flatMap(value => [value, ...value.split(/\s+/)]).map(normalize);
      return { card, name, terms, count:Number(card.dataset.count), cents:Number(card.dataset.cents) || null };
    };
    const types = [...grid.children].map(describe);
    const models = [...modelGrid.children].map(describe);
    const other = [...secondary.querySelectorAll(".kc-card")].map(describe);
    let allModels = false;

    function display() {
      const query = normalize(input.value);
      const matches = row => row.terms.some(term => query.length < 3 ? term.startsWith(query) : term.includes(query));
      const categories = types.filter(matches);
      const related = new Set(categories.map(row => row.card.dataset.group));
      const found = models.filter(row => matches(row) || related.has(row.card.dataset.group));
      const direct = found.length > 0 && (allModels || !categories.length);
      const results = direct ? found : categories;
      const target = direct ? modelGrid : grid;
      const extras = other.filter(matches);
      for (const row of other) row.card.hidden = !extras.includes(row);
      secondary.hidden = !extras.length;
      switchView.hidden = !found.length;
      sort.closest(".kc-tools").hidden = !results.length;
      grid.hidden = direct || !results.length;
      modelGrid.hidden = !direct || !results.length;
      if (sort.value === "name") results.sort((a,b) => a.name.localeCompare(b.name, ru ? "ru" : "en"));
      if (sort.value === "count") results.sort((a,b) => b.count - a.count);
      if (sort.value === "asc" || sort.value === "desc") {
        if (direct) results.sort(comparePrice);
        else if (categories.length) sort.value = "";
      }
      if (target.children.length !== results.length || results.some((row, i) => row.card !== target.children[i])) {
        target.replaceChildren(...results.map(row => row.card));
      }
      heading.textContent = direct ? (ru ? "Модели" : "Models")
        : query ? (ru ? "Результаты" : "Results") : modelHeading;
      total.hidden = !direct && !query;
      total.textContent = results.length + (query ? extras.length : 0);
      switchView.querySelector("span").textContent = direct ? (ru ? "К категориям" : "Categories") : allLabel;
      switchView.setAttribute("aria-expanded", String(direct));
      empty.hidden = !!(results.length || extras.length);
      resetFilters.disabled = !input.value && !allModels && !sort.value;
      pickers.forEach(picker => picker.sync());
      sort.parentElement.querySelector(".kc-trigger").title = sort.selectedOptions[0].textContent;
    }

    function sync(push) {
      motion.update(display);
      const url = new URL(location.href);
      url.searchParams.delete("page");
      for (const [key, value] of [["search",input.value.trim()],["view",allModels ? "models" : ""],["sort",sort.value]]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      if (url.href !== location.href) history[push ? "pushState" : "replaceState"](history.state, "", url);
    }

    function restoreDirectory() {
      motion.stop();
      opened?.close();
      const params = new URLSearchParams(location.search);
      input.value = params.get("search") || "";
      allModels = params.get("view") === "models";
      sort.value = params.get("sort") || "";
      if (sort.selectedIndex < 0) sort.selectedIndex = 0;
      display();
    }
    input.addEventListener("input", () => sync(false));
    sort.addEventListener("change", () => sync(true));
    switchView.addEventListener("click", () => {
      allModels = switchView.getAttribute("aria-expanded") !== "true";
      if (!allModels) input.value = "";
      sync(true);
    });
    for (const reset of root.querySelectorAll("[data-reset]")) reset.addEventListener("click", () => {
      allModels = false;
      input.value = sort.value = "";
      sync(true);
      if (reset.closest(".kc-empty")) input.focus();
    });
    window.addEventListener("popstate", restoreDirectory);
    restoreDirectory();
  }

  function preview(row, variant) {
    const { card, image, price, original } = row;
    const label = variant ? finish.selectedOptions[0].textContent : "";
    const cents = variant ? variant.cents : original.cents;
    const src = variant ? variant.image : original.src;
    card.href = variant ? skinPath + variant.slug : original.href;
    image.alt = label ? row.name + " | " + label : row.name;
    if (image.getAttribute("src") !== src) image.src = src;
    price.title = variant ? priceLabel + label : original.title;
    setPrice(price, cents);
  }

  function setPrice(price, cents, label = "") {
    price.replaceChildren();
    if (cents) {
      const prefix = document.createElement("small");
      prefix.textContent = label || (ru ? "от" : "from");
      price.append(prefix, " $" + usd.format(cents / 100));
    } else price.textContent = "—";
  }

  // Keep the search index as plain data. Only the current page needs DOM nodes.
  function listSkins() {
    const labels = new Map(Array.from(finish?.options || [], option => [option.value, option.textContent]));
    return models.flatMap(model => Object.entries(model.variants).map(([id, skin]) => {
      const name = (ru && skin.name) || labels.get(id) || id;
      const family = id.startsWith("Gamma Doppler") ? "Гамма-волны" : id.startsWith("Doppler") ? "Волны" : "";
      const search = [model.name, model.alias, aliases[model.name] || "", id, name, skin.name || "", family].map(normalize).join(" ");
      return {id, model, skin, name, search, cents:skin.cents, imageSrc:skin.image};
    }));
  }

  function matchingSkin(row, terms) {
    const matches = (search, tags) => (!color.value || tags.includes(color.value))
      && terms.every(term => search.includes(term));
    if (matches(row.search, row.skin.colors)) return row;
    // Do not apply a wear-only tag or price to every exterior of this finish.
    const wear = row.skin.wears?.find(w => matches(row.search + " " + w.code.toLowerCase(), w.colors));
    if (wear) return { ...row, name:row.name + " · " + wear.code, code:wear.code,
      imageSrc:wear.image, cents:wear.cents };
  }

  function makeSkinCard({model, skin, name, imageSrc, cents, code}) {
    const card = model.card.cloneNode(true);
    card.hidden = false;
    card.removeAttribute("data-shown");
    card.dataset.cents = cents ?? "";
    card.href = skinPath + skin.slug + (code ? "#wear-" + code.toLowerCase() : "");
    card.querySelector(".kc-count").remove();
    const image = card.querySelector("img");
    image.loading = "lazy";
    image.src = imageSrc;
    image.alt = model.name + " | " + name;
    card.querySelector("strong").textContent = name;
    const price = card.querySelector(".kc-price");
    let type = card.querySelector(".kc-en");
    if (!type) {
      type = document.createElement("span");
      type.className = "kc-en";
      price.before(type);
    }
    type.removeAttribute("lang");
    type.textContent = model.name + (skin.souvenir ? (ru ? " · Сувенир" : " · Souvenir") : "");
    price.title = priceLabel + name;
    setPrice(price, cents);
    return card;
  }

  // Only measure the hovered label, including cards restored after filtering.
  grid.addEventListener("mouseover", ({target}) => {
    if (!target.matches(".kc-meta strong, .kc-en")) return;
    if (target.scrollWidth > target.clientWidth) target.title = target.textContent;
    else target.removeAttribute("title");
  });

  function renderPages(count) {
    pages.hidden = count < 2;
    if (pages.hidden) {
      numbers.replaceChildren();
      return;
    }
    pages.firstElementChild.disabled = page === 1;
    pages.lastElementChild.disabled = page === count;
    const start = Math.max(2, Math.min(page - 1, count - 3));
    const end = Math.min(count - 1, start + 2);
    const buttons = [];
    for (let i = 1; i <= count; i++) {
      if (i !== 1 && i !== count && (i < start || i > end)) {
        if (i === 2 || i === end + 1) {
          const gap = document.createElement("span");
          gap.textContent = "…";
          buttons.push(gap);
        }
        continue;
      }
      const button = document.createElement("button");
      button.type = "button";
      button.className = "pagination-button";
      button.dataset.page = i;
      button.textContent = i;
      button.setAttribute("aria-label", (ru ? "Страница " : "Page ") + i);
      if (i === page) {
        button.setAttribute("aria-current", "page");
        button.classList.add("active");
      }
      buttons.push(button);
    }
    numbers.replaceChildren(...buttons);
  }

  function readAccessories(card) {
    const id = card.dataset.set;
    const {title, rows, base, event, localEvent} = data[id];
    const search = [title, event, localEvent].map(normalize).join(" ");
    const year = card.querySelector("time").dateTime.slice(0,4);
    const items = rows.map(([en, local, slug, image, grade, cents]) => {
      const match = en.match(/\((Holo|Gold|Glitter|Foil|Embroidered|Lenticular)[,)]/i);
      const finish = match ? match[1].toLowerCase() : "paper";
      return {en, ru:local || en, slug, grade, cents, finish, image:base + image};
    });
    return {id, card, title, year, search, items, capsules:data[id].capsules, cents:Number(card.dataset.cents) || null};
  }

  function accessoryCard(row, item) {
    const card = document.createElement("a");
    card.className = "kc-card kc-piece";
    card.href = item.slug ? skinPath + item.slug : row.card.querySelector(".kc-cover").href;
    const name = (ru ? item.ru : item.en).split(" | ")[0];
    card.title = name + " · " + row.title;
    card.innerHTML = '<div class="kc-art"><img alt="" loading="lazy" decoding="async" draggable="false"></div>' +
      '<div class="kc-meta"><strong></strong><span class="kc-en"></span><span class="kc-price"></span></div>';
    card.querySelector("img").src = item.image;
    card.querySelector("strong").textContent = name;
    card.querySelector(".kc-en").textContent = row.title;
    setPrice(card.querySelector(".kc-price"), item.cents);
    return card;
  }

  function updateGroup({row, matches, cheapest, samples}) {
    // A container's offer never changes when the user filters its contents.
    if (row.card.hasAttribute("data-cents")) {
      showSamples(row, matches);
      return row.card;
    }
    const quote = row.card.querySelector(".kc-quote");
    quote.hidden = !cheapest?.slug;
    if (!quote.hidden) {
      quote.href = skinPath + cheapest.slug;
      quote.querySelector("b").textContent = "$" + usd.format(cheapest.cents / 100);
      quote.title = ru ? cheapest.ru : cheapest.en;
      quote.setAttribute("aria-label", quote.title + " · " + quote.textContent.trim());
    }
    showSamples(row, matches, samples);
    return row.card;
  }

  function renderAccessories(terms) {
    root.classList.toggle("kc-skins", showSkins);
    empty.querySelector("strong").textContent = ru ? "Ничего не найдено" : "No results";
    heading.textContent = showSkins ? allLabel : modelHeading;
    switchView.querySelector("span").textContent = showSkins ? modelHeading : allLabel;
    pickers.forEach(picker => picker.sync());
    const limit = Number(max.value) * 100;
    const priceContainers = capsuleList && !showSkins;
    if (capsuleList) {
      const label = priceContainers ? (ru ? "Цена капсулы" : "Capsule price") : (ru ? "Цена наклейки" : "Sticker price");
      for (const el of max.parentElement.querySelectorAll(".kc-trigger, .kc-list, select")) el.setAttribute("aria-label", label);
    }
    const results = [];
    const seen = new Set();
    const byPrice = sort.value === "asc" || sort.value === "desc";
    const byTitle = sort.value === "name";
    const collator = byTitle && new Intl.Collator(ru ? "ru" : "en", {numeric:true, sensitivity:"base"});
    for (const row of sets) {
      if (year?.value && row.year !== year.value) continue;
      if (collection?.value && row.id !== collection.value) continue;
      if (priceContainers && limit && (!row.cents || row.cents > limit)) continue;
      const remaining = terms.filter(term => !row.search.includes(term));
      const matches = [];
      let cheapest;
      for (const item of row.items) {
        if (effect?.value && item.finish !== effect.value) continue;
        if (grade?.value && item.grade !== grade.value) continue;
        if (!priceContainers && limit && (!item.cents || item.cents > limit)) continue;
        if (remaining.length) {
          item.search ??= normalize(item.en) + " " + normalize(item.ru);
          if (!remaining.every(term => item.search.includes(term))) continue;
        }
        if (showSkins) {
          // Event logos may be in several capsules. Deduplicate after filtering.
          if (item.slug && seen.has(item.slug)) continue;
          if (item.slug) seen.add(item.slug);
          results.push({row, item, cents:item.cents, title:ru ? item.ru : item.en});
        } else {
          matches.push(item);
          if (item.cents && (!cheapest || item.cents < cheapest.cents)) cheapest = item;
        }
      }
      // Capsule previews are shortcuts, not extra stickers in the count or results.
      const samples = !remaining.length && !effect?.value && !limit ? row.capsules : null;
      if (matches.length) results.push({row, matches, cheapest, samples,
        cents:priceContainers ? row.cents : cheapest?.cents, title:row.title});
    }
    if (sort.value === "old") results.reverse();
    if (byTitle) results.sort((a,b) => collator.compare(a.title, b.title));
    if (byPrice) results.sort(comparePrice);
    const count = Math.ceil(results.length / pageSize);
    page = Math.max(1, Math.min(page, count));
    const cards = results.slice((page-1)*pageSize, page*pageSize).map(result => {
      if (showSkins) return accessoryCard(result.row, result.item);
      if (byPrice) result.matches.sort(comparePrice);
      return updateGroup(result);
    });
    showResults(cards, results.length, count);
  }

  function readSet(card) {
    const {title, alias, items} = data[card.dataset.set];
    const type = card.dataset.kind;
    const search = [title, alias, type, type === "case" ? "кейс" : type === "terminal" ? "терминал" : "коллекция"].map(normalize).join(" ");
    for (const skin of items) {
      const model = skin.en.split(" | ")[0];
      skin.search = [skin.en, skin.ru, aliases[model] || ""].map(normalize).join(" ");
    }
    return {
      card, title, type, search, items, souvenir:items.some(s => s.souvenir),
      year:card.querySelector("time").dateTime.slice(0,4),
      cents:Number(card.dataset.cents) || null,
    };
  }

  // Draw only the visible page. The cover and price links remain usable without JS.
  function showSamples(row, matches, samples) {
    const count = row.card.querySelector(".kc-count");
    const number = matches.length === row.items.length ? String(matches.length) : matches.length + "/" + row.items.length;
    count.lastChild.textContent = number;
    count.setAttribute("aria-label", (ru ? "Найдено " : "Matched ") + number);

    const strip = row.card.querySelector(".kc-samples");
    const selection = samples ? samples.concat(matches.slice(0,4 - samples.length)) : matches.slice(0,4);
    const key = selection.map(s => s.slug || s.en).join("\n");
    if (row.preview === key) return;
    row.preview = key;
    strip.replaceChildren(...selection.map(skin => {
      const link = document.createElement("a");
      link.href = skin.slug ? skinPath + skin.slug : row.card.querySelector(".kc-cover").href;
      link.title = ru ? skin.ru : skin.en;
      link.setAttribute("aria-label", link.title);
      link.dataset.grade = skin.grade;
      const image = new Image();
      image.loading = "lazy";
      image.decoding = "async";
      image.draggable = false;
      image.alt = "";
      image.src = skin.image;
      link.append(image);
      if (selection.length === 1) {
        const label = document.createElement("span");
        if (accessories) {
          label.textContent = link.title.split(" | ")[0];
        } else {
          const [model, name] = link.title.split(" | ");
          const small = document.createElement("small");
          small.textContent = model;
          label.append(small, name || skin.en);
        }
        link.append(label);
      }
      return link;
    }));
  }

  function renderSets(terms) {
    if (max) {
      const terminals = kind.value === "terminal";
      if (terminals) max.value = "";
      max.parentElement.querySelector(".kc-trigger").disabled = terminals;
    }
    pickers.forEach(picker => picker.sync());
    const limit = Number(max?.value || 0) * 100;
    const visible = [];
    for (const row of sets) {
      if (year.value && row.year !== year.value) continue;
      if (limit && (!row.cents || row.cents > limit)) continue;
      if (kind.value === "regular" && row.souvenir) continue;
      if (["case","terminal"].includes(kind.value) && row.type !== kind.value) continue;
      const remaining = terms.filter(term => !row.search.includes(term));
      // Require all item constraints to match the very same skin.
      const matches = row.items.filter(skin =>
        (!weapon.value || skin.weapon === weapon.value) &&
        (!grade?.value || skin.grade === grade.value) &&
        (kind.value !== "souvenir" || skin.souvenir) &&
        remaining.every(term => skin.search.includes(term)));
      if (matches.length) visible.push({row, matches});
    }
    if (sort.value === "old") visible.reverse();
    if (sort.value === "name") visible.sort((a,b) => a.row.title.localeCompare(b.row.title, "en", {numeric:true}));
    if (sort.value === "size") visible.sort((a,b) => b.row.items.length - a.row.items.length);
    if (sort.value === "asc" || sort.value === "desc") visible.sort((a,b) => comparePrice(a.row,b.row));
    const count = Math.ceil(visible.length / pageSize);
    page = Math.max(1, Math.min(page, count));
    const cards = visible.slice((page-1)*pageSize, page*pageSize).map(({row,matches}) => {
      showSamples(row, matches);
      return row.card;
    });
    showResults(cards, visible.length, count);
  }

  function comparePrice(a,b) {
    if (!a.cents || !b.cents) return Number(!a.cents) - Number(!b.cents);
    return (sort.value === "asc" ? 1 : -1) * (a.cents - b.cents);
  }

  function render() {
    const terms = input.value.split(/\s+/).map(normalize).filter(Boolean);
    if (accessories) return renderAccessories(terms);
    if (sets) return renderSets(terms);
    const id = finish?.value || "";
    const skins = showSkins || terms.length > 0 || !!color.value;
    if (skins && sort.value === "count") sort.value = "";
    if (skins !== root.classList.contains("kc-skins")) {
      root.classList.toggle("kc-skins", skins);
      const section = firearm ? allLabel : finish
        ? (ru ? "Каталог ножей" : "All knife skins")
        : (ru ? "Скины перчаток" : "All glove skins");
      heading.textContent = skins ? section : modelHeading;
      switchView.querySelector("span").textContent = skins ? (ru ? "К типам" : "View types") : allLabel;
    }
    pickers.forEach(picker => picker.sync());
    for (const tile of tiles) {
      const active = tile.dataset.finish === id;
      if (active && tile.getAttribute("aria-pressed") !== "true") {
        // Scroll only the strip. A deep link must not jump the whole page.
        const strip = tile.parentElement;
        const frame = strip.getBoundingClientRect();
        const rect = tile.getBoundingClientRect();
        if (rect.left < frame.left || rect.right > frame.right) {
          strip.scrollLeft += rect.left - frame.left + (rect.width - frame.width) / 2;
        }
      }
      tile.setAttribute("aria-pressed", String(active));
    }
    root.classList.toggle("kc-specific", !!id);
    if (clear) clear.hidden = !id;
    const visible = [];
    const budget = Number(max.value) * 100;
    if (firearm) root.classList.toggle("kc-compare-prices", !!budget || sort.value === "asc" || sort.value === "desc");
    if (skins) skinRows ??= listSkins();
    for (const row of skins ? skinRows : models) {
      let result = row;
      if (skins) {
        if (id && row.id !== id) continue;
        result = matchingSkin(row, terms);
        if (!result) continue;
      } else {
        const variant = id ? row.variants[id] : null;
        if (id && !variant) continue;
        row.cents = id ? variant.cents : row.original.cents;
      }
      if (!budget || (result.cents && result.cents <= budget)) visible.push(result);
    }
    if (sort.value === "name") visible.sort((a,b) => a.name.localeCompare(b.name, ru ? "ru" : "en"));
    if (!skins && sort.value === "count") visible.sort((a,b) => Object.keys(b.variants).length - Object.keys(a.variants).length);
    if (sort.value === "asc" || sort.value === "desc") visible.sort(comparePrice);
    const count = skins ? Math.ceil(visible.length / pageSize) : 1;
    page = Math.max(1, Math.min(count, page));
    const next = new Map();
    const rows = skins ? visible.slice((page - 1) * pageSize, page * pageSize) : visible;
    const cards = rows.map(row => {
      if (skins) {
        const key = row.skin.slug + (row.code || "");
        const card = skinCards.get(key) || makeSkinCard(row);
        next.set(key, card);
        return card;
      }
      if ((row.card.dataset.shown || "") !== id) {
        preview(row, id ? row.variants[id] : null);
        row.card.dataset.shown = id;
      }
      return row.card;
    });
    skinCards = next;
    showResults(cards, visible.length, count);
  }

  function showResults(cards, size, count) {
    if (cards.length !== grid.children.length || cards.some((card,i) => card !== grid.children[i])) {
      grid.replaceChildren(...cards);
    }
    if (resetFilters) resetFilters.disabled = !showSkins && !input.value && !fields.some(field => field.value);
    total.textContent = size;
    empty.hidden = size > 0;
    renderPages(count);
  }

  function change(push = true, target = 1) {
    page = target;
    motion.update(render);
    const url = new URL(location.href);
    if (page > 1) url.searchParams.set("page", page);
    else url.searchParams.delete("page");
    if (showSkins) url.searchParams.set("view", "skins");
    else url.searchParams.delete("view");
    for (const [key,value] of [["search",input.value.trim()], ...fields.map(el => [el.dataset.kc, el.value])]) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) history[push ? "pushState" : "replaceState"](history.state, "", url);
  }

  function restore() {
    motion.stop();
    opened?.close();
    const params = new URLSearchParams(location.search);
    input.value = params.get("search") || "";
    const requested = Number(params.get("page"));
    page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
    showSkins = !!switchView && params.get("view") === "skins";
    for (const field of fields) {
      field.value = params.get(field.dataset.kc) || "";
      if (field.selectedIndex < 0) field.selectedIndex = 0;
    }
    render();
  }
  pages.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const target = button.dataset.step ? page + Number(button.dataset.step) : Number(button.dataset.page);
    if (target === page) return;
    change(true, target);
    const title = root.querySelector("#kc-heading");
    title.focus({preventScroll:true});
    const top = Math.max(0, document.querySelector("header")?.getBoundingClientRect().bottom || 0,
      document.getElementById("PageTitle")?.getBoundingClientRect().bottom || 0);
    const delta = root.querySelector(".kc-controls").getBoundingClientRect().top - top - 12;
    if (delta < 0) window.scrollBy(0, delta);
  });
  switchView?.addEventListener("click", () => {
    if (finish) finish.value = "";
    showSkins = !root.classList.contains("kc-skins");
    if (!showSkins && !accessories) {
      input.value = "";
      color.value = "";
    }
    change();
  });
  clear?.addEventListener("click", () => { finish.value = ""; change(); finish.parentElement.querySelector(".kc-trigger").focus({preventScroll:true}); });
  input.addEventListener("input", () => change(false));
  for (const field of fields) field.addEventListener("change", () => change());
  for (const tile of tiles) tile.addEventListener("click", () => {
    finish.value = finish.value === tile.dataset.finish ? "" : tile.dataset.finish;
    change();
  });
  for (const reset of root.querySelectorAll("[data-reset]")) reset.addEventListener("click", () => {
    input.value = "";
    fields.forEach(field => field.selectedIndex = 0);
    showSkins = false;
    change();
    if (reset.closest(".kc-empty")) input.focus();
  });
  window.addEventListener("popstate", restore);
  restore();
})();
