/**
 * Zero Gravity — Uraraka's five-fingertip touch.
 *
 * Canon constraint modelled directly: five "touches" at a time. Spend them,
 * and you are nauseous until they regenerate. Release (Sneak + Use) clears
 * every floating target at once and drops them.
 */

import { registerQuirk } from "../core/registry.js";
import {
  damage,
  effect,
  entityInSight,
  impulse,
  isValid,
  nearbyEntities,
  particle,
  removeEffect,
  sound,
  system
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";

const MAX_TOUCHES = 5;
const TOUCH_REGEN_TICKS = 120;
const FLOATING = "zg:floating";
const LAST_REGEN = "zg:last_regen";

function touchesLeft(state) {
  const used = state.charges;
  return Math.max(0, MAX_TOUCHES - used);
}

export default registerQuirk({
  id: "zero_gravity",
  name: "Zero Gravity",
  rarity: "rare",
  category: "Emitter",
  description:
    "Cancel gravity on whatever your fingertips touch. Five targets at a time — go past your limit and the nausea is brutal.",

  primary: {
    name: "Release",
    description:
      "Float the entity you are looking at (or yourself, if you are looking at nothing). Costs one of five touches.",
    cost: 8,
    cooldown: 20,
    run(ctx) {
      if (touchesLeft(ctx.state) <= 0) {
        ctx.notify(`${COLORS.bad}No touches left — release first!`);
        effect(ctx.player, "nausea", 100, 0);
        return false;
      }

      const target = entityInSight(ctx.player, 20);
      const duration = Math.round(140 * ctx.power);

      if (target) {
        effect(target, "levitation", duration, 1, true);
        effect(target, "slow_falling", duration + 60, 0);
        particle(ctx.dimension, "minecraft:villager_happy", target.location);
        const floating = ctx.state.flag(FLOATING, []);
        floating.push({ id: target.id, until: system.currentTick + duration });
        ctx.state.setFlag(FLOATING, floating);
        ctx.notify(`${COLORS.info}Released — §7${touchesLeft(ctx.state) - 1} touch(es) left`);
      } else {
        effect(ctx.player, "levitation", 60, 2, false);
        effect(ctx.player, "slow_falling", duration, 0);
        particle(ctx.dimension, "minecraft:villager_happy", ctx.origin);
        ctx.notify(`${COLORS.info}Self-release — §7${touchesLeft(ctx.state) - 1} touch(es) left`);
      }

      ctx.state.charges = ctx.state.charges + 1;
      ctx.state.setFlag(LAST_REGEN, system.currentTick);
      sound(ctx.dimension, "random.orb", ctx.origin, { pitch: 1.8 });
    }
  },

  secondary: {
    name: "Home Run Comet",
    description:
      "Slam your fingertips together: every floating target crashes down for heavy impact damage, and all touches come back.",
    cost: 16,
    cooldown: 60,
    run(ctx) {
      const floating = ctx.state.flag(FLOATING, []);
      let dropped = 0;

      for (const record of floating) {
        const entity = ctx.dimension
          .getEntities({ location: ctx.origin, maxDistance: 64 })
          .find((e) => e.id === record.id);
        if (!entity || !isValid(entity)) continue;
        removeEffect(entity, "levitation");
        removeEffect(entity, "slow_falling");
        impulse(entity, { x: 0, y: -2.4, z: 0 });
        damage(entity, 8 * ctx.power, ctx.player);
        particle(ctx.dimension, "minecraft:huge_explosion_emitter", entity.location);
        dropped += 1;
      }

      // Anything else in the air nearby gets caught in the pull.
      for (const entity of nearbyEntities(ctx.player, 8)) {
        if (entity.isOnGround) continue;
        impulse(entity, { x: 0, y: -1.5, z: 0 });
        damage(entity, 3 * ctx.power, ctx.player);
      }

      ctx.state.setFlag(FLOATING, []);
      ctx.state.charges = 0;
      sound(ctx.dimension, "random.explode", ctx.origin, { pitch: 0.9 });
      ctx.notify(`${COLORS.info}Home Run Comet — §7${dropped} slammed, touches restored`);
    }
  },

  hud(ctx) {
    const left = touchesLeft(ctx.state);
    const color = left === 0 ? COLORS.bad : left <= 2 ? COLORS.warn : COLORS.info;
    return `${color}${"●".repeat(left)}${COLORS.dim}${"○".repeat(MAX_TOUCHES - left)}`;
  },

  passive(ctx) {
    // Touches trickle back on their own.
    const last = ctx.state.flag(LAST_REGEN, 0);
    if (ctx.state.charges > 0 && system.currentTick - last > TOUCH_REGEN_TICKS) {
      ctx.state.charges = ctx.state.charges - 1;
      ctx.state.setFlag(LAST_REGEN, system.currentTick);
    }
    // Sitting at the limit makes you sick.
    if (touchesLeft(ctx.state) === 0) {
      effect(ctx.player, "nausea", 40, 0);
    }
    // Prune expired float records.
    const floating = ctx.state.flag(FLOATING, []);
    if (floating.length > 0) {
      ctx.state.setFlag(
        FLOATING,
        floating.filter((r) => r.until > system.currentTick)
      );
    }
  }
});
