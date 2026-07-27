/**
 * Custom item behaviour.
 *
 * Bedrock scripts only get one clean input signal - "player used item" - so
 * the Hero Gauntlet multiplexes it: Use = primary, Sneak + Use = secondary.
 * Everything else here is a consumable or a menu.
 */

import { ITEMS, COLORS, STAMINA } from "./constants.js";
import { activate } from "./abilities.js";
import { stateOf } from "./state.js";
import { openRegistry } from "./ui.js";
import { grantQuirk, rollQuirkId } from "./onboarding.js";
import { getQuirk, colorOf } from "./registry.js";
import {
  actionBar,
  damage,
  delay,
  effect,
  entityInSight,
  impulse,
  isValid,
  particle,
  safe,
  sound,
  tell,
  title
} from "./compat.js";
import { normalize, sub } from "./util.js";

function consumeMainhand(player) {
  safe(() => {
    const equippable = player.getComponent("minecraft:equippable");
    const item = equippable?.getEquipment("Mainhand");
    if (!item) return;
    if (item.amount > 1) {
      item.amount -= 1;
      equippable.setEquipment("Mainhand", item);
    } else {
      equippable.setEquipment("Mainhand", undefined);
    }
  }, "consume");
}

const handlers = {
  [ITEMS.gauntlet](player) {
    activate(player, player.isSneaking ? "secondary" : "primary");
  },

  [ITEMS.registry](player) {
    const state = stateOf(player);
    openRegistry(player, state);
  },

  [ITEMS.serum](player) {
    const state = stateOf(player);
    const previous = state.quirkId;
    let next = rollQuirkId();
    // A serum that hands you the same quirk feels broken, so reroll once.
    if (next === previous) next = rollQuirkId();

    grantQuirk(player, state, next);
    consumeMainhand(player);
    particle(player.dimension, "minecraft:totem_particle", player.location);
    sound(player.dimension, "random.glass", player.location);
    tell(
      player,
      `${COLORS.dim}Quirk Serum: ${colorOf(getQuirk(previous))}${getQuirk(previous)?.name ?? previous}` +
        ` ${COLORS.dim}→ ${colorOf(getQuirk(next))}${getQuirk(next)?.name ?? next}`
    );
  },

  [ITEMS.license](player) {
    const state = stateOf(player);
    if (state.rank >= STAMINA.maxRank) {
      tell(player, `${COLORS.dim}You are already the Number One Hero.`);
      return;
    }
    state.rank = state.rank + 1;
    state.stamina = state.maxStamina;
    consumeMainhand(player);
    title(player, `${COLORS.accent}Hero Rank Up`, `${COLORS.dim}Max stamina ${state.maxStamina}`);
    sound(player.dimension, "random.levelup", player.location);
  },

  [ITEMS.energyDrink](player) {
    const state = stateOf(player);
    state.restoreStamina(60);
    state.recover();
    effect(player, "regeneration", 100, 0);
    effect(player, "speed", 200, 0);
    consumeMainhand(player);
    sound(player.dimension, "random.burp", player.location);
    actionBar(player, `${COLORS.good}+60 stamina`);
  },

  [ITEMS.captureWeapon](player) {
    const target = entityInSight(player, 20);
    if (!target || !isValid(target)) {
      actionBar(player, `${COLORS.dim}Nothing in range.`);
      return;
    }
    const pull = normalize(sub(player.location, target.location));
    impulse(target, { x: pull.x * 2.0, y: 0.3, z: pull.z * 2.0 });
    effect(target, "slowness", 100, 4);
    effect(target, "weakness", 100, 1);
    damage(target, 1, player);
    particle(player.dimension, "minecraft:basic_smoke_particle", target.location);
    sound(player.dimension, "mob.wither.shoot", player.location, { pitch: 2.0, volume: 0.4 });
    actionBar(player, `${COLORS.info}Captured.`);
  },

  [ITEMS.trigger](player) {
    const state = stateOf(player);
    const doseTicks = 600;
    state.setCooldown("boost", doseTicks);
    state.restoreStamina(state.maxStamina);
    effect(player, "strength", doseTicks, 1);
    effect(player, "speed", doseTicks, 1);
    effect(player, "resistance", doseTicks, 0);
    consumeMainhand(player);
    sound(player.dimension, "mob.wither.spawn", player.location, { volume: 0.5, pitch: 1.6 });
    title(player, `${COLORS.bad}TRIGGER`, `${COLORS.dim}Quirk output ×1.6 for 30s`);

    // The crash. Non-negotiable, and worse than the high.
    delay(doseTicks, () => {
      const after = stateOf(player);
      after.stamina = 0;
      after.exhaust(160);
      after.lockQuirk(200, "Trigger withdrawal.");
      effect(player, "nausea", 300, 1);
      effect(player, "slowness", 300, 2);
      effect(player, "weakness", 300, 2);
      damage(player, 6, undefined);
      tell(player, `${COLORS.bad}The Trigger wears off. Your body is wrecked.`);
    });
  }
};

/** @returns {boolean} true if the item was one of ours */
export function handleItemUse(player, itemStack) {
  const handler = handlers[itemStack?.typeId];
  if (!handler) return false;
  try {
    handler(player);
  } catch (err) {
    console.warn(`[PlusUltra] item ${itemStack.typeId} failed: ${err}`);
  }
  return true;
}

export const CUSTOM_ITEM_IDS = Object.keys(handlers);
