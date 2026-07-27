/**
 * Logic tests for the parts of the add-on that are pure enough to run outside
 * Minecraft: vector/bar maths, the mastery curve, stamina and cooldown
 * bookkeeping, quirk registration, and every quirk's declared shape.
 *
 *   npm test
 *
 * `@minecraft/server` is swapped for a stub by tools/test-loader.mjs.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { makeFakePlayer, system } from "./stubs/minecraft-server.mjs";

const BP = "../packs/PlusUltra_BP/scripts";

const { bar, clamp, distance, normalize, pickWeighted, raySamples, ticksToSeconds } =
  await import(`${BP}/core/util.js`);
const { PlayerState, xpForLevel } = await import(`${BP}/core/state.js`);
const { MASTERY, STAMINA } = await import(`${BP}/core/constants.js`);
const { abilityCooldown, abilityCost } = await import(`${BP}/core/abilities.js`);
await import(`${BP}/quirks/index.js`);
const { allQuirks, getQuirk, rollableQuirks } = await import(`${BP}/core/registry.js`);
const { rollQuirkId } = await import(`${BP}/core/onboarding.js`);

let nextId = 0;
function freshState() {
  const player = makeFakePlayer(`p${nextId++}`);
  return new PlayerState(player);
}

// ------------------------------------------------------------------ util.js

test("clamp keeps values inside the range", () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(99, 0, 10), 10);
});

test("normalize produces a unit vector", () => {
  const v = normalize({ x: 3, y: 0, z: 4 });
  assert.ok(Math.abs(Math.hypot(v.x, v.y, v.z) - 1) < 1e-9);
  const zero = normalize({ x: 0, y: 0, z: 0 });
  assert.deepEqual(zero, { x: 0, y: 0, z: 0 });
});

test("raySamples walks the full distance in even steps", () => {
  const points = raySamples({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, 10, 1);
  assert.equal(points.length, 11);
  assert.ok(Math.abs(distance(points.at(-1), { x: 0, y: 0, z: 10 })) < 1e-9);
});

test("bar renders a proportional segmented meter", () => {
  assert.equal(bar(0, 100, 10), "░".repeat(10));
  assert.equal(bar(100, 100, 10), "█".repeat(10));
  assert.equal(bar(50, 100, 10), "█".repeat(5) + "░".repeat(5));
  assert.equal(bar(5, 0, 10), "░".repeat(10), "a zero maximum must not divide by zero");
});

test("ticksToSeconds converts at 20 tps", () => {
  assert.equal(ticksToSeconds(20), "1s");
  assert.equal(ticksToSeconds(30), "1.5s");
});

test("pickWeighted only ever returns supplied values", () => {
  const entries = [["a", 1], ["b", 99]];
  for (let i = 0; i < 200; i++) assert.ok(["a", "b"].includes(pickWeighted(entries)));
});

test("pickWeighted respects the weights", () => {
  let heavy = 0;
  for (let i = 0; i < 4000; i++) if (pickWeighted([["light", 1], ["heavy", 9]]) === "heavy") heavy++;
  assert.ok(heavy > 3200 && heavy < 3900, `expected ~90% heavy, got ${heavy / 40}%`);
});

// ----------------------------------------------------------------- state.js

test("stamina is clamped to the pool and never goes negative", () => {
  const state = freshState();
  state.quirkId = "explosion";
  state.stamina = 9999;
  assert.equal(state.stamina, state.maxStamina);
  state.stamina = -50;
  assert.equal(state.stamina, 0);
});

test("spendStamina refuses when the pool is too low", () => {
  const state = freshState();
  state.quirkId = "explosion";
  state.stamina = 10;
  assert.equal(state.spendStamina(25), false);
  assert.equal(state.stamina, 10, "a failed spend must not deduct anything");
  assert.equal(state.spendStamina(10), true);
  assert.equal(state.stamina, 0);
});

test("bottoming out the pool triggers Quirk Exhaustion", () => {
  const state = freshState();
  state.quirkId = "explosion";
  state.stamina = 5;
  assert.equal(state.isExhausted, false);
  state.spendStamina(5);
  assert.equal(state.isExhausted, true);
  state.recover();
  assert.equal(state.isExhausted, false);
});

test("hero rank and quirklessness widen the stamina pool", () => {
  const state = freshState();
  state.quirkId = "explosion";
  assert.equal(state.maxStamina, STAMINA.base);
  state.rank = 2;
  assert.equal(state.maxStamina, STAMINA.base + 2 * STAMINA.perRank);
  state.rank = 99;
  assert.equal(state.rank, STAMINA.maxRank, "rank is capped");

  const quirkless = freshState();
  assert.equal(quirkless.quirkId, "quirkless");
  assert.equal(quirkless.maxStamina, STAMINA.base + STAMINA.quirklessBonusMax);
});

test("mastery levels up along the XP curve and stops at the cap", () => {
  const state = freshState();
  state.quirkId = "explosion";
  assert.equal(state.mastery, MASTERY.min);

  state.addXp(xpForLevel(1));
  assert.equal(state.mastery, 2);

  let uses = 0;
  while (state.mastery < MASTERY.max && uses < 5000) {
    state.addXp(MASTERY.xpPerUse);
    uses += 1;
  }
  assert.equal(state.mastery, MASTERY.max);
  assert.ok(uses > 200 && uses < 1200, `maxing took ${uses} ability uses — check the curve`);
  assert.equal(state.addXp(1000), 0, "no level-up is reported once maxed");
});

test("mastery is tracked per quirk, not globally", () => {
  const state = freshState();
  state.quirkId = "explosion";
  state.mastery = 7;
  state.quirkId = "frog";
  assert.equal(state.mastery, MASTERY.min);
  state.quirkId = "explosion";
  assert.equal(state.mastery, 7);
});

test("quirkless players earn no mastery", () => {
  const state = freshState();
  assert.equal(state.quirkId, "quirkless");
  assert.equal(state.addXp(9999), 0);
});

test("scaling multipliers move the right way with mastery", () => {
  const state = freshState();
  state.quirkId = "explosion";
  const low = {
    cost: state.costMultiplier,
    cooldown: state.cooldownMultiplier,
    power: state.powerMultiplier
  };
  state.mastery = MASTERY.max;
  assert.ok(state.costMultiplier < low.cost, "cost should fall");
  assert.ok(state.cooldownMultiplier < low.cooldown, "cooldown should fall");
  assert.ok(state.powerMultiplier > low.power, "power should rise");
  assert.ok(Math.abs(state.powerMultiplier - MASTERY.powerAtMax) < 1e-9);
});

test("cooldowns expire on the tick clock", () => {
  const state = freshState();
  system.currentTick = 1000;
  state.setCooldown("test", 40);
  assert.equal(state.cooldownRemaining("test"), 40);
  system.currentTick = 1030;
  assert.equal(state.cooldownRemaining("test"), 10);
  system.currentTick = 1040;
  assert.equal(state.cooldownRemaining("test"), 0);
});

test("quirk lock blocks and then releases", () => {
  const state = freshState();
  system.currentTick = 2000;
  state.lockQuirk(100, "ERASED");
  assert.equal(state.quirkLock, 100);
  assert.equal(state.quirkLockReason, "ERASED");
  system.currentTick = 2100;
  assert.equal(state.quirkLock, 0);
});

test("the Trigger boost multiplies power and then lapses", () => {
  const state = freshState();
  state.quirkId = "explosion";
  system.currentTick = 3000;
  const base = state.powerMultiplier;
  state.setCooldown("boost", 200);
  assert.ok(Math.abs(state.powerMultiplier - base * 1.6) < 1e-9);
  system.currentTick = 3200;
  assert.equal(state.powerMultiplier, base);
});

// -------------------------------------------------------------- registry.js

test("every quirk declares the fields the engine reads", () => {
  for (const quirk of allQuirks()) {
    assert.ok(quirk.id, "missing id");
    assert.ok(quirk.name, `${quirk.id}: missing name`);
    assert.ok(quirk.description, `${quirk.id}: missing description`);
    assert.ok(
      ["common", "uncommon", "rare", "legendary"].includes(quirk.rarity),
      `${quirk.id}: bad rarity "${quirk.rarity}"`
    );
    for (const slot of ["primary", "secondary"]) {
      const ability = quirk[slot];
      assert.ok(ability, `${quirk.id}: missing ${slot}`);
      assert.equal(typeof ability.run, "function", `${quirk.id}.${slot}: run must be a function`);
      assert.equal(typeof ability.name, "string", `${quirk.id}.${slot}: missing name`);
      assert.equal(typeof ability.description, "string", `${quirk.id}.${slot}: missing description`);
      assert.ok(ability.cost >= 0, `${quirk.id}.${slot}: negative cost`);
      assert.ok(ability.cooldown >= 0, `${quirk.id}.${slot}: negative cooldown`);
    }
    for (const hook of ["passive", "onHit", "onHurt", "hud"]) {
      if (quirk[hook] !== undefined) {
        assert.equal(typeof quirk[hook], "function", `${quirk.id}.${hook} must be a function`);
      }
    }
  }
});

test("the pack ships 12 rollable quirks plus Quirkless", () => {
  assert.equal(allQuirks().length, 13);
  assert.equal(rollableQuirks().length, 12);
  assert.ok(getQuirk("quirkless"));
  assert.equal(
    rollableQuirks().some((q) => q.id === "quirkless"),
    false,
    "Quirkless must never be rolled at random"
  );
});

test("quirk ids are unique and snake_case", () => {
  const ids = allQuirks().map((q) => q.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z][a-z0-9_]*$/);
});

test("rollQuirkId always returns a registered quirk", () => {
  const known = new Set(allQuirks().map((q) => q.id));
  for (let i = 0; i < 500; i++) assert.ok(known.has(rollQuirkId()));
});

test("roughly 20% of rolls come back Quirkless", () => {
  let quirkless = 0;
  const runs = 5000;
  for (let i = 0; i < runs; i++) if (rollQuirkId() === "quirkless") quirkless += 1;
  const ratio = quirkless / runs;
  assert.ok(ratio > 0.15 && ratio < 0.25, `expected ~0.20, got ${ratio.toFixed(3)}`);
});

// ------------------------------------------------------------- abilities.js

test("mastery makes abilities cheaper and faster, never free", () => {
  const state = freshState();
  state.quirkId = "one_for_all";
  const smash = getQuirk("one_for_all").primary;

  state.mastery = MASTERY.min;
  const novice = { cost: abilityCost(state, smash), cooldown: abilityCooldown(state, smash) };
  state.mastery = MASTERY.max;
  const master = { cost: abilityCost(state, smash), cooldown: abilityCooldown(state, smash) };

  assert.ok(master.cost < novice.cost);
  assert.ok(master.cooldown < novice.cooldown);
  assert.ok(master.cost > 0, "abilities must always cost something");
});

test("every ability runs end to end without throwing", async () => {
  const { activate } = await import(`${BP}/core/abilities.js`);
  const warnings = [];
  const realWarn = console.warn;
  console.warn = (message) => warnings.push(String(message));

  try {
    for (const quirk of allQuirks()) {
      for (const slot of ["primary", "secondary"]) {
        const player = makeFakePlayer(`run-${quirk.id}-${slot}`);
        const state = new PlayerState(player);
        state.quirkId = quirk.id;
        state.rank = STAMINA.maxRank;
        state.mastery = MASTERY.max;
        state.stamina = state.maxStamina;
        system.currentTick += 10_000;
        activate(player, slot);
      }
    }
  } finally {
    console.warn = realWarn;
  }

  const thrown = warnings.filter((w) => w.includes("threw"));
  assert.deepEqual(thrown, [], `abilities threw:\n${thrown.join("\n")}`);
});

test("every passive, melee rider and HUD hook survives a hostile runtime", async () => {
  const { triggerOnHit, triggerOnHurt, triggerPassive } = await import(`${BP}/core/abilities.js`);
  const { renderHud } = await import(`${BP}/core/hud.js`);
  const warnings = [];
  const realWarn = console.warn;
  console.warn = (message) => warnings.push(String(message));

  try {
    for (const quirk of allQuirks()) {
      // Exercise both postures: grounded/dry, and airborne/sneaking/submerged.
      for (const posture of [
        { isSneaking: false, isOnGround: true, isInWater: false, isSprinting: false },
        { isSneaking: true, isOnGround: false, isInWater: true, isSprinting: true }
      ]) {
        const player = Object.assign(makeFakePlayer(`hook-${quirk.id}`), posture);
        const state = new PlayerState(player);
        state.quirkId = quirk.id;
        state.stamina = state.maxStamina;
        state.heat = -80;
        state.charges = 5;
        triggerPassive(player, state);
        triggerOnHit(player, makeFakePlayer("victim"));
        triggerOnHurt(player, { damage: 4, damageSource: { cause: "entityAttack" } });
        renderHud(player, state);
      }
    }
  } finally {
    console.warn = realWarn;
  }

  assert.deepEqual(warnings, [], `hooks reported errors:\n${warnings.join("\n")}`);
});

test("activating an ability spends stamina and starts the cooldown", async () => {
  const { activate } = await import(`${BP}/core/abilities.js`);
  const player = makeFakePlayer("spender");
  const state = new PlayerState(player);
  state.quirkId = "explosion";
  state.stamina = state.maxStamina;
  system.currentTick += 10_000;

  const before = state.stamina;
  activate(player, "primary");
  assert.ok(state.stamina < before, "stamina should have been spent");
  assert.ok(state.cooldownRemaining("explosion:primary") > 0, "cooldown should be running");
  assert.ok(state.xp > 0, "a successful use should award mastery XP");
});

test("a locked quirk cannot be activated", async () => {
  const { activate } = await import(`${BP}/core/abilities.js`);
  const player = makeFakePlayer("erased");
  const state = new PlayerState(player);
  state.quirkId = "explosion";
  state.stamina = state.maxStamina;
  system.currentTick += 10_000;
  state.lockQuirk(200, "ERASED");

  const before = state.stamina;
  activate(player, "primary");
  assert.equal(state.stamina, before, "a locked quirk must not spend stamina");
  assert.equal(state.cooldownRemaining("explosion:primary"), 0);
});

test("main.js boots cleanly against the stub runtime", async () => {
  const warnings = [];
  const realWarn = console.warn;
  console.warn = (message) => warnings.push(String(message));
  try {
    await import(`${BP}/main.js`);
  } finally {
    console.warn = realWarn;
  }
  assert.ok(
    warnings.some((w) => w.includes("13 quirks registered")),
    `expected the ready banner, got: ${warnings.join(" | ")}`
  );
});

test("no ability costs more than a starting player's whole pool", () => {
  const state = freshState();
  for (const quirk of allQuirks()) {
    state.quirkId = quirk.id;
    for (const slot of ["primary", "secondary"]) {
      const cost = abilityCost(state, quirk[slot]);
      assert.ok(
        cost <= STAMINA.base,
        `${quirk.id}.${slot} costs ${cost}, more than the ${STAMINA.base} base pool`
      );
    }
  }
});
