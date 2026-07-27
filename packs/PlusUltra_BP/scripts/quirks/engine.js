/**
 * Engine — Iida's calf-mounted exhausts.
 *
 * Pure movement. Recipro Burst is the fastest thing in the pack for three
 * seconds and then strands you completely; Torque Over is the reliable
 * everyday dash. Both are useless with an empty tank, so Engine players learn
 * to bank stamina.
 */

import { registerQuirk } from "../core/registry.js";
import {
  damage,
  delay,
  effect,
  impulse,
  nearbyEntities,
  particle,
  sound
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { add, normalize } from "../core/util.js";

export default registerQuirk({
  id: "engine",
  name: "Engine",
  rarity: "uncommon",
  category: "Mutant",
  description:
    "Exhaust pipes in your calves. Unmatched ground speed — but burn the throttle and the engine stalls.",

  primary: {
    name: "Recipro Burst",
    description:
      "Redline for 4s: Speed V, Jump Boost II, no fall damage. Then the engine stalls for 4s.",
    cost: 30,
    cooldown: 300,
    run(ctx) {
      const burst = 80;
      effect(ctx.player, "speed", burst, 4);
      effect(ctx.player, "jump_boost", burst, 1);
      effect(ctx.player, "slow_falling", burst, 0);
      effect(ctx.player, "haste", burst, 1);
      sound(ctx.dimension, "mob.enderdragon.flap", ctx.origin, { pitch: 2.0 });
      ctx.notify(`${COLORS.info}RECIPRO BURST!`);

      // The stall. Mastery shortens it but never removes it.
      const stall = Math.round(80 * (1 - 0.5 * ctx.state.masteryRatio));
      delay(burst, () => {
        effect(ctx.player, "slowness", stall, 2);
        effect(ctx.player, "mining_fatigue", stall, 1);
        particle(ctx.player.dimension, "minecraft:basic_smoke_particle", ctx.player.location);
        sound(ctx.player.dimension, "random.fizz", ctx.player.location);
        ctx.notify(`${COLORS.bad}Engine stalled — cooling down.`);
      });
    }
  },

  secondary: {
    name: "Torque Over",
    description: "A short, sharp dash where you are looking. Bowls over anyone in the way.",
    cost: 10,
    cooldown: 25,
    run(ctx) {
      const dir = normalize(ctx.view);
      impulse(ctx.player, {
        x: dir.x * 2.6 * ctx.power,
        y: Math.max(0.25, dir.y * 1.2 + 0.2),
        z: dir.z * 2.6 * ctx.power
      });
      effect(ctx.player, "slow_falling", 40, 0);
      particle(ctx.dimension, "minecraft:basic_smoke_particle", ctx.origin);
      sound(ctx.dimension, "mob.horse.leather", ctx.origin, { pitch: 1.8 });

      for (const entity of nearbyEntities(ctx.player, 2.5)) {
        damage(entity, 3 * ctx.power, ctx.player);
      }
      ctx.notify(`${COLORS.info}Torque Over!`);
    }
  },

  /** Engines idle high: a permanent edge while sprinting on the ground. */
  passive(ctx) {
    if (ctx.player.isSprinting && ctx.player.isOnGround) {
      effect(ctx.player, "speed", 20, 0);
      particle(
        ctx.dimension,
        "minecraft:basic_smoke_particle",
        add(ctx.origin, { x: 0, y: 0.2, z: 0 })
      );
    }
  },

  onHit(ctx, target) {
    if (!ctx.player.isSprinting) return;
    damage(target, 2 * ctx.power, ctx.player);
    particle(ctx.dimension, "minecraft:critical_hit_emitter", add(target.location, { x: 0, y: 1, z: 0 }));
  }
});
