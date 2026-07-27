/**
 * Quirk Registry UI (`@minecraft/server-ui`).
 *
 * Reached by using the Quirk Registry item. Read-only apart from the HUD
 * toggle - this is the codex, not a cheat menu.
 */

import { ActionFormData } from "@minecraft/server-ui";

import { allQuirks, getQuirk, colorOf } from "./registry.js";
import { statsLines } from "./hud.js";
import { COLORS, RANK_NAMES } from "./constants.js";
import { system } from "./compat.js";
import { xpForLevel } from "./state.js";
import { ticksToSeconds } from "./util.js";

function show(form, player, retry, attempt = 0) {
  return form
    .show(player)
    .then((response) => {
      if (response.canceled) {
        if (response.cancelationReason === "UserBusy" && attempt < 3) {
          system.runTimeout(() => show(form, player, retry, attempt + 1), 10);
        }
        return undefined;
      }
      return response;
    })
    .catch((err) => {
      console.warn(`[PlusUltra] form error: ${err}`);
      return undefined;
    });
}

export function openRegistry(player, state) {
  const quirk = getQuirk(state.quirkId);
  const rank = RANK_NAMES[state.rank] ?? RANK_NAMES[0];
  const form = new ActionFormData()
    .title("Quirk Registry")
    .body(
      [
        `${COLORS.dim}Registered to §f${player.name}`,
        `${COLORS.dim}Quirk: ${colorOf(quirk)}${quirk?.name ?? state.quirkId}`,
        `${COLORS.dim}Hero rank: §f${rank}`,
        `${COLORS.dim}Mastery: §f${state.mastery}§7/10  (${state.xp}/${xpForLevel(state.mastery)} xp)`,
        `${COLORS.dim}Stamina: §f${Math.floor(state.stamina)}§7/${state.maxStamina}`
      ].join("\n")
    )
    .button("My Quirk\n§7Abilities, costs, cooldowns")
    .button("Quirk Codex\n§7Every registered quirk")
    .button(`HUD: ${state.hudEnabled ? "§aON" : "§cOFF"}\n§7Toggle the action bar`);

  show(form, player).then((response) => {
    if (!response) return;
    if (response.selection === 0) openMyQuirk(player, state);
    if (response.selection === 1) openCodex(player, state);
    if (response.selection === 2) {
      state.hudEnabled = !state.hudEnabled;
      player.sendMessage(
        `${COLORS.dim}HUD ${state.hudEnabled ? `${COLORS.good}enabled` : `${COLORS.bad}disabled`}`
      );
    }
  });
}

export function openMyQuirk(player, state) {
  const quirk = getQuirk(state.quirkId);
  const cooldowns = [];
  for (const slot of ["primary", "secondary"]) {
    const ability = quirk?.[slot];
    if (!ability) continue;
    const remaining = state.cooldownRemaining(`${quirk.id}:${slot}`);
    if (remaining > 0) cooldowns.push(`${ability.name}: ${ticksToSeconds(remaining)}`);
  }

  const body = statsLines(state).join("\n") +
    (cooldowns.length ? `\n\n${COLORS.warn}On cooldown: ${cooldowns.join(", ")}` : "");

  show(
    new ActionFormData().title(quirk?.name ?? "Quirk").body(body).button("Back"),
    player
  ).then((response) => {
    if (response) openRegistry(player, state);
  });
}

export function openCodex(player, state) {
  const quirks = allQuirks();
  const form = new ActionFormData()
    .title("Quirk Codex")
    .body(`${COLORS.dim}${quirks.length} quirks registered.`);
  for (const quirk of quirks) {
    const owned = quirk.id === state.quirkId ? " §a✔" : "";
    form.button(`${colorOf(quirk)}${quirk.name}${owned}\n§7${quirk.rarity} · ${quirk.category}`);
  }
  form.button("Back");

  show(form, player).then((response) => {
    if (!response) return;
    if (response.selection === quirks.length) {
      openRegistry(player, state);
      return;
    }
    openCodexEntry(player, state, quirks[response.selection]);
  });
}

function openCodexEntry(player, state, quirk) {
  const lines = [
    `${colorOf(quirk)}§l${quirk.name}`,
    `${COLORS.dim}${quirk.rarity} · ${quirk.category}`,
    "",
    quirk.description,
    ""
  ];
  for (const slot of ["primary", "secondary"]) {
    const ability = quirk[slot];
    if (!ability) continue;
    lines.push(
      `${COLORS.accent}${ability.name} ${COLORS.dim}(${slot === "primary" ? "Use" : "Sneak + Use"})`,
      `${COLORS.reset}${ability.description}`,
      `${COLORS.dim}base cost ${ability.cost} · base cooldown ${ticksToSeconds(ability.cooldown)}`,
      ""
    );
  }

  show(
    new ActionFormData().title(quirk.name).body(lines.join("\n")).button("Back"),
    player
  ).then((response) => {
    if (response) openCodex(player, state);
  });
}
