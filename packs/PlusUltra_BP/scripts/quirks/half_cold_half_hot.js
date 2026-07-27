/**
 * Half-Cold Half-Hot.
 *
 * The signature mechanic is the *heat meter* (state.heat, -100..+100). Ice
 * pushes it negative, flame pushes it positive, and it drifts back to zero on
 * its own. Lean on one side and you freeze or overheat — exactly Todoroki's
 * problem. Alternating the two sides is both the safest and the strongest way
 * to play.
 */

import { registerQuirk } from "../core/registry.js";
import {
  damage,
  effect,
  nearbyEntities,
  particle,
  particleTrail,
  sound,
  safe
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { add, clamp, normalize, raySamples, sub } from "../core/util.js";

const FREEZABLE_REPLACE = new Set([
  "minecraft:air",
  "minecraft:water",
  "minecraft:flowing_water",
  "minecraft:short_grass",
  "minecraft:tallgrass",
  "minecraft:fire"
]);

function heatLabel(heat) {
  if (heat <= -70) return `${COLORS.info}FROSTBITE §7${Math.round(heat)}`;
  if (heat >= 70) return `${COLORS.bad}OVERHEATING §7${Math.round(heat)}`;
  if (heat < -20) return `§bCold §7${Math.round(heat)}`;
  if (heat > 20) return `§6Hot §7${Math.round(heat)}`;
  return `${COLORS.good}Balanced`;
}

export default registerQuirk({
  id: "half_cold_half_hot",
  name: "Half-Cold Half-Hot",
  rarity: "legendary",
  category: "Transformation",
  description:
    "Ice from the right side, flame from the left. Overusing one side freezes or cooks you — alternate to stay balanced.",

  primary: {
    name: "Ice Wall",
    description:
      "A glacier erupts along your line of sight: freezes and damages everything caught in it. Cools your heat meter.",
    cost: 20,
    cooldown: 40,
    run(ctx) {
      const dir = normalize(ctx.view);
      const reach = 10 * (0.7 + 0.3 * ctx.state.masteryRatio);
      const points = raySamples(ctx.eye, dir, reach, 0.8);

      for (const point of points) {
        particle(ctx.dimension, "minecraft:ice_evaporation_emitter", point);
        // Build a low wall of ice on solid ground beneath the ray.
        for (let dy = 0; dy < 2; dy++) {
          const cell = { x: Math.floor(point.x), y: Math.floor(point.y) + dy, z: Math.floor(point.z) };
          safe(() => {
            const block = ctx.dimension.getBlock(cell);
            const below = ctx.dimension.getBlock({ ...cell, y: cell.y - 1 });
            if (!block || !below) return;
            if (!FREEZABLE_REPLACE.has(block.typeId)) return;
            if (below.isAir && dy === 0) return;
            block.setType("minecraft:ice");
          }, "ice-wall");
        }
      }

      for (const entity of nearbyEntities(ctx.player, reach)) {
        const facing = normalize(sub(entity.location, ctx.origin));
        if (facing.x * dir.x + facing.y * dir.y + facing.z * dir.z < 0.4) continue;
        damage(entity, 6 * ctx.power, ctx.player);
        effect(entity, "slowness", 100, 3);
        effect(entity, "weakness", 100, 1);
        particle(ctx.dimension, "minecraft:ice_evaporation_emitter", entity.location);
      }

      sound(ctx.dimension, "random.glass", ctx.origin, { pitch: 0.6 });
      ctx.state.heat = ctx.state.heat - 26;
      ctx.notify(`${COLORS.info}Ice Wall — ${heatLabel(ctx.state.heat)}`);
    }
  },

  secondary: {
    name: "Flashfire Jet",
    description:
      "A jet of flame in a cone ahead. Sets targets alight. Heats your meter.",
    cost: 20,
    cooldown: 40,
    run(ctx) {
      const dir = normalize(ctx.view);
      const reach = 9 * (0.7 + 0.3 * ctx.state.masteryRatio);

      particleTrail(
        ctx.dimension,
        "minecraft:basic_flame_particle",
        raySamples(ctx.eye, dir, reach, 0.4)
      );
      particleTrail(
        ctx.dimension,
        "minecraft:mobflame_single",
        raySamples(ctx.eye, dir, reach, 1.2)
      );

      for (const entity of nearbyEntities(ctx.player, reach)) {
        const facing = normalize(sub(entity.location, ctx.origin));
        if (facing.x * dir.x + facing.y * dir.y + facing.z * dir.z < 0.4) continue;
        damage(entity, 8 * ctx.power, ctx.player);
        safe(() => entity.setOnFire(5, true), "ignite");
        particle(ctx.dimension, "minecraft:large_explosion", entity.location);
      }

      sound(ctx.dimension, "mob.blaze.shoot", ctx.origin, { pitch: 0.8 });
      ctx.state.heat = ctx.state.heat + 26;
      ctx.notify(`${COLORS.warn}Flashfire Jet — ${heatLabel(ctx.state.heat)}`);
    }
  },

  hud(ctx) {
    return heatLabel(ctx.state.heat);
  },

  /** Heat drifts home, and the extremes bite. */
  passive(ctx) {
    const heat = ctx.state.heat;
    if (heat !== 0) {
      const drift = clamp(Math.abs(heat) * 0.06 + 0.5, 0, Math.abs(heat));
      ctx.state.heat = heat > 0 ? heat - drift : heat + drift;
    }

    if (heat <= -70) {
      effect(ctx.player, "slowness", 30, 1);
      effect(ctx.player, "mining_fatigue", 30, 0);
      particle(ctx.dimension, "minecraft:ice_evaporation_emitter", ctx.origin);
      if (heat <= -92) damage(ctx.player, 1, undefined);
    } else if (heat >= 70) {
      effect(ctx.player, "weakness", 30, 0);
      particle(ctx.dimension, "minecraft:basic_smoke_particle", add(ctx.origin, { x: 0, y: 1.4, z: 0 }));
      if (heat >= 92) safe(() => ctx.player.setOnFire(2, true), "overheat");
    } else if (Math.abs(heat) < 12) {
      // Perfectly balanced: the "both sides at once" sweet spot.
      effect(ctx.player, "resistance", 30, 0);
    }
  },

  onHit(ctx, target) {
    const heat = ctx.state.heat;
    if (heat < -20) {
      effect(target, "slowness", 60, 1);
      particle(ctx.dimension, "minecraft:ice_evaporation_emitter", target.location);
    } else if (heat > 20) {
      safe(() => target.setOnFire(2, true), "onhit-ignite");
    }
  }
});

export { heatLabel };
