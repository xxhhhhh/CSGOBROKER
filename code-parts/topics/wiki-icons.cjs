"use strict";

const icons = {
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  expand: '<path d="M8.5 4H5a1 1 0 0 0-1 1v3.5M15.5 4H19a1 1 0 0 1 1 1v3.5M20 15.5V19a1 1 0 0 1-1 1h-3.5M8.5 20H5a1 1 0 0 1-1-1v-3.5"/>',
  arrow: '<path d="m9 6 6 6-6 6"/>',
  open: '<path d="M5 19 19 5M6 5h13v13"/>',
  people: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a7 5 0 0 1 14 0v2m1-17a4 4 0 0 1 0 8m1 3q4 1 4 5v1"/>',
  trophy: '<path d="M6 3h12v5c0 5-2.7 8-6 8S6 13 6 8zM6 5H2q0 7 6 7M18 5h4q0 7-6 7M12 16v5m-4 0h8"/>',
  sticker: '<path d="M12 2a10 10 0 1 0 0 20l10-10A10 10 0 0 0 12 2Zm0 20v-6a4 4 0 0 1 4-4h6"/><path d="M7 10a5 5 0 0 1 4-4"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  palette: '<path d="M13 21a9.5 9.5 0 1 1 8.5-10c0 5-3 5-6 5-4 0 2 5-2.5 5Z"/><circle cx="7" cy="11" r=".7"/><circle cx="11" cy="7" r=".7"/><circle cx="16" cy="9" r=".7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.4"/>',
  layers: '<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2.5 7M3 4v7h7"/>',
  sort: '<path d="M3 6h12M3 11h9M3 16h6M18 5v15m-4-4 4 4 4-4"/>',
  price: '<path d="M3 4v8l9 9 9-9-9-9H4a1 1 0 0 0-1 1zM8 8h.3"/>',
  gem: '<path d="M7 4h10l5 6-10 11L2 10zM2 10h20M12 21 8.5 10 12 4l3.5 6L12 21"/>',
  gauge: '<path d="M3.3 18a10 10 0 1 1 17.4 0H3.3ZM12 6v1M6.5 8.5l.8.8M12 14l5-5"/><circle cx="12" cy="14" r="1"/>',
  language: '<path class="lang-en" d="M2 12 6 2l4 10M3.3 9h5.4"/><path class="lang-ru" d="M21 22V12h-5a3 3 0 0 0 0 6h5m-5 0-3.5 4"/><path class="lang-swap" d="M14 3a7 7 0 0 1 7 5m0-4v4h-4M10 21a7 7 0 0 1-7-5m0 4v-4h4"/>',
  sparkles: '<path d="M10 3c.8 6.7 2.3 8.2 9 9-6.7.8-8.2 2.3-9 9-.8-6.7-2.3-8.2-9-9 6.7-.8 8.2-2.3 9-9ZM19 2v5m-2.5-2.5h5M19 17v4m-2-2h4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
};

function icon(key, size) {
  const dimensions = size ? ` width="${size}" height="${size}"` : "";
  return `<svg class="wh-icon" aria-hidden="true"${dimensions} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[key]}</svg>`;
}

module.exports = icon;
