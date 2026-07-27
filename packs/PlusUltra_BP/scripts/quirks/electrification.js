/**
 * Electrification — Kaminari's discharge.
 *
 * High area damage with a self-inflicted failure state: push past your
 * wattage and you short out (Nausea + Slowness + no abilities for a while).
 * "Whey!"
 */

import { registerQuirk } from "../core/registry.js";
import {
  damage,
  effect,
  entityInSight,
  isValid,
  nearbyEntities,
  particle,
  safe,
  sound,
  system
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { distance } from "../core/util.js";

const SHORTED_KEY = "shorted";

function shortOut(ctx, ticks) {
  ctx.state.setCooldown(SHORTED_KEY, ticks);
  ctx.state.lockQuirk(ticks, "Short-circuited — wheyyy...");
  effect(ctx.player, "nausea", ticks, 1);
  effect(ctx.player, "slowness", ticks, 1);
  effect(ctx.player, "weakness", ticks, 2);
  sound(ctx.dimension, "random.fizz", ctx.origin);
  ctx.notify(`${COLORS.bad}Short-circuited — wheyyy...`);
}

export default registerQuirk({
  id: "electrification",
  name: "Electrification",
  rarity: "rare",
  category: "Emitter",
  description:
    "Discharge electricity from your whole body. Enormous crowd control — until you exceed your wattage and short out.",

  primary: {
    name: "Indiscriminate Shock",
    description:
      "Discharge in a 10-block sphere, arcing to everything around you. Overuse risks a short-circuit.",
    cost: 24,
    cooldown: 60,
    run(ctx) {
      const radius = 10;
      const targets = nearbyEntities(ctx.player, radius);

      particle(ctx.dimension, "minecraft:electric_spark_particle", ctx.origin);
      sound(ctx.dimension, "item.trident.thunder", ctx.origin, { volume: 0.8 });

      for (const entity of targets) {
        const falloff = 1 - distance(entity.location, ctx.origin) / (radius + 2);
        damage(entity, 9 * ctx.power * Math.max(0.3, falloff), ctx.player);
        effect(entity, "slowness", 60, 2);
        effect(entity, "weakness", 60, 1);
        particle(ctx.dimension, "minecraft:electric_spark_particle", entity.location);
      }

      // Wattage overload. Mastery makes you a better insulator.
      const overloadChance = 0.35 * (1 - ctx.state.masteryRatio) + (targets.length > 5 ? 0.15 : 0);
      if (Math.random() < overloadChance) shortOut(ctx, 120);
      else ctx.notify(`${COLORS.accent}Indiscriminate Shock — §7${targets.length} zapped`);
    }
  },

  secondary: {
    name: "Lightning Spear",
    description:
      "Call a bolt down on the entity in your crosshair. Single target, no overload risk.",
    cost: 18,
    cooldown: 70,
    run(ctx) {
      const target = entityInSight(ctx.player, 30);
      if (!target || !isValid(target)) {
        ctx.notify(`${COLORS.dim}No target in sight.`);
        return false;
      }
      safe(
        () => ctx.dimension.spawnEntity("minecraft:lightning_bolt", target.location),
        "lightning"
      );
      damage(target, 10 * ctx.power, ctx.player);
      effect(target, "slowness", 80, 2);
      particle(ctx.dimension, "minecraft:electric_spark_particle", target.location);
      ctx.notify(`${COLORS.accent}Lightning Spear!`);
    }
  },

  hud(ctx) {
    const shorted = ctx.state.cooldownRemaining(SHORTED_KEY);
    return shorted > 0 ? `${COLORS.bad}SHORTED ${Math.ceil(shorted / 20)}s` : undefined;
  },

  passive(ctx) {
    // Still shorted out? Keep the player visibly fried.
    if (ctx.state.cooldownRemaining(SHORTED_KEY) > 0) {
      particle(ctx.dimension, "minecraft:electric_spark_particle", ctx.origin);
      return;
    }
    // Charged body: a faint arc while sprinting, and immunity to lightning.
    if (ctx.player.isSprinting && system.currentTick % 20 === 0) {
      particle(ctx.dimension, "minecraft:electric_spark_particle", ctx.origin);
    }
  },

  onHit(ctx, target) {
    if (ctx.state.cooldownRemaining(SHORTED_KEY) > 0) return;
    damage(target, 1.5 * ctx.power, ctx.player);
    effect(target, "slowness", 30, 0);
    particle(ctx.dimension, "minecraft:electric_spark_particle", target.location);
  },

  /** Electricity grounds through the user, so lightning damage is halved. */
  onHurt(ctx, event) {
    if (event?.damageSource?.cause !== "lightning") return;
    ctx.state.restoreStamina(15);
    ctx.notify(`${COLORS.accent}Absorbed the charge.`);
  }
});
