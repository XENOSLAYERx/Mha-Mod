/**
 * Plus Ultra — My Hero Academia add-on for Minecraft Bedrock.
 *
 * Entry point: wires the engine loop and the handful of events the add-on
 * listens to. All gameplay lives in ./core and ./quirks.
 */

import "./quirks/index.js";

import { world, system, effect, isValid } from "./core/compat.js";
import { TICKS, STAMINA, EXHAUSTION, COLORS } from "./core/constants.js";
import { stateOf, forgetPlayer } from "./core/state.js";
import { triggerOnHit, triggerOnHurt, triggerPassive } from "./core/abilities.js";
import { renderHud } from "./core/hud.js";
import { handleItemUse } from "./core/items.js";
import { ensureRegistered } from "./core/onboarding.js";
import { registerCommands } from "./core/commands.js";
import { allQuirks } from "./core/registry.js";

// --------------------------------------------------------------- engine loop

function tickPlayer(player) {
  const state = stateOf(player);

  if (ensureRegistered(player, state)) return; // freshly rolled - skip a beat

  // Quirk Exhaustion: the price of running the tank dry.
  if (state.v.exhaustedFor > 0) {
    state.v.exhaustedFor -= 1;
    effect(player, "slowness", TICKS.engine + 5, EXHAUSTION.slowness);
    effect(player, "weakness", TICKS.engine + 5, EXHAUSTION.weakness);
    effect(player, "mining_fatigue", TICKS.engine + 5, 0);
  }

  // Stamina regeneration.
  if (state.v.regenBlocked > 0) {
    state.v.regenBlocked -= 1;
  } else if (state.stamina < state.maxStamina) {
    let regen = STAMINA.regen;
    if (state.isQuirkless) regen *= STAMINA.quirklessRegenMultiplier;
    if (player.isSprinting) regen *= STAMINA.sprintingRegenMultiplier;
    if (state.isExhausted) regen *= 0.4;
    state.restoreStamina(regen);
  }

  triggerPassive(player, state);
  renderHud(player, state);
}

function engineTick() {
  for (const player of world.getAllPlayers()) {
    if (!isValid(player)) continue;
    try {
      tickPlayer(player);
    } catch (err) {
      console.warn(`[PlusUltra] engine tick failed for ${player.name}: ${err}`);
    }
  }
}

// -------------------------------------------------------------------- events

function registerEvents() {
  world.afterEvents.itemUse.subscribe((event) => {
    const player = event.source;
    if (!player || player.typeId !== "minecraft:player") return;
    handleItemUse(player, event.itemStack);
  });

  world.afterEvents.entityHitEntity.subscribe((event) => {
    const attacker = event.damagingEntity;
    const victim = event.hitEntity;
    if (!attacker || attacker.typeId !== "minecraft:player") return;
    if (!victim || !isValid(victim)) return;
    triggerOnHit(attacker, victim);
  });

  world.afterEvents.entityHurt.subscribe((event) => {
    const victim = event.hurtEntity;
    if (!victim || victim.typeId !== "minecraft:player") return;
    triggerOnHurt(victim, event);
  });

  world.afterEvents.playerSpawn.subscribe((event) => {
    if (!event.initialSpawn) return;
    const player = event.player;
    const state = stateOf(player);
    const fresh = ensureRegistered(player, state);
    if (!fresh) {
      player.sendMessage(
        `${COLORS.dim}Plus Ultra loaded. §f!quirk§7 for your status, §f!quirk help§7 for commands.`
      );
    }
  });

  world.afterEvents.playerLeave.subscribe((event) => {
    forgetPlayer(event.playerId);
  });
}

// ---------------------------------------------------------------- bootstrap

system.run(() => {
  registerEvents();
  registerCommands();
  system.runInterval(engineTick, TICKS.engine);
  console.warn(`[PlusUltra] ready — ${allQuirks().length} quirks registered.`);
});
