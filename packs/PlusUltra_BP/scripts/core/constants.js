/** Central tuning table. Everything balance-related lives here. */

export const NS = "mha";

/** Dynamic-property keys stored on the player entity. */
export const DP = {
  quirk: "mha:quirk",
  stamina: "mha:stamina",
  mastery: "mha:mastery",
  xp: "mha:xp",
  rank: "mha:rank",
  mode: "mha:mode",
  charges: "mha:charges",
  heat: "mha:heat",
  initialised: "mha:initialised",
  hudEnabled: "mha:hud"
};

export const TICKS = {
  /** Main gameplay loop - stamina regen, passives, drawbacks. */
  engine: 5,
  /** HUD refresh. Slower than the engine to keep the action bar readable. */
  hud: 5
};

export const STAMINA = {
  base: 100,
  /** Extra max stamina per hero rank (Provisional License consumed). */
  perRank: 20,
  maxRank: 5,
  /** Regenerated per engine tick. */
  regen: 1.6,
  /** Quirkless players trade abilities for endurance. */
  quirklessRegenMultiplier: 2.0,
  quirklessBonusMax: 50,
  /** Engine ticks after an ability before regen resumes. */
  regenDelay: 8,
  /** Sprinting suppresses regen a little. */
  sprintingRegenMultiplier: 0.5
};

export const EXHAUSTION = {
  /** Engine ticks of Quirk Exhaustion applied when stamina bottoms out. */
  duration: 60,
  slowness: 1,
  weakness: 1
};

export const MASTERY = {
  min: 1,
  max: 10,
  /** XP needed to reach level n+1 = base * n^curve. */
  base: 40,
  curve: 1.35,
  /** XP granted per successful ability use. */
  xpPerUse: 5,
  /** Cost multiplier at max mastery (linear interpolation from 1.0). */
  costAtMax: 0.55,
  /** Cooldown multiplier at max mastery. */
  cooldownAtMax: 0.6,
  /** Power multiplier at max mastery. */
  powerAtMax: 1.75
};

export const RANK_NAMES = [
  "Unlicensed",
  "Provisional",
  "Sidekick",
  "Pro Hero",
  "Top 10",
  "Number One"
];

export const ITEMS = {
  gauntlet: "mha:hero_gauntlet",
  serum: "mha:quirk_serum",
  registry: "mha:quirk_registry",
  license: "mha:hero_license",
  captureWeapon: "mha:capture_weapon",
  energyDrink: "mha:support_drink",
  trigger: "mha:trigger_drug"
};

/** Probability a newly registered player rolls a quirk at all. */
export const QUIRK_CHANCE = 0.8;

export const COLORS = {
  accent: "§e",
  good: "§a",
  warn: "§6",
  bad: "§c",
  dim: "§7",
  info: "§b",
  reset: "§r"
};
