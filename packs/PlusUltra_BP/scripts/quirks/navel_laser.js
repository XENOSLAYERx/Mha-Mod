/**
 * Navel Laser — Aoyama's Naval Laser.
 *
 * A true hitscan beam: the only quirk in the pack that ignores falloff and
 * hits everything along the line. The catch is his canon weakness — fire it
 * for too long and your stomach gives out.
 */

import { registerQuirk } from "../core/registry.js";
import {
  damage,
  effect,
  isValid,
  particle,
  particleTrail,
  safe,
  sound,
  system
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { add, distance, normalize, raySamples, scale, sub } from "../core/util.js";

const TUMMY = "aoyama:strain";

/**
 * Everything within `width` blocks of the ray, out to `range`.
 * Cheap enough to run per-shot: we only scan entities already near the beam.
 */
function beamTargets(ctx, dir, range, width) {
  const origin = ctx.eye;
  const midpoint = add(origin, scale(dir, range / 2));
  const candidates = safe(
    () =>
      ctx.dimension.getEntities({
        location: midpoint,
        maxDistance: range / 2 + width + 2,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb"]
      }),
    "beam-scan"
  );
  if (!candidates) return [];

  const hits = [];
  for (const entity of candidates) {
    if (!isValid(entity) || entity.id === ctx.player.id) continue;
    const toEntity = sub(entity.location, origin);
    const along = toEntity.x * dir.x + toEntity.y * dir.y + toEntity.z * dir.z;
    if (along < 0 || along > range) continue;
    const closest = add(origin, scale(dir, along));
    if (distance(closest, entity.location) > width) continue;
    hits.push(entity);
  }
  return hits;
}

function strain(ctx, amount) {
  const current = ctx.state.flag(TUMMY, 0);
  const next = current + amount;
  ctx.state.setFlag(TUMMY, next);
  if (next >= 100) {
    ctx.state.setFlag(TUMMY, 0);
    ctx.state.lockQuirk(140, "Your stomach is in knots.");
    effect(ctx.player, "nausea", 200, 1);
    effect(ctx.player, "slowness", 140, 1);
    effect(ctx.player, "weakness", 140, 1);
    damage(ctx.player, 4, undefined);
    sound(ctx.dimension, "mob.villager.hurt", ctx.origin);
    ctx.notify(`${COLORS.bad}Tummy ache! Twinkling has consequences.`);
  }
}

export default registerQuirk({
  id: "navel_laser",
  name: "Navel Laser",
  rarity: "uncommon",
  category: "Emitter",
  description:
    "Fire a sparkling laser from your navel. Perfect accuracy at long range — and a stomach that cannot take much of it.",

  primary: {
    name: "Navel Laser",
    description: "A 30-block beam that pierces every target on the line.",
    cost: 16,
    cooldown: 35,
    run(ctx) {
      const dir = normalize(ctx.view);
      const range = 30;
      particleTrail(
        ctx.dimension,
        "minecraft:endrod",
        raySamples(ctx.eye, dir, range, 0.35)
      );
      sound(ctx.dimension, "mob.shulker.shoot", ctx.origin, { pitch: 1.4 });

      const hits = beamTargets(ctx, dir, range, 1.4);
      for (const entity of hits) {
        damage(entity, 8 * ctx.power, ctx.player);
        particle(ctx.dimension, "minecraft:critical_hit_emitter", entity.location);
      }

      strain(ctx, 18);
      ctx.notify(`${COLORS.accent}✧ Navel Laser — §7${hits.length} pierced`);
    }
  },

  secondary: {
    name: "Navel Buster",
    description:
      "Overcharge into a wide 40-block lance. Devastating, and it nearly doubles your stomach strain.",
    cost: 32,
    cooldown: 120,
    run(ctx) {
      const dir = normalize(ctx.view);
      const range = 40;
      for (const point of raySamples(ctx.eye, dir, range, 0.3)) {
        particle(ctx.dimension, "minecraft:endrod", point);
        if (system.currentTick % 2 === 0) {
          particle(ctx.dimension, "minecraft:totem_particle", point);
        }
      }
      sound(ctx.dimension, "beacon.activate", ctx.origin, { pitch: 1.6 });

      const hits = beamTargets(ctx, dir, range, 2.6);
      for (const entity of hits) {
        damage(entity, 16 * ctx.power, ctx.player);
        particle(ctx.dimension, "minecraft:huge_explosion_emitter", entity.location);
      }

      strain(ctx, 42);
      ctx.notify(`${COLORS.accent}✧ NAVEL BUSTER — §7${hits.length} obliterated`);
    }
  },

  hud(ctx) {
    const strainLevel = Math.round(ctx.state.flag(TUMMY, 0));
    if (strainLevel <= 0) return undefined;
    const color = strainLevel > 70 ? COLORS.bad : strainLevel > 40 ? COLORS.warn : COLORS.dim;
    return `${color}Strain ${strainLevel}%`;
  },

  passive(ctx) {
    // Strain settles while you hold fire.
    const current = ctx.state.flag(TUMMY, 0);
    if (current > 0) ctx.state.setFlag(TUMMY, Math.max(0, current - 1.2));
    if (current > 60) {
      effect(ctx.player, "nausea", 30, 0);
      particle(ctx.dimension, "minecraft:villager_angry", add(ctx.origin, { x: 0, y: 1.2, z: 0 }));
    }
  }
});
