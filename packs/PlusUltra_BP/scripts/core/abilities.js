/**
 * The activation pipeline every ability goes through:
 *
 *   quirk present? -> not exhausted? -> off cooldown? -> stamina affordable?
 *   -> run -> award mastery XP  (or refund everything if `run` returns false)
 */

import { MASTERY, COLORS } from "./constants.js";
import { getQuirk, colorOf } from "./registry.js";
import { stateOf } from "./state.js";
import {
  actionBar,
  eyeLocation,
  isValid,
  sound,
  tell,
  title,
  viewDirection
} from "./compat.js";
import { ticksToSeconds } from "./util.js";

/** Build the context object handed to every ability / passive callback. */
export function makeContext(player, state, quirk) {
  return {
    player,
    state,
    quirk,
    dimension: player.dimension,
    get origin() {
      return player.location;
    },
    get eye() {
      return eyeLocation(player);
    },
    get view() {
      return viewDirection(player);
    },
    /** Mastery-scaled damage / range / duration multiplier. */
    power: state.powerMultiplier,
    mastery: state.mastery,
    /** Shorthand for scaling a base number by mastery. */
    scaled(base) {
      return base * state.powerMultiplier;
    },
    notify(text) {
      actionBar(player, text);
    },
    say(text) {
      tell(player, text);
    }
  };
}

export function abilityCost(state, ability) {
  return Math.max(0, Math.round(ability.cost * state.costMultiplier));
}

export function abilityCooldown(state, ability) {
  return Math.max(0, Math.round(ability.cooldown * state.cooldownMultiplier));
}

/**
 * @param {import("@minecraft/server").Player} player
 * @param {"primary"|"secondary"} slot
 */
export function activate(player, slot) {
  if (!isValid(player)) return;
  const state = stateOf(player);
  const quirk = getQuirk(state.quirkId);

  if (!quirk) {
    actionBar(player, `${COLORS.bad}Unknown quirk: ${state.quirkId}`);
    return;
  }

  const ability = quirk[slot];
  if (!ability) {
    actionBar(player, `${COLORS.dim}${quirk.name} has no ${slot} ability.`);
    return;
  }

  if (state.quirkLock > 0) {
    actionBar(player, `${COLORS.bad}${state.quirkLockReason} §7(${ticksToSeconds(state.quirkLock)})`);
    sound(player.dimension, "mob.blaze.hit", player.location);
    return;
  }

  if (state.isExhausted) {
    actionBar(player, `${COLORS.bad}Quirk Exhaustion — your body will not respond.`);
    sound(player.dimension, "note.bass", player.location);
    return;
  }

  const key = `${quirk.id}:${slot}`;
  const remaining = state.cooldownRemaining(key);
  if (remaining > 0) {
    actionBar(player, `${COLORS.warn}${ability.name} recharging ${ticksToSeconds(remaining)}`);
    return;
  }

  const cost = abilityCost(state, ability);
  if (!state.spendStamina(cost)) {
    actionBar(
      player,
      `${COLORS.bad}Not enough stamina (${Math.floor(state.stamina)}/${cost})`
    );
    sound(player.dimension, "note.bass", player.location);
    return;
  }

  const cooldown = abilityCooldown(state, ability);
  state.setCooldown(key, cooldown);

  const ctx = makeContext(player, state, quirk);
  let result;
  try {
    result = ability.run(ctx);
  } catch (err) {
    console.warn(`[PlusUltra] ${quirk.id}.${slot} threw: ${err}`);
    result = false;
  }

  if (result === false) {
    // Ability declined (no target, wrong conditions...). Give it all back.
    state.restoreStamina(cost);
    state.clearCooldown(key);
    return;
  }

  const levelled = state.addXp(MASTERY.xpPerUse);
  if (levelled) {
    title(
      player,
      `${colorOf(quirk)}${quirk.name}`,
      `${COLORS.accent}Mastery ${levelled}${levelled >= MASTERY.max ? " — MAXED" : ""}`
    );
    sound(player.dimension, "random.levelup", player.location);
  }
}

/** Fire a quirk's melee rider, if it has one. */
export function triggerOnHit(player, target) {
  const state = stateOf(player);
  const quirk = getQuirk(state.quirkId);
  if (!quirk?.onHit || state.isExhausted) return;
  try {
    quirk.onHit(makeContext(player, state, quirk), target);
  } catch (err) {
    console.warn(`[PlusUltra] ${quirk.id}.onHit threw: ${err}`);
  }
}

/** Fire a quirk's damage-taken rider, if it has one. */
export function triggerOnHurt(player, event) {
  const state = stateOf(player);
  const quirk = getQuirk(state.quirkId);
  if (!quirk?.onHurt) return;
  try {
    quirk.onHurt(makeContext(player, state, quirk), event);
  } catch (err) {
    console.warn(`[PlusUltra] ${quirk.id}.onHurt threw: ${err}`);
  }
}

/** Fire a quirk's passive. Called by the engine loop. */
export function triggerPassive(player, state) {
  const quirk = getQuirk(state.quirkId);
  if (!quirk?.passive) return;
  try {
    quirk.passive(makeContext(player, state, quirk));
  } catch (err) {
    console.warn(`[PlusUltra] ${quirk.id}.passive threw: ${err}`);
  }
}
