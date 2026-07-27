/**
 * Commands, exposed two ways:
 *
 *   !quirk ...                  chat prefix (convenient, needs chatSend)
 *   /scriptevent mha:quirk ...  always available, works from command blocks
 *
 * Chat registration is wrapped in a try/catch because `beforeEvents.chatSend`
 * is not present on every runtime; the scriptevent path is the guaranteed one.
 */

import { world, system, tell, isValid } from "./compat.js";
import { COLORS, RANK_NAMES, MASTERY } from "./constants.js";
import { stateOf } from "./state.js";
import { allQuirks, getQuirk, colorOf } from "./registry.js";
import { statsLines } from "./hud.js";
import { grantQuirk, rollQuirkId } from "./onboarding.js";

const PREFIX = "!";

function isOperator(player) {
  // commandPermissionLevel is 0 for members, >=1 for operators.
  try {
    return (player.commandPermissionLevel ?? 0) > 0;
  } catch {
    return false;
  }
}

function findPlayer(name) {
  const wanted = name.toLowerCase();
  return world.getAllPlayers().find((p) => p.name.toLowerCase() === wanted);
}

function usage(player) {
  tell(
    player,
    [
      `${COLORS.accent}Plus Ultra commands`,
      `${COLORS.dim}!quirk            ${COLORS.reset}your quirk, stats and abilities`,
      `${COLORS.dim}!quirk list       ${COLORS.reset}every registered quirk`,
      `${COLORS.dim}!quirk info <id>  ${COLORS.reset}details for one quirk`,
      `${COLORS.dim}!quirk hud        ${COLORS.reset}toggle the action-bar HUD`,
      `${COLORS.dim}!quirk help       ${COLORS.reset}this list`,
      "",
      `${COLORS.warn}Operators only:`,
      `${COLORS.dim}!quirk set <player> <id|random>`,
      `${COLORS.dim}!quirk mastery <player> <1-10>`,
      `${COLORS.dim}!quirk rank <player> <0-5>`,
      `${COLORS.dim}!quirk stamina <player> <amount|full>`,
      `${COLORS.dim}!quirk reset <player>`,
      "",
      `${COLORS.dim}Same commands via §f/scriptevent mha:quirk <args>`
    ].join("\n")
  );
}

function listQuirks(player) {
  const lines = [`${COLORS.accent}Registered quirks (${allQuirks().length})`];
  for (const quirk of allQuirks()) {
    lines.push(
      `${colorOf(quirk)}${quirk.name} ${COLORS.dim}(${quirk.id}) · ${quirk.rarity} · ${quirk.category}`
    );
  }
  tell(player, lines.join("\n"));
}

function quirkInfo(player, id) {
  const quirk = getQuirk(id);
  if (!quirk) {
    tell(player, `${COLORS.bad}No quirk with id "${id}". Try !quirk list.`);
    return;
  }
  const lines = [
    `${colorOf(quirk)}§l${quirk.name} ${COLORS.reset}${COLORS.dim}(${quirk.rarity} · ${quirk.category})`,
    `${COLORS.reset}${quirk.description}`
  ];
  for (const slot of ["primary", "secondary"]) {
    const ability = quirk[slot];
    if (!ability) continue;
    lines.push(
      `${COLORS.accent}${ability.name} ${COLORS.dim}(${slot === "primary" ? "Use" : "Sneak + Use"}) · ${ability.cost} stamina · ${(ability.cooldown / 20).toFixed(1)}s`,
      `  ${COLORS.reset}${ability.description}`
    );
  }
  tell(player, lines.join("\n"));
}

/**
 * @param {import("@minecraft/server").Player} player who ran it
 * @param {string[]} args already split on whitespace
 */
export function runCommand(player, args) {
  const [sub, ...rest] = args;

  switch ((sub ?? "").toLowerCase()) {
    case "":
    case "me":
    case "stats":
      tell(player, statsLines(stateOf(player)).join("\n"));
      return;

    case "help":
      usage(player);
      return;

    case "list":
      listQuirks(player);
      return;

    case "info":
      quirkInfo(player, (rest[0] ?? "").toLowerCase());
      return;

    case "hud": {
      const state = stateOf(player);
      state.hudEnabled = !state.hudEnabled;
      tell(player, `${COLORS.dim}HUD ${state.hudEnabled ? `${COLORS.good}on` : `${COLORS.bad}off`}`);
      return;
    }

    case "set":
    case "mastery":
    case "rank":
    case "stamina":
    case "reset":
      break;

    default:
      tell(player, `${COLORS.bad}Unknown subcommand "${sub}". Try !quirk help.`);
      return;
  }

  // ------------------------------------------------------------ operator-only
  if (!isOperator(player)) {
    tell(player, `${COLORS.bad}That subcommand is operator-only.`);
    return;
  }

  const targetName = rest[0];
  const target = targetName === "@s" || !targetName ? player : findPlayer(targetName);
  if (!target || !isValid(target)) {
    tell(player, `${COLORS.bad}Player "${targetName}" is not online.`);
    return;
  }
  const state = stateOf(target);
  const value = rest[1];

  switch (sub.toLowerCase()) {
    case "set": {
      const id = (value ?? "").toLowerCase();
      const chosen = id === "random" ? rollQuirkId() : id;
      if (!getQuirk(chosen)) {
        tell(player, `${COLORS.bad}No quirk with id "${chosen}". Try !quirk list.`);
        return;
      }
      grantQuirk(target, state, chosen);
      tell(player, `${COLORS.good}${target.name} → ${getQuirk(chosen).name}`);
      return;
    }

    case "mastery": {
      const level = Number.parseInt(value ?? "", 10);
      if (Number.isNaN(level)) {
        tell(player, `${COLORS.bad}Usage: !quirk mastery <player> <1-${MASTERY.max}>`);
        return;
      }
      state.mastery = level;
      state.xp = 0;
      tell(player, `${COLORS.good}${target.name} mastery → ${state.mastery}`);
      return;
    }

    case "rank": {
      const rank = Number.parseInt(value ?? "", 10);
      if (Number.isNaN(rank)) {
        tell(player, `${COLORS.bad}Usage: !quirk rank <player> <0-5>`);
        return;
      }
      state.rank = rank;
      tell(player, `${COLORS.good}${target.name} rank → ${RANK_NAMES[state.rank]}`);
      return;
    }

    case "stamina": {
      if ((value ?? "").toLowerCase() === "full") {
        state.stamina = state.maxStamina;
      } else {
        const amount = Number.parseFloat(value ?? "");
        if (Number.isNaN(amount)) {
          tell(player, `${COLORS.bad}Usage: !quirk stamina <player> <amount|full>`);
          return;
        }
        state.stamina = amount;
      }
      state.recover();
      tell(player, `${COLORS.good}${target.name} stamina → ${Math.floor(state.stamina)}`);
      return;
    }

    case "reset": {
      state.initialised = false;
      state.mastery = MASTERY.min;
      state.xp = 0;
      state.rank = 0;
      state.clearCooldowns();
      grantQuirk(target, state, rollQuirkId());
      tell(player, `${COLORS.good}${target.name} re-registered.`);
      return;
    }
  }
}

export function registerCommands() {
  // Guaranteed path: /scriptevent mha:quirk <args>
  system.afterEvents.scriptEventReceive.subscribe(
    (event) => {
      if (event.id !== "mha:quirk" && event.id !== "mha:q") return;
      const source = event.sourceEntity;
      if (!source || source.typeId !== "minecraft:player") return;
      runCommand(source, event.message.trim().split(/\s+/).filter(Boolean));
    },
    { namespaces: ["mha"] }
  );

  // Convenience path: !quirk <args> in chat.
  try {
    world.beforeEvents.chatSend.subscribe((event) => {
      const message = event.message.trim();
      if (!message.startsWith(PREFIX)) return;
      const args = message.slice(PREFIX.length).split(/\s+/).filter(Boolean);
      const [command, ...rest] = args;
      if (!["quirk", "q", "hero"].includes((command ?? "").toLowerCase())) return;

      event.cancel = true;
      const sender = event.sender;
      // Chat handlers run in a read-only context, so defer the real work.
      system.run(() => runCommand(sender, rest));
    });
  } catch (err) {
    console.warn(
      `[PlusUltra] chat commands unavailable on this runtime (${err}); use /scriptevent mha:quirk instead.`
    );
  }
}
