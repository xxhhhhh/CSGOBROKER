"use strict";

// Keys correspond to skins-list/<weapon>.json. List the individual Doppler
// phases once each, omitting aggregate listings and wear-specific aliases.
const original = [
  "Vanilla", "Fade", "Slaughter", "Case Hardened", "Crimson Web", "Blue Steel",
  "Stained", "Night", "Urban Masked", "Scorched", "Safari Mesh", "Boreal Forest", "Forest DDPAT",
];
const striped = original.map(id => id === "Night" ? "Night Stripe" : id);
const chroma = [
  "Doppler Ruby", "Doppler Sapphire", "Doppler Black Pearl",
  "Doppler Phase 1", "Doppler Phase 2", "Doppler Phase 3", "Doppler Phase 4",
  "Marble Fade", "Tiger Tooth", "Damascus Steel", "Ultraviolet", "Rust Coat",
];
const gamma = [
  "Gamma Doppler Emerald", "Gamma Doppler Phase 1", "Gamma Doppler Phase 2",
  "Gamma Doppler Phase 3", "Gamma Doppler Phase 4",
  "Lore", "Autotronic", "Black Laminate", "Bright Water", "Freehand",
];

const first = ["karambit", "m9-bayonet", "bayonet", "flip-knife", "gut-knife"];
const spectrum = ["butterfly-knife", "huntsman-knife", "bowie-knife", "falchion-knife", "shadow-daggers"];
const horizon = ["talon-knife", "stiletto-knife", "ursus-knife", "navaja-knife"];
const shatteredWeb = ["skeleton-knife", "nomad-knife", "paracord-knife", "survival-knife"];

const pools = new Map();

function register(slugs, entries) {
  for (const slug of slugs) pools.set(slug, entries);
}

function knives(models, finishes) {
  return models.flatMap(weapon => finishes.map(id => ({ weapon, id })));
}

function gloves(byModel) {
  return Object.entries(byModel).flatMap(([weapon, ids]) => ids.map(id => ({ weapon, id })));
}

register([
  "csgo-weapon-case", "csgo-weapon-case-2", "csgo-weapon-case-3",
  "esports-2013-case", "esports-2013-winter-case", "esports-2014-summer-case",
  "operation-bravo-case", "operation-phoenix-weapon-case", "operation-vanguard-weapon-case",
  "winter-offensive-weapon-case", "revolver-case",
], knives(first, original));
register(["chroma-case", "chroma-2-case", "chroma-3-case"], knives(first, chroma));
register(["gamma-case", "gamma-2-case"], knives(first, gamma));

register(["operation-breakout-weapon-case"], knives(["butterfly-knife"], original));
register(["huntsman-weapon-case"], knives(["huntsman-knife"], original));
register(["operation-wildfire-case"], knives(["bowie-knife"], original));
register(["falchion-case"], knives(["falchion-knife"], original));
register(["shadow-case"], knives(["shadow-daggers"], original));
register(["spectrum-case", "spectrum-2-case"], knives(spectrum, chroma));
register(["operation-riptide-case", "dreams-nightmares-case"], knives(spectrum, gamma));

register(["cs20-case"], knives(["classic-knife"], striped));
register(["kilowatt-case", "gallery-case"], knives(["kukri-knife"], striped));
register(["horizon-case", "danger-zone-case"], knives(horizon, striped));
register(["shattered-web-case", "fracture-case"], knives(shatteredWeb, striped));
// Prisma and Fever also include the unpainted knives.
register(["prisma-case", "prisma-2-case"], knives(horizon, [...chroma, "Vanilla"]));
register(["fever-case"], knives(shatteredWeb, [...chroma, "Vanilla"]));

register(["glove-case", "operation-hydra-case"], gloves({
  "sport-gloves": ["Pandora's Box", "Hedge Maze", "Superconductor", "Arid"],
  "specialist-gloves": ["Crimson Kimono", "Emerald Web", "Foundation", "Forest DDPAT"],
  "moto-gloves": ["Spearmint", "Cool Mint", "Boom!", "Eclipse"],
  "driver-gloves": ["Crimson Weave", "Lunar Weave", "Diamondback", "Convoy"],
  "hand-wraps": ["Slaughter", "Leather", "Spruce DDPAT", "Badlands"],
  "bloodhound-gloves": ["Charred", "Bronzed", "Guerrilla", "Snakebite"],
}));
register(["clutch-case", "revolution-case"], gloves({
  "sport-gloves": ["Vice", "Omega", "Amphibious", "Bronze Morph"],
  "specialist-gloves": ["Crimson Web", "Fade", "Mogul", "Buckshot"],
  "moto-gloves": ["Polygon", "POW!", "Transport", "Turtle"],
  "driver-gloves": ["King Snake", "Imperial Plaid", "Overtake", "Racing Green"],
  "hand-wraps": ["Duct Tape", "Cobalt Skulls", "Overprint", "Arboreal"],
  "hydra-gloves": ["Case Hardened", "Emerald", "Mangrove", "Rattler"],
}));
register(["operation-broken-fang-case", "snakebite-case", "recoil-case"], gloves({
  "sport-gloves": ["Nocts", "Slingshot", "Scarlet Shamagh", "Big Game"],
  "specialist-gloves": ["Marble Fade", "Field Agent", "Tiger Strike", "Lt. Commander"],
  "moto-gloves": ["Smoke Out", "Blood Pressure", "Finish Line", "3rd Commando Company"],
  "driver-gloves": ["Snow Leopard", "Black Tie", "Queen Jaguar", "Rezan the Red"],
  "hand-wraps": ["Desert Shamagh", "Giraffe", "Constrictor", "CAUTION!"],
  "broken-fang-gloves": ["Unhinged", "Jade", "Needle Point", "Yellow-banded"],
}));

const deadHand = require("./skins-list/presets/sealed-dead-hand-terminal-gloves.json");
register(["sealed-dead-hand-terminal"], deadHand.items.map(({ weapon, "skin-id": id }) => ({ weapon, id })));

// Genesis and pages without rare items have no separate pool. Return fresh
// entries so sorting or enriching one page cannot affect another.
function caseRarePool(slug) {
  return (pools.get(slug) || []).map(({ weapon, id }) => ({ weapon, id }));
}

module.exports = { caseRarePool };
