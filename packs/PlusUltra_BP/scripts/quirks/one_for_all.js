/**
 * One For All — the stockpiled power passed down through nine users.
 *
 * Design intent: the highest ceiling in the pack, gated by the harshest
 * drawback. Detroit Smash recoils on the user, and the recoil only fades as
 * mastery climbs — mirroring the broken-arm years.
 */

import { registerQuirk } from "../core/registry.js";
import {
  damage,
  effect,
  explode,
  knockback,
  nearbyEntities,
  particle,
  particleTrail,
  sound,
  system
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { add, raySamples, scale, sub, normalize, distance } from "../core/util.js";

const COWL_FLAG = "ofa:cowl_until";
const COWL_TICKS = 300;

export function cowlActive(state) {
  return state.flag(COWL_FLAG, 0) > system.currentTick;
}

export default registerQuirk({
  id: "one_for_all",
  name: "One For All",
  rarity: "legendary",
  category: "Emitter / Transformation",
  description:
    "Stockpiled power from nine successors. Devastating output, matched by devastating recoil until you master it.",

  primary: {
    name: "Detroit Smash",
    description:
      "A shockwave punch in a 7-block cone. Massive damage and launch — and recoil damage to yourself.",
    cost: 34,
    cooldown: 90,
    run(ctx) {
      const view = ctx.view;
      const origin = ctx.eye;
      const reach = 7;
      const power = ctx.power;

      particleTrail(
        ctx.dimension,
        "minecraft:huge_explosion_emitter",
        raySamples(origin, view, reach, 3)
      );
      particleTrail(
        ctx.dimension,
        "minecraft:basic_smoke_particle",
        raySamples(origin, view, reach, 0.6)
      );
      sound(ctx.dimension, "random.explode", ctx.origin, { pitch: 0.7, volume: 1.4 });

      let hits = 0;
      for (const target of nearbyEntities(ctx.player, reach + 2)) {
        const toTarget = sub(target.location, ctx.origin);
        const facing = normalize(toTarget);
        // Cone test: only things roughly in front of the punch.
        const dot = facing.x * view.x + facing.y * view.y + facing.z * view.z;
        if (dot < 0.35) continue;
        if (distance(target.location, ctx.origin) > reach) continue;

        damage(target, 12 * power, ctx.player);
        knockback(target, toTarget, 3.2 * power, 0.9);
        particle(ctx.dimension, "minecraft:critical_hit_emitter", target.location);
        hits += 1;
      }

      // The blast wave itself - cosmetic, never grief-y.
      explode(ctx.dimension, add(ctx.origin, scale(normalize(view), 3)), 2.5 * power, {
        breaksBlocks: false,
        source: ctx.player
      });

      // Recoil. 6 hearts at mastery 1, under 1 heart at mastery 10.
      const recoil = Math.max(1, 12 - ctx.mastery * 1.2);
      damage(ctx.player, recoil, undefined);
      effect(ctx.player, "slowness", 40, 0);

      ctx.notify(
        hits > 0
          ? `${COLORS.accent}DETROIT SMASH! §7${hits} hit(s) — §c${Math.round(recoil)} recoil`
          : `${COLORS.accent}DETROIT SMASH! §7whiffed — §c${Math.round(recoil)} recoil`
      );
    }
  },

  secondary: {
    name: "Full Cowling",
    description:
      "Spread 5-20% of the power through your whole body: Speed, Jump Boost and Strength for 15s, plus bonus melee damage. Drains stamina while active.",
    cost: 18,
    cooldown: 120,
    run(ctx) {
      const duration = Math.round(COWL_TICKS * (0.6 + 0.4 * ctx.state.masteryRatio));
      ctx.state.setFlag(COWL_FLAG, system.currentTick + duration);
      const grade = Math.min(2, Math.floor(ctx.state.masteryRatio * 3));
      effect(ctx.player, "speed", duration, grade);
      effect(ctx.player, "jump_boost", duration, grade);
      effect(ctx.player, "strength", duration, Math.max(0, grade - 1));
      effect(ctx.player, "resistance", duration, 0);
      sound(ctx.dimension, "mob.enderdragon.flap", ctx.origin, { pitch: 1.6 });
      ctx.notify(
        `${COLORS.good}Full Cowling — ${5 + Math.round(ctx.state.masteryRatio * 15)}%`
      );
    }
  },

  hud(ctx) {
    if (!cowlActive(ctx.state)) return undefined;
    const left = ctx.state.flag(COWL_FLAG, 0) - system.currentTick;
    return `${COLORS.good}COWL ${Math.ceil(left / 20)}s`;
  },

  passive(ctx) {
    if (!cowlActive(ctx.state)) return;
    // Cowl is not free: it burns stamina, and drops the moment you run dry.
    if (!ctx.state.spendStamina(1.2)) {
      ctx.state.clearFlag(COWL_FLAG);
      ctx.notify(`${COLORS.warn}Full Cowling dropped.`);
      return;
    }
    particle(ctx.dimension, "minecraft:electric_spark_particle", ctx.origin);
  },

  onHit(ctx, target) {
    if (!cowlActive(ctx.state)) return;
    damage(target, 4 * ctx.power, ctx.player);
    knockback(target, sub(target.location, ctx.origin), 1.4, 0.35);
    particle(ctx.dimension, "minecraft:critical_hit_emitter", target.location);
  }
});
