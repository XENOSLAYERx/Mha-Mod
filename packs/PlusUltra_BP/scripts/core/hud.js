/**
 * Action-bar HUD.
 *
 * Bedrock gives scripts exactly one line of always-on screen space, so
 * everything has to fit: quirk, mastery, stamina, the shortest live cooldown,
 * and whatever the quirk itself wants to surface (heat meter, touches left,
 * stance...) via an optional `hud(ctx)` on the quirk.
 */

import { COLORS } from "./constants.js";
import { getQuirk, colorOf } from "./registry.js";
import { actionBar } from "./compat.js";
import { bar, ticksToSeconds } from "./util.js";
import { abilityCooldown, makeContext } from "./abilities.js";

function staminaColor(ratio) {
  if (ratio > 0.6) return "§a";
  if (ratio > 0.3) return "§e";
  return "§c";
}

/** The soonest-ready ability that is still on cooldown, if any. */
function pendingCooldown(state, quirk) {
  let best;
  for (const slot of ["primary", "secondary"]) {
    const ability = quirk[slot];
    if (!ability) continue;
    const remaining = state.cooldownRemaining(`${quirk.id}:${slot}`);
    if (remaining > 0 && (!best || remaining < best.remaining)) {
      best = { name: ability.name, remaining };
    }
  }
  return best;
}

export function renderHud(player, state) {
  if (!state.hudEnabled) return;

  const quirk = getQuirk(state.quirkId);
  if (!quirk) {
    actionBar(player, `${COLORS.bad}Unknown quirk "${state.quirkId}"`);
    return;
  }

  const stamina = state.stamina;
  const max = state.maxStamina;
  const ratio = max > 0 ? stamina / max : 0;
  const color = staminaColor(ratio);

  const parts = [
    `${colorOf(quirk)}${quirk.name}`,
    `${COLORS.dim}Mst${state.mastery}`,
    `${color}${bar(stamina, max, 10)} ${Math.floor(stamina)}${COLORS.dim}/${max}`
  ];

  if (state.quirkLock > 0) {
    parts.push(`${COLORS.bad}✖ ${ticksToSeconds(state.quirkLock)}`);
  } else if (state.isExhausted) {
    parts.push(`${COLORS.bad}EXHAUSTED`);
  } else {
    const pending = pendingCooldown(state, quirk);
    if (pending) {
      parts.push(`${COLORS.warn}${pending.name} ${ticksToSeconds(pending.remaining)}`);
    }
  }

  if (typeof quirk.hud === "function") {
    try {
      const extra = quirk.hud(makeContext(player, state, quirk));
      if (extra) parts.push(extra);
    } catch {
      /* a broken HUD hook must never eat the whole readout */
    }
  }

  actionBar(player, parts.join(`${COLORS.dim} │ `));
}

/** Multi-line summary used by chat commands and the registry book. */
export function statsLines(state) {
  const quirk = getQuirk(state.quirkId);
  if (!quirk) return [`${COLORS.bad}Unknown quirk: ${state.quirkId}`];

  const lines = [
    `${colorOf(quirk)}§l${quirk.name}${COLORS.reset} ${COLORS.dim}(${quirk.rarity} · ${quirk.category})`,
    `${COLORS.dim}${quirk.description}`,
    "",
    `${COLORS.info}Mastery ${COLORS.reset}${state.mastery}/10  ${COLORS.dim}xp ${state.xp}`,
    `${COLORS.info}Stamina ${COLORS.reset}${Math.floor(state.stamina)}/${state.maxStamina}`,
    `${COLORS.info}Power   ${COLORS.reset}×${state.powerMultiplier.toFixed(2)}  ${COLORS.dim}cost ×${state.costMultiplier.toFixed(2)}  cooldown ×${state.cooldownMultiplier.toFixed(2)}`,
    ""
  ];

  for (const slot of ["primary", "secondary"]) {
    const ability = quirk[slot];
    if (!ability) continue;
    const trigger = slot === "primary" ? "Use" : "Sneak + Use";
    lines.push(
      `${COLORS.accent}${ability.name} ${COLORS.dim}(${trigger})`,
      `  ${COLORS.reset}${ability.description}`,
      `  ${COLORS.dim}cost ${Math.round(ability.cost * state.costMultiplier)} · cooldown ${ticksToSeconds(abilityCooldown(state, ability))}`
    );
  }

  return lines;
}
