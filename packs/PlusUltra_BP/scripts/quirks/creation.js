/**
 * Creation — Momo's lipid-to-matter conversion.
 *
 * The only quirk with a real UI. Everything she makes costs "lipids", which
 * here means stamina *and* hunger — create too much on an empty stomach and
 * you will pass out. Bigger creations cost more and are gated behind mastery,
 * so the codex opens up as you train.
 */

import { ItemStack } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";

import { registerQuirk } from "../core/registry.js";
import { effect, particle, safe, sound, system, tell } from "../core/compat.js";
import { COLORS } from "../core/constants.js";

const LAST_MADE = "creation:last";

/** id, label, item, count, lipid cost, mastery required. */
const CATALOGUE = [
  { id: "torch", label: "Torches", item: "minecraft:torch", count: 16, cost: 4, mastery: 1 },
  { id: "food", label: "Cooked Beef", item: "minecraft:cooked_beef", count: 4, cost: 8, mastery: 1 },
  { id: "shield", label: "Shield", item: "minecraft:shield", count: 1, cost: 14, mastery: 1 },
  { id: "iron", label: "Iron Ingots", item: "minecraft:iron_ingot", count: 4, cost: 16, mastery: 2 },
  { id: "bow", label: "Bow + Arrows", item: "minecraft:bow", count: 1, cost: 18, mastery: 2, extra: { item: "minecraft:arrow", count: 16 } },
  { id: "water", label: "Water Bucket", item: "minecraft:water_bucket", count: 1, cost: 12, mastery: 3 },
  { id: "tnt", label: "TNT", item: "minecraft:tnt", count: 2, cost: 26, mastery: 4 },
  { id: "netherite_scrap", label: "Netherite Scrap", item: "minecraft:netherite_scrap", count: 1, cost: 40, mastery: 6 },
  { id: "cannon", label: "Matter Cannon (Crossbow + Fireworks)", item: "minecraft:crossbow", count: 1, cost: 34, mastery: 5, extra: { item: "minecraft:firework_rocket", count: 8 } },
  { id: "diamond", label: "Diamond", item: "minecraft:diamond", count: 1, cost: 55, mastery: 8 }
];

function give(player, itemId, count) {
  return safe(() => {
    const inventory = player.getComponent("minecraft:inventory");
    if (!inventory?.container) return false;
    inventory.container.addItem(new ItemStack(itemId, count));
    return true;
  }, `give:${itemId}`);
}

function create(ctx, entry) {
  if (ctx.mastery < entry.mastery) {
    ctx.notify(`${COLORS.bad}${entry.label} needs Mastery ${entry.mastery}.`);
    return false;
  }
  const cost = Math.round(entry.cost * ctx.state.costMultiplier);
  if (!ctx.state.spendStamina(cost)) {
    ctx.notify(`${COLORS.bad}Not enough lipids (${Math.floor(ctx.state.stamina)}/${cost}).`);
    return false;
  }

  const ok = give(ctx.player, entry.item, entry.count);
  if (!ok) {
    ctx.state.restoreStamina(cost);
    ctx.notify(`${COLORS.bad}Inventory full.`);
    return false;
  }
  if (entry.extra) give(ctx.player, entry.extra.item, entry.extra.count);

  ctx.state.setFlag(LAST_MADE, entry.id);
  particle(ctx.dimension, "minecraft:villager_happy", ctx.origin);
  sound(ctx.dimension, "random.pop", ctx.origin, { pitch: 1.5 });
  effect(ctx.player, "hunger", 60, 0);
  ctx.notify(`${COLORS.accent}Created ${entry.label} §7(-${cost} lipids)`);
  return true;
}

function openMenu(ctx, attempt = 0) {
  const form = new ActionFormData()
    .title("Creation")
    .body(
      `§7Lipids: §a${Math.floor(ctx.state.stamina)}§7/${ctx.state.maxStamina}\n` +
        `§7Mastery: §b${ctx.mastery}§7/10\n\n§7Pick something to synthesise.`
    );

  const available = CATALOGUE.filter((entry) => entry.mastery <= ctx.mastery);
  const locked = CATALOGUE.filter((entry) => entry.mastery > ctx.mastery);

  for (const entry of available) {
    form.button(`${entry.label}\n§7${entry.cost} lipids`);
  }
  for (const entry of locked) {
    form.button(`§8${entry.label}\n§8Mastery ${entry.mastery} required`);
  }

  form
    .show(ctx.player)
    .then((response) => {
      if (response.canceled) {
        // The player had a screen open (e.g. the chat window). Retry once.
        if (response.cancelationReason === "UserBusy" && attempt < 3) {
          system.runTimeout(() => openMenu(ctx, attempt + 1), 10);
        }
        return;
      }
      const combined = [...available, ...locked];
      const entry = combined[response.selection];
      if (entry) create(ctx, entry);
    })
    .catch((err) => console.warn(`[PlusUltra] creation menu: ${err}`));
}

export default registerQuirk({
  id: "creation",
  name: "Creation",
  rarity: "rare",
  category: "Emitter",
  description:
    "Convert the lipids in your body into any non-living object you understand. Opens a synthesis menu — the catalogue grows with mastery.",

  primary: {
    name: "Synthesise",
    description: "Open the creation catalogue and make something out of your own body fat.",
    cost: 0,
    cooldown: 20,
    run(ctx) {
      system.run(() => openMenu(ctx));
    }
  },

  secondary: {
    name: "Rapid Creation",
    description: "Instantly remake the last thing you synthesised, no menu.",
    cost: 0,
    cooldown: 30,
    run(ctx) {
      const lastId = ctx.state.flag(LAST_MADE);
      const entry = CATALOGUE.find((e) => e.id === lastId);
      if (!entry) {
        tell(ctx.player, `${COLORS.dim}Nothing to repeat yet — use Synthesise first.`);
        return false;
      }
      return create(ctx, entry) !== false;
    }
  },

  /** Fat reserves: Momo eats a lot, and so do you. */
  passive(ctx) {
    if (ctx.state.stamina < ctx.state.maxStamina * 0.25 && system.currentTick % 100 === 0) {
      effect(ctx.player, "hunger", 40, 0);
    }
  }
});

export { CATALOGUE };
