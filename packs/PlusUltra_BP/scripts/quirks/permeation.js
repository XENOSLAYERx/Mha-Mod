/**
 * Permeation — Mirio's Phantom Menace.
 *
 * Phasing makes you untouchable and lets you walk through walls, but the
 * world stops holding you up: you sink, you cannot see or hear properly, and
 * dropping out of phase inside solid rock hurts. Stamina is the oxygen timer.
 */

import { registerQuirk } from "../core/registry.js";
import {
  blockInSight,
  damage,
  effect,
  particle,
  removeEffect,
  safe,
  sound,
  system
} from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { add, normalize, scale } from "../core/util.js";

const PHASE_FLAG = "perm:until";

export function isPhasing(state) {
  return state.flag(PHASE_FLAG, 0) > system.currentTick;
}

function endPhase(ctx, message) {
  ctx.state.clearFlag(PHASE_FLAG);
  removeEffect(ctx.player, "invisibility");
  removeEffect(ctx.player, "resistance");
  removeEffect(ctx.player, "slow_falling");
  effect(ctx.player, "nausea", 60, 0);

  // Rematerialising inside a block is exactly as bad as it sounds.
  const inside = safe(() => ctx.dimension.getBlock(ctx.player.location), "phase-check");
  if (inside && !inside.isAir && !inside.isLiquid) {
    damage(ctx.player, 6, undefined);
    safe(() => ctx.player.teleport(findAirAbove(ctx)), "phase-eject");
    ctx.notify(`${COLORS.bad}Rematerialised inside solid ground!`);
    return;
  }
  if (message) ctx.notify(message);
}

function findAirAbove(ctx) {
  const base = ctx.player.location;
  for (let dy = 1; dy <= 12; dy++) {
    const candidate = { x: base.x, y: base.y + dy, z: base.z };
    const block = safe(() => ctx.dimension.getBlock(candidate), "air-scan");
    if (block?.isAir) return candidate;
  }
  return { x: base.x, y: base.y + 12, z: base.z };
}

export default registerQuirk({
  id: "permeation",
  name: "Permeation",
  rarity: "legendary",
  category: "Transformation",
  description:
    "Let matter pass straight through you. Nothing can touch you while phased — but the ground cannot hold you either.",

  primary: {
    name: "Phase",
    description:
      "Toggle intangibility: invisible, immune to almost everything, drifting. Burns stamina fast.",
    cost: 15,
    cooldown: 40,
    run(ctx) {
      if (isPhasing(ctx.state)) {
        endPhase(ctx, `${COLORS.dim}Back in phase with the world.`);
        return;
      }
      const duration = Math.round(300 * (0.6 + 0.4 * ctx.state.masteryRatio));
      ctx.state.setFlag(PHASE_FLAG, system.currentTick + duration);
      effect(ctx.player, "invisibility", duration, 0);
      effect(ctx.player, "resistance", duration, 4);
      effect(ctx.player, "fire_resistance", duration, 0);
      effect(ctx.player, "slow_falling", duration, 0);
      effect(ctx.player, "night_vision", duration, 0);
      sound(ctx.dimension, "mob.endermen.portal", ctx.origin, { pitch: 0.6 });
      ctx.notify(`${COLORS.info}Phasing — nothing can touch you.`);
    }
  },

  secondary: {
    name: "Phantom Menace",
    description:
      "Dive forward up to 12 blocks, straight through anything in the way, surfacing in the first open space.",
    cost: 22,
    cooldown: 50,
    run(ctx) {
      const dir = normalize(ctx.view);
      const maxDistance = Math.round(12 * (0.7 + 0.3 * ctx.state.masteryRatio));
      const start = ctx.eye;

      let destination;
      for (let step = maxDistance; step >= 1; step -= 0.5) {
        const candidate = add(start, scale(dir, step));
        const feet = safe(() => ctx.dimension.getBlock(candidate), "phase-dash");
        const head = safe(
          () => ctx.dimension.getBlock(add(candidate, { x: 0, y: 1, z: 0 })),
          "phase-dash-head"
        );
        if (feet?.isAir && head?.isAir) {
          destination = { x: candidate.x, y: candidate.y - 1, z: candidate.z };
          break;
        }
      }

      if (!destination) {
        ctx.notify(`${COLORS.dim}Nowhere to surface.`);
        return false;
      }

      particle(ctx.dimension, "minecraft:basic_smoke_particle", ctx.origin);
      safe(() => ctx.player.teleport(destination, { dimension: ctx.dimension }), "teleport");
      particle(ctx.dimension, "minecraft:basic_smoke_particle", destination);
      sound(ctx.dimension, "mob.endermen.portal", destination, { pitch: 1.2 });
      effect(ctx.player, "slow_falling", 40, 0);
      ctx.notify(`${COLORS.info}Phantom Menace!`);
    }
  },

  hud(ctx) {
    if (!isPhasing(ctx.state)) return undefined;
    const left = ctx.state.flag(PHASE_FLAG, 0) - system.currentTick;
    return `${COLORS.info}PHASED ${Math.ceil(left / 20)}s`;
  },

  passive(ctx) {
    const blockHit = blockInSight(ctx.player, 3);
    if (!isPhasing(ctx.state)) {
      // Reflex phase: a fraction of a second of intangibility on the way down.
      if (ctx.player.isFalling && ctx.player.getVelocity && !ctx.state.isExhausted) {
        const velocity = safe(() => ctx.player.getVelocity(), "velocity");
        if (velocity && velocity.y < -0.9) effect(ctx.player, "slow_falling", 20, 0);
      }
      return;
    }

    if (!ctx.state.spendStamina(1.6)) {
      endPhase(ctx, `${COLORS.warn}Out of breath — phase collapsed.`);
      return;
    }
    if (blockHit) particle(ctx.dimension, "minecraft:basic_smoke_particle", ctx.origin);
    if (system.currentTick % 20 === 0) {
      particle(ctx.dimension, "minecraft:basic_smoke_particle", add(ctx.origin, { x: 0, y: 1, z: 0 }));
    }
  },

  /** Attacks simply pass through a phased body. */
  onHurt(ctx) {
    if (!isPhasing(ctx.state)) return;
    ctx.notify(`${COLORS.info}It passed right through you.`);
  }
});
