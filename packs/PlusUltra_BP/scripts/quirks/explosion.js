/**
 * Explosion — nitroglycerin-like sweat, ignited on contact.
 *
 * Design intent: the mobility/burst hybrid. AP Shot rewards aim, Blast Rush
 * turns the same resource into three-dimensional movement. Sweat builds while
 * you are warm and dry; being wet or cold weakens output.
 */

import { registerQuirk } from "../core/registry.js";
import {
  blockInSight,
  damage,
  effect,
  entityInSight,
  explode,
  impulse,
  knockback,
  nearbyEntities,
  particle,
  particleTrail,
  sound
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { add, normalize, raySamples, scale, sub, distance } from "../core/util.js";

/** Wet or submerged? Nitroglycerin sweat washes off. */
function sweatMultiplier(player) {
  if (player.isInWater) return 0.5;
  return 1;
}

export default registerQuirk({
  id: "explosion",
  name: "Explosion",
  rarity: "rare",
  category: "Emitter",
  description:
    "Secrete nitroglycerin-like sweat and detonate it. Precision blasts at range, and recoil you can ride. Water halves your output.",

  primary: {
    name: "AP Shot",
    description:
      "A tight, aimed detonation at whatever your crosshair lands on, up to 28 blocks.",
    cost: 22,
    cooldown: 45,
    run(ctx) {
      const mult = ctx.power * sweatMultiplier(ctx.player);
      const target = entityInSight(ctx.player, 28);
      const blockHit = blockInSight(ctx.player, 28);
      const impact =
        target?.location ??
        (blockHit ? add(blockHit.block.location, { x: 0.5, y: 0.5, z: 0.5 }) : undefined) ??
        add(ctx.eye, scale(normalize(ctx.view), 24));

      particleTrail(
        ctx.dimension,
        "minecraft:basic_flame_particle",
        raySamples(ctx.eye, sub(impact, ctx.eye), distance(ctx.eye, impact), 0.7)
      );
      particle(ctx.dimension, "minecraft:huge_explosion_emitter", impact);
      sound(ctx.dimension, "random.explode", impact, { pitch: 1.3 });

      explode(ctx.dimension, impact, 2.2 * mult, { source: ctx.player });
      for (const entity of ctx.dimension.getEntities({
        location: impact,
        maxDistance: 3.5,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb"]
      })) {
        if (entity.id === ctx.player.id) continue;
        damage(entity, 9 * mult, ctx.player);
        knockback(entity, sub(entity.location, impact), 1.6 * mult, 0.5);
      }
      ctx.notify(`${COLORS.warn}AP Shot!${mult < 1 ? " §9(damp — half power)" : ""}`);
    }
  },

  secondary: {
    name: "Blast Rush",
    description:
      "Detonate behind you and ride the recoil where you are looking. Scorches anything you launch off.",
    cost: 14,
    cooldown: 30,
    run(ctx) {
      const mult = ctx.power * sweatMultiplier(ctx.player);
      const dir = normalize(ctx.view);
      const launch = {
        x: dir.x * 2.2 * mult,
        y: Math.max(0.55, dir.y * 1.9 * mult + 0.4),
        z: dir.z * 2.2 * mult
      };
      impulse(ctx.player, launch);
      effect(ctx.player, "slow_falling", 60, 0);

      const behind = add(ctx.origin, scale(dir, -0.8));
      particle(ctx.dimension, "minecraft:large_explosion", behind);
      sound(ctx.dimension, "random.explode", ctx.origin, { pitch: 1.7, volume: 0.8 });

      for (const entity of nearbyEntities(ctx.player, 3)) {
        damage(entity, 3 * mult, ctx.player);
        knockback(entity, sub(entity.location, ctx.origin), 1.2, 0.4);
      }
      ctx.notify(`${COLORS.warn}Blast Rush!`);
    }
  },

  /** Nitroglycerin is flammable, so its user is not. */
  passive(ctx) {
    effect(ctx.player, "fire_resistance", 40, 0);
  },

  onHit(ctx, target) {
    if (Math.random() > 0.35) return;
    particle(ctx.dimension, "minecraft:basic_flame_particle", target.location);
    try {
      target.setOnFire(3, true);
    } catch {
      /* some entities are fireproof */
    }
    damage(target, 2 * ctx.power, ctx.player);
  }
});
