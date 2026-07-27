/**
 * Hardening — Kirishima's Red Riot.
 *
 * A sustain tank. Hardening is a stance you hold (draining stamina) rather
 * than a burst, and everything else keys off whether the stance is up.
 */

import { registerQuirk } from "../core/registry.js";
import {
  damage,
  effect,
  knockback,
  nearbyEntities,
  particle,
  sound,
  system
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { sub } from "../core/util.js";

const HARD_FLAG = "hardening:until";

export function isHardened(state) {
  return state.flag(HARD_FLAG, 0) > system.currentTick;
}

export default registerQuirk({
  id: "hardening",
  name: "Hardening",
  rarity: "uncommon",
  category: "Transformation",
  description:
    "Turn your skin to jagged rock. Enormous durability while the stance holds, at the cost of speed and a steady stamina drain.",

  primary: {
    name: "Harden",
    description:
      "Toggle the stance: Resistance II, Fire Resistance and bonus melee, but Slowness I. Drains stamina while up.",
    cost: 12,
    cooldown: 30,
    run(ctx) {
      if (isHardened(ctx.state)) {
        ctx.state.clearFlag(HARD_FLAG);
        ctx.notify(`${COLORS.dim}Hardening released.`);
        sound(ctx.dimension, "dig.stone", ctx.origin, { pitch: 0.7 });
        return;
      }
      const duration = Math.round(400 * (0.6 + 0.4 * ctx.state.masteryRatio));
      ctx.state.setFlag(HARD_FLAG, system.currentTick + duration);
      sound(ctx.dimension, "random.anvil_land", ctx.origin, { pitch: 0.8, volume: 0.7 });
      particle(ctx.dimension, "minecraft:basic_smoke_particle", ctx.origin);
      ctx.notify(`${COLORS.warn}UNBREAKABLE — hardened.`);
    }
  },

  secondary: {
    name: "Shatter Slam",
    description:
      "Drive a fist into the ground: 6-block shockwave that launches and damages. Half again as strong while hardened.",
    cost: 24,
    cooldown: 80,
    run(ctx) {
      const bonus = isHardened(ctx.state) ? 1.5 : 1;
      const radius = 6;

      particle(ctx.dimension, "minecraft:huge_explosion_emitter", ctx.origin);
      sound(ctx.dimension, "random.explode", ctx.origin, { pitch: 0.5 });

      let hits = 0;
      for (const entity of nearbyEntities(ctx.player, radius)) {
        damage(entity, 7 * ctx.power * bonus, ctx.player);
        knockback(entity, sub(entity.location, ctx.origin), 2.0 * bonus, 0.85);
        particle(ctx.dimension, "minecraft:critical_hit_emitter", entity.location);
        hits += 1;
      }
      ctx.notify(`${COLORS.warn}Shatter Slam — §7${hits} caught`);
    }
  },

  hud(ctx) {
    return isHardened(ctx.state) ? `${COLORS.warn}HARDENED` : undefined;
  },

  passive(ctx) {
    if (!isHardened(ctx.state)) return;
    if (!ctx.state.spendStamina(0.9)) {
      ctx.state.clearFlag(HARD_FLAG);
      ctx.notify(`${COLORS.warn}Hardening crumbled.`);
      return;
    }
    effect(ctx.player, "resistance", 20, 1);
    effect(ctx.player, "fire_resistance", 20, 0);
    effect(ctx.player, "slowness", 20, 0);
    particle(ctx.dimension, "minecraft:basic_smoke_particle", ctx.origin);
  },

  onHit(ctx, target) {
    if (!isHardened(ctx.state)) return;
    damage(target, 3 * ctx.power, ctx.player);
    knockback(target, sub(target.location, ctx.origin), 1.1, 0.2);
  },

  /** Hardened skin sheds a slice of any hit that lands. */
  onHurt(ctx) {
    if (!isHardened(ctx.state)) return;
    particle(ctx.dimension, "minecraft:critical_hit_emitter", ctx.origin);
    sound(ctx.dimension, "random.anvil_land", ctx.origin, { pitch: 1.4, volume: 0.4 });
  }
});
