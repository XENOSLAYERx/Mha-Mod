/**
 * Quirk registry.
 *
 * A quirk is a plain object; adding one is a single import in
 * `scripts/quirks/index.js`. Nothing else in the codebase needs to know it
 * exists. See docs/DEVELOPMENT.md.
 *
 * @typedef {object} Ability
 * @property {string}   name
 * @property {string}   description
 * @property {number}   cost      Stamina at mastery 1.
 * @property {number}   cooldown  Ticks at mastery 1.
 * @property {(ctx: AbilityContext) => boolean|void} run
 *           Return `false` to abort - the cost and cooldown are refunded.
 *
 * @typedef {object} Quirk
 * @property {string}  id
 * @property {string}  name
 * @property {string}  description
 * @property {"common"|"uncommon"|"rare"|"legendary"} rarity
 * @property {string}  category   Emitter / Transformation / Mutant.
 * @property {Ability} primary
 * @property {Ability} secondary
 * @property {(ctx: PassiveContext) => void} [passive]  Every engine tick.
 * @property {(ctx: AbilityContext, target: import("@minecraft/server").Entity) => void} [onHit]
 * @property {(ctx: AbilityContext, event: object) => void} [onHurt]
 */

const quirks = new Map();

export const RARITY_WEIGHT = {
  common: 30,
  uncommon: 18,
  rare: 9,
  legendary: 2
};

export const RARITY_COLOR = {
  common: "§f",
  uncommon: "§a",
  rare: "§b",
  legendary: "§6"
};

export function registerQuirk(quirk) {
  if (!quirk || !quirk.id) throw new Error("Quirk needs an id");
  if (quirks.has(quirk.id)) throw new Error(`Duplicate quirk id: ${quirk.id}`);
  quirks.set(quirk.id, quirk);
  return quirk;
}

export function getQuirk(id) {
  return quirks.get(id);
}

export function allQuirks() {
  return [...quirks.values()];
}

/** Every quirk that can be rolled or granted (excludes `quirkless`). */
export function rollableQuirks() {
  return allQuirks().filter((q) => q.id !== "quirkless" && q.rollable !== false);
}

export function quirkIds() {
  return allQuirks().map((q) => q.id);
}

export function rarityWeightOf(quirk) {
  return RARITY_WEIGHT[quirk.rarity] ?? RARITY_WEIGHT.common;
}

export function colorOf(quirk) {
  return RARITY_COLOR[quirk?.rarity] ?? "§f";
}
