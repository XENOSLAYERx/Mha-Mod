/**
 * First-join quirk assignment.
 *
 * 80% of the population manifests a quirk (QUIRK_CHANCE); the other 20% are
 * Quirkless, which is a real build rather than a punishment - see
 * quirks/quirkless.js.
 */

import { QUIRK_CHANCE, COLORS } from "./constants.js";
import { rollableQuirks, getQuirk, rarityWeightOf, colorOf } from "./registry.js";
import { pickWeighted } from "./util.js";
import { sound, tell, title } from "./compat.js";

/** Weighted random quirk id, honouring rarity. */
export function rollQuirkId() {
  if (Math.random() > QUIRK_CHANCE) return "quirkless";
  const pool = rollableQuirks().map((quirk) => [quirk.id, rarityWeightOf(quirk)]);
  if (pool.length === 0) return "quirkless";
  return pickWeighted(pool);
}

/** Assign a quirk and announce it. Resets stamina to full. */
export function grantQuirk(player, state, quirkId, { announce = true } = {}) {
  const quirk = getQuirk(quirkId);
  if (!quirk) return false;

  state.quirkId = quirk.id;
  state.stamina = state.maxStamina;
  state.recover();
  state.clearCooldowns();
  state.charges = 0;
  state.heat = 0;

  if (announce) {
    title(player, `${colorOf(quirk)}${quirk.name}`, `${COLORS.dim}${quirk.category}`);
    tell(player, [
      `${COLORS.accent}=== Quirk Registered ===`,
      `${colorOf(quirk)}§l${quirk.name}${COLORS.reset} ${COLORS.dim}(${quirk.rarity})`,
      `${COLORS.reset}${quirk.description}`,
      `${COLORS.dim}Craft a Hero Gauntlet to use it. Type §f!quirk§7 for details.`
    ].join("\n"));
    sound(player.dimension, "random.levelup", player.location);
  }
  return true;
}

/** Called once per player, the first time we ever see them. */
export function ensureRegistered(player, state) {
  if (state.initialised) return false;
  state.initialised = true;
  const rolled = rollQuirkId();
  grantQuirk(player, state, rolled);
  return true;
}
