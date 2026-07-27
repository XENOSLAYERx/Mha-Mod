/**
 * Quirkless — the 20%.
 *
 * No flashy output. Instead: the biggest stamina pool in the game (see
 * STAMINA.quirklessBonusMax), double regen, and two abilities that turn raw
 * grit into survivability. Deku spent fourteen years here.
 */

import { registerQuirk } from "../core/registry.js";
import { effect, heal, particle, sound, health } from "../core/compat.js";
import { COLORS } from "../core/constants.js";

export default registerQuirk({
  id: "quirkless",
  name: "Quirkless",
  rarity: "common",
  category: "None",
  rollable: false,
  description:
    "No quirk factor at all. Compensates with a far deeper stamina pool, double regeneration, and pure determination.",

  primary: {
    name: "Full Focus",
    description: "Adrenaline surge: Strength II, Speed I and Resistance I for 8s.",
    cost: 28,
    cooldown: 240,
    run(ctx) {
      const duration = Math.round(160 * ctx.power);
      effect(ctx.player, "strength", duration, 1);
      effect(ctx.player, "speed", duration, 0);
      effect(ctx.player, "resistance", duration, 0);
      particle(ctx.dimension, "minecraft:villager_happy", ctx.eye);
      sound(ctx.dimension, "random.orb", ctx.origin);
      ctx.notify(`${COLORS.accent}Full Focus — go beyond.`);
    }
  },

  secondary: {
    name: "Second Wind",
    description: "Shrug off Quirk Exhaustion and heal 4 hearts. Long cooldown.",
    cost: 20,
    cooldown: 600,
    run(ctx) {
      ctx.state.recover();
      heal(ctx.player, 8);
      effect(ctx.player, "regeneration", 100, 1);
      particle(ctx.dimension, "minecraft:totem_particle", ctx.origin);
      sound(ctx.dimension, "random.levelup", ctx.origin);
      ctx.notify(`${COLORS.good}Second Wind — back on your feet.`);
    }
  },

  /** Below 30% health, grit kicks in automatically. */
  passive(ctx) {
    const hp = health(ctx.player);
    if (!hp) return;
    if (hp.currentValue / hp.effectiveMax < 0.3) {
      effect(ctx.player, "resistance", 20, 0);
    }
  }
});
