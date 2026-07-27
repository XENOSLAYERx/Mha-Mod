/**
 * Per-player persistent state.
 *
 * Durable values (quirk, mastery, rank, stamina) live in entity dynamic
 * properties so they survive relogs and world reloads. Volatile values
 * (cooldowns, regen delay, transient flags) live in memory and reset on join,
 * which is deliberate - nobody should log out to dodge a cooldown, but nobody
 * should log in to a stale one either.
 */

import { DP, STAMINA, MASTERY, EXHAUSTION } from "./constants.js";
import { clamp, roundTo } from "./util.js";
import { safe, system } from "./compat.js";

const volatile = new Map();

function volatileFor(playerId) {
  let entry = volatile.get(playerId);
  if (!entry) {
    entry = {
      cooldowns: new Map(),
      flags: new Map(),
      regenBlocked: 0,
      exhaustedFor: 0
    };
    volatile.set(playerId, entry);
  }
  return entry;
}

export function forgetPlayer(playerId) {
  volatile.delete(playerId);
}

function masteryKey(quirkId) {
  return `mha:m_${quirkId}`;
}

function xpKey(quirkId) {
  return `mha:x_${quirkId}`;
}

/** Total XP required to advance from `level` to `level + 1`. */
export function xpForLevel(level) {
  return Math.round(MASTERY.base * level ** MASTERY.curve);
}

export class PlayerState {
  constructor(player) {
    this.player = player;
    this.v = volatileFor(player.id);
  }

  // ---------------------------------------------------------------- storage

  #get(key, fallback) {
    const value = safe(() => this.player.getDynamicProperty(key), "dp-get");
    return value === undefined ? fallback : value;
  }

  #set(key, value) {
    safe(() => this.player.setDynamicProperty(key, value), "dp-set");
  }

  // ------------------------------------------------------------------ quirk

  get initialised() {
    return this.#get(DP.initialised, false) === true;
  }

  set initialised(value) {
    this.#set(DP.initialised, Boolean(value));
  }

  get quirkId() {
    return this.#get(DP.quirk, "quirkless");
  }

  set quirkId(id) {
    this.#set(DP.quirk, String(id));
    this.v.cooldowns.clear();
    this.v.flags.clear();
    this.mode = 0;
  }

  get isQuirkless() {
    return this.quirkId === "quirkless";
  }

  // ---------------------------------------------------------------- stamina

  get maxStamina() {
    const rankBonus = this.rank * STAMINA.perRank;
    const quirklessBonus = this.isQuirkless ? STAMINA.quirklessBonusMax : 0;
    return STAMINA.base + rankBonus + quirklessBonus;
  }

  get stamina() {
    return clamp(this.#get(DP.stamina, STAMINA.base), 0, this.maxStamina);
  }

  set stamina(value) {
    this.#set(DP.stamina, roundTo(clamp(value, 0, this.maxStamina), 2));
  }

  /** Returns true if the cost was affordable and deducted. */
  spendStamina(amount) {
    if (amount <= 0) return true;
    if (this.stamina < amount) return false;
    this.stamina -= amount;
    this.v.regenBlocked = STAMINA.regenDelay;
    if (this.stamina <= 0.01) this.exhaust();
    return true;
  }

  restoreStamina(amount) {
    this.stamina += amount;
  }

  // ------------------------------------------------------------- exhaustion

  exhaust(duration = EXHAUSTION.duration) {
    this.v.exhaustedFor = Math.max(this.v.exhaustedFor, duration);
  }

  get isExhausted() {
    return this.v.exhaustedFor > 0;
  }

  /** Clear Quirk Exhaustion early. */
  recover() {
    this.v.exhaustedFor = 0;
    this.v.regenBlocked = 0;
  }

  // ---------------------------------------------------------------- mastery

  get mastery() {
    return clamp(this.#get(masteryKey(this.quirkId), MASTERY.min), MASTERY.min, MASTERY.max);
  }

  set mastery(level) {
    this.#set(masteryKey(this.quirkId), clamp(Math.floor(level), MASTERY.min, MASTERY.max));
  }

  get xp() {
    return this.#get(xpKey(this.quirkId), 0);
  }

  set xp(value) {
    this.#set(xpKey(this.quirkId), Math.max(0, Math.floor(value)));
  }

  /** @returns {number} new mastery level if the player levelled up, else 0 */
  addXp(amount) {
    if (this.isQuirkless) return 0;
    let level = this.mastery;
    if (level >= MASTERY.max) return 0;
    let xp = this.xp + amount;
    let levelled = 0;
    while (level < MASTERY.max && xp >= xpForLevel(level)) {
      xp -= xpForLevel(level);
      level += 1;
      levelled = level;
    }
    this.mastery = level;
    this.xp = xp;
    return levelled;
  }

  /** 0 at mastery 1, 1 at mastery 10. Drives every scaling curve. */
  get masteryRatio() {
    return (this.mastery - MASTERY.min) / (MASTERY.max - MASTERY.min);
  }

  get costMultiplier() {
    return 1 + (MASTERY.costAtMax - 1) * this.masteryRatio;
  }

  get cooldownMultiplier() {
    return 1 + (MASTERY.cooldownAtMax - 1) * this.masteryRatio;
  }

  /** Temporary multiplier from the Trigger drug. 1.0 when not dosed. */
  get boostMultiplier() {
    return this.cooldownRemaining("boost") > 0 ? 1.6 : 1;
  }

  get powerMultiplier() {
    return (1 + (MASTERY.powerAtMax - 1) * this.masteryRatio) * this.boostMultiplier;
  }

  // ------------------------------------------------------------------- rank

  get rank() {
    return clamp(this.#get(DP.rank, 0), 0, STAMINA.maxRank);
  }

  set rank(value) {
    this.#set(DP.rank, clamp(Math.floor(value), 0, STAMINA.maxRank));
  }

  // ----------------------------------------------------- quirk scratch data

  /** Generic small integer slot quirks use for stance / element / mode. */
  get mode() {
    return this.#get(DP.mode, 0);
  }

  set mode(value) {
    this.#set(DP.mode, Math.floor(value));
  }

  /** Generic counter (Zero Gravity touches, OFA stacks, ...). */
  get charges() {
    return this.#get(DP.charges, 0);
  }

  set charges(value) {
    this.#set(DP.charges, Math.floor(value));
  }

  /** Signed meter, negative = cold, positive = hot. Half-Cold Half-Hot. */
  get heat() {
    return this.#get(DP.heat, 0);
  }

  set heat(value) {
    this.#set(DP.heat, clamp(roundTo(value, 2), -100, 100));
  }

  get hudEnabled() {
    return this.#get(DP.hudEnabled, true) !== false;
  }

  set hudEnabled(value) {
    this.#set(DP.hudEnabled, Boolean(value));
  }

  // -------------------------------------------------------------- cooldowns

  cooldownRemaining(key) {
    const until = this.v.cooldowns.get(key);
    if (until === undefined) return 0;
    const remaining = until - system.currentTick;
    if (remaining <= 0) {
      this.v.cooldowns.delete(key);
      return 0;
    }
    return remaining;
  }

  setCooldown(key, ticks) {
    if (ticks <= 0) return;
    this.v.cooldowns.set(key, system.currentTick + Math.floor(ticks));
  }

  clearCooldown(key) {
    this.v.cooldowns.delete(key);
  }

  // ------------------------------------------------- quirk suppression lock

  /**
   * Block all ability use for `ticks`. Used by Erasure (from outside) and by
   * self-inflicted failure states such as Electrification's short-circuit.
   */
  lockQuirk(ticks, reason) {
    this.setCooldown("quirk_lock", ticks);
    this.setFlag("quirk_lock_reason", reason);
  }

  get quirkLock() {
    return this.cooldownRemaining("quirk_lock");
  }

  get quirkLockReason() {
    return this.flag("quirk_lock_reason", "Your quirk will not respond.");
  }

  clearCooldowns() {
    this.v.cooldowns.clear();
  }

  // ------------------------------------------------------------------ flags

  flag(key, fallback = undefined) {
    return this.v.flags.has(key) ? this.v.flags.get(key) : fallback;
  }

  setFlag(key, value) {
    this.v.flags.set(key, value);
  }

  clearFlag(key) {
    this.v.flags.delete(key);
  }
}

/** Convenience wrapper - PlayerState is cheap, so it is not cached. */
export function stateOf(player) {
  return new PlayerState(player);
}
