/**
 * Erasure — Eraser Head.
 *
 * The counter-pick. No damage of its own; it exists to switch other people
 * off. Against players it applies a real quirk lock (see PlayerState.lockQuirk);
 * against mobs it strips buffs and cripples them.
 *
 * The canon limiter is dry eyes: every consecutive use without a pause makes
 * the next one shorter, until you are forced to blink.
 */

import { registerQuirk } from "../core/registry.js";
import {
  damage,
  effect,
  entityInSight,
  impulse,
  isValid,
  particle,
  safe,
  sound,
  system,
  tell
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { clamp, normalize, sub, ticksToSeconds } from "../core/util.js";
import { stateOf } from "../core/state.js";

const DRYNESS = "erasure:dryness";
const LAST_USE = "erasure:last_use";

const STRIPPED_EFFECTS = [
  "speed",
  "strength",
  "resistance",
  "jump_boost",
  "regeneration",
  "invisibility",
  "fire_resistance",
  "haste",
  "absorption",
  "levitation",
  "slow_falling",
  "night_vision",
  "conduit_power",
  "health_boost"
];

function dryness(state) {
  // Dryness decays about one point per second of not staring.
  const last = state.flag(LAST_USE, 0);
  const decayed = Math.floor((system.currentTick - last) / 20);
  return clamp(state.flag(DRYNESS, 0) - decayed, 0, 5);
}

export default registerQuirk({
  id: "erasure",
  name: "Erasure",
  rarity: "legendary",
  category: "Emitter",
  description:
    "Look at someone and their quirk stops working. Deals no damage on its own — it just takes everyone else's toys away. Blink and it ends.",

  primary: {
    name: "Erasure",
    description:
      "Lock the quirk of the player in your crosshair, or strip every buff off a mob. Each use in quick succession is shorter than the last.",
    cost: 20,
    cooldown: 60,
    run(ctx) {
      const target = entityInSight(ctx.player, 30);
      if (!target || !isValid(target)) {
        ctx.notify(`${COLORS.dim}Nothing in your line of sight.`);
        return false;
      }

      const dry = dryness(ctx.state);
      const baseDuration = Math.round(160 * ctx.power);
      const duration = Math.max(30, Math.round(baseDuration * (1 - dry * 0.15)));

      particle(ctx.dimension, "minecraft:basic_smoke_particle", target.location);
      sound(ctx.dimension, "mob.enderdragon.growl", ctx.origin, { volume: 0.4, pitch: 1.8 });

      for (const id of STRIPPED_EFFECTS) safe(() => target.removeEffect(id), "strip");

      if (target.typeId === "minecraft:player") {
        const targetState = stateOf(target);
        targetState.lockQuirk(duration, "ERASED — Eraser Head is watching.");
        tell(target, `${COLORS.bad}Your quirk has been erased for ${ticksToSeconds(duration)}.`);
      } else {
        effect(target, "weakness", duration, 2);
        effect(target, "slowness", duration, 1);
        effect(target, "mining_fatigue", duration, 2);
      }

      ctx.state.setFlag(DRYNESS, dry + 1);
      ctx.state.setFlag(LAST_USE, system.currentTick);

      if (dry + 1 >= 5) {
        effect(ctx.player, "blindness", 60, 0);
        ctx.state.setFlag(DRYNESS, 0);
        ctx.notify(`${COLORS.warn}Eyes too dry — forced blink.`);
      } else {
        ctx.notify(
          `${COLORS.info}ERASED §7${ticksToSeconds(duration)}${dry > 0 ? ` §8(dryness ${dry + 1}/5)` : ""}`
        );
      }
    }
  },

  secondary: {
    name: "Binding Cloth",
    description:
      "Snap the capture weapon out: drags the target to you and roots them in place.",
    cost: 16,
    cooldown: 50,
    run(ctx) {
      const target = entityInSight(ctx.player, 24);
      if (!target || !isValid(target)) {
        ctx.notify(`${COLORS.dim}No target for the capture weapon.`);
        return false;
      }
      const pull = normalize(sub(ctx.origin, target.location));
      impulse(target, { x: pull.x * 2.4, y: 0.35, z: pull.z * 2.4 });
      effect(target, "slowness", Math.round(80 * ctx.power), 5);
      effect(target, "weakness", Math.round(80 * ctx.power), 1);
      damage(target, 2, ctx.player);
      particle(ctx.dimension, "minecraft:basic_smoke_particle", target.location);
      sound(ctx.dimension, "mob.wither.shoot", ctx.origin, { pitch: 1.9, volume: 0.5 });
      ctx.notify(`${COLORS.info}Captured!`);
    }
  },

  hud(ctx) {
    const dry = dryness(ctx.state);
    return dry > 0 ? `${COLORS.warn}Dry eyes ${dry}/5` : undefined;
  },

  /** Underground hero: comfortable in the dark, and reads the room. */
  passive(ctx) {
    if (ctx.player.isSneaking) {
      effect(ctx.player, "night_vision", 240, 0);
      effect(ctx.player, "speed", 30, 0);
    }
    if (system.currentTick % 40 === 0 && dryness(ctx.state) > 0) {
      particle(ctx.dimension, "minecraft:basic_smoke_particle", ctx.eye);
    }
  }
});
