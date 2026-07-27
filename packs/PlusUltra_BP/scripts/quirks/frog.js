/**
 * Frog — Tsuyu's Froppy.
 *
 * The utility/traversal pick. Weakest raw damage in the pack, best kit: wall
 * cling, a grappling tongue that works on entities *and* terrain, water
 * mastery, and a toxin that softens anything up for your team.
 */

import { registerQuirk } from "../core/registry.js";
import {
  blockInSight,
  damage,
  effect,
  entityInSight,
  impulse,
  isValid,
  nearbyEntities,
  particle,
  particleTrail,
  safe,
  sound
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { add, distance, normalize, raySamples, scale, sub } from "../core/util.js";

export default registerQuirk({
  id: "frog",
  name: "Frog",
  rarity: "common",
  category: "Mutant",
  description:
    "Everything a frog can do. Cling to walls, breathe underwater, jump like a spring, and grapple with a prehensile tongue.",

  primary: {
    name: "Tongue Grapple",
    description:
      "Whip out your tongue: yanks an entity to you, or yanks you to the block you are aiming at.",
    cost: 10,
    cooldown: 25,
    run(ctx) {
      const target = entityInSight(ctx.player, 22);
      if (target && isValid(target)) {
        const pull = normalize(sub(ctx.origin, target.location));
        particleTrail(
          ctx.dimension,
          "minecraft:villager_happy",
          raySamples(ctx.eye, sub(target.location, ctx.eye), distance(ctx.eye, target.location), 0.5)
        );
        impulse(target, {
          x: pull.x * 2.0 * ctx.power,
          y: 0.45,
          z: pull.z * 2.0 * ctx.power
        });
        damage(target, 3 * ctx.power, ctx.player);
        sound(ctx.dimension, "mob.slime.small", ctx.origin, { pitch: 1.4 });
        ctx.notify(`${COLORS.good}Tongue Grapple — reeled in!`);
        return;
      }

      const blockHit = blockInSight(ctx.player, 22);
      if (!blockHit) {
        ctx.notify(`${COLORS.dim}Nothing to grab.`);
        return false;
      }
      const anchor = add(blockHit.block.location, { x: 0.5, y: 0.5, z: 0.5 });
      const toAnchor = normalize(sub(anchor, ctx.origin));
      particleTrail(
        ctx.dimension,
        "minecraft:villager_happy",
        raySamples(ctx.eye, sub(anchor, ctx.eye), distance(ctx.eye, anchor), 0.5)
      );
      impulse(ctx.player, {
        x: toAnchor.x * 2.2 * ctx.power,
        y: Math.max(0.5, toAnchor.y * 1.6 + 0.35),
        z: toAnchor.z * 2.2 * ctx.power
      });
      effect(ctx.player, "slow_falling", 60, 0);
      sound(ctx.dimension, "mob.slime.small", ctx.origin, { pitch: 1.1 });
      ctx.notify(`${COLORS.good}Tongue Grapple — swing!`);
    }
  },

  secondary: {
    name: "Toxic Mucus",
    description:
      "Spray stinging mucus in a 6-block cone: poison, blindness and slowness. Barely any direct damage.",
    cost: 18,
    cooldown: 70,
    run(ctx) {
      const dir = normalize(ctx.view);
      for (const point of raySamples(ctx.eye, dir, 6, 0.5)) {
        particle(ctx.dimension, "minecraft:villager_happy", point);
        particle(ctx.dimension, "minecraft:basic_smoke_particle", point);
      }
      sound(ctx.dimension, "mob.slime.attack", ctx.origin, { pitch: 0.8 });

      let hits = 0;
      for (const entity of nearbyEntities(ctx.player, 7)) {
        const facing = normalize(sub(entity.location, ctx.origin));
        if (facing.x * dir.x + facing.y * dir.y + facing.z * dir.z < 0.3) continue;
        damage(entity, 2 * ctx.power, ctx.player);
        effect(entity, "poison", Math.round(140 * ctx.power), 1);
        effect(entity, "slowness", 120, 1);
        effect(entity, "blindness", 80, 0);
        hits += 1;
      }
      ctx.notify(`${COLORS.good}Toxic Mucus — §7${hits} coated`);
    }
  },

  passive(ctx) {
    const player = ctx.player;

    // Amphibious.
    if (player.isInWater) {
      effect(player, "water_breathing", 40, 0);
      effect(player, "conduit_power", 40, 0);
      effect(player, "speed", 40, 1);
    }

    // Springy legs on land.
    if (player.isOnGround) effect(player, "jump_boost", 40, 1);
    effect(player, "slow_falling", 30, 0);

    // Wall cling: hold sneak against a wall and you stick to it.
    if (player.isSneaking && !player.isOnGround) {
      const ahead = add(ctx.origin, scale(normalize(ctx.view), 0.9));
      const block = safe(
        () =>
          ctx.dimension.getBlock({
            x: Math.floor(ahead.x),
            y: Math.floor(ctx.origin.y + 1),
            z: Math.floor(ahead.z)
          }),
        "wall-cling"
      );
      if (block && !block.isAir && !block.isLiquid) {
        impulse(player, { x: 0, y: 0.12, z: 0 });
        effect(player, "slow_falling", 40, 0);
        particle(ctx.dimension, "minecraft:villager_happy", ctx.origin);
      }
    }
  },

  onHit(ctx, target) {
    if (Math.random() > 0.3) return;
    effect(target, "poison", 60, 0);
  }
});
