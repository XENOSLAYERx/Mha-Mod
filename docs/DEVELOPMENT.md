# Development

## Layout

```
packs/PlusUltra_BP/scripts/
  main.js               engine loop + event wiring, nothing else
  core/
    util.js             pure maths — no Minecraft imports, fully unit-tested
    compat.js           defensive wrapper over @minecraft/server
    constants.js        every tuning number in the add-on
    state.js            PlayerState: persistence, stamina, mastery, cooldowns
    registry.js         quirk registration and lookup
    abilities.js        the activation pipeline
    hud.js              action bar + text summaries
    onboarding.js       first-join quirk roll
    items.js            custom item behaviour
    ui.js               Quirk Registry forms
    commands.js         !quirk and /scriptevent mha:quirk
  quirks/
    index.js            the manifest — importing a file registers its quirk
    <quirk>.js          one file per quirk
```

`core/` never imports from `quirks/`. Quirks import from `core/`. That keeps the
dependency graph acyclic and means a broken quirk cannot take the engine down.

## Adding a quirk

Two steps.

**1. Write `packs/PlusUltra_BP/scripts/quirks/gigantification.js`:**

```js
import { registerQuirk } from "../core/registry.js";
import { damage, effect, nearbyEntities, particle, sound } from "../core/compat.js";
import { COLORS } from "../core/constants.js";
import { sub } from "../core/util.js";

export default registerQuirk({
  id: "gigantification",          // snake_case, unique
  name: "Gigantification",
  rarity: "rare",                 // common | uncommon | rare | legendary
  category: "Transformation",
  description: "Grow to enormous size. Enormous reach, enormous target.",

  primary: {
    name: "Titan Step",
    description: "Stomp: damages and staggers everything within 5 blocks.",
    cost: 20,                     // stamina at mastery 1
    cooldown: 60,                 // ticks at mastery 1
    run(ctx) {
      for (const target of nearbyEntities(ctx.player, 5)) {
        damage(target, 6 * ctx.power, ctx.player);
      }
      particle(ctx.dimension, "minecraft:huge_explosion_emitter", ctx.origin);
      sound(ctx.dimension, "random.explode", ctx.origin);
      ctx.notify(`${COLORS.warn}Titan Step!`);
      // return false to abort — the cost and cooldown are refunded
    }
  },

  secondary: {
    name: "Growth",
    description: "Resistance and Strength for 10s.",
    cost: 15,
    cooldown: 200,
    run(ctx) {
      effect(ctx.player, "resistance", 200, 1);
      effect(ctx.player, "strength", 200, 1);
    }
  },

  // All optional:
  passive(ctx) {},                // every 5 ticks
  onHit(ctx, target) {},          // your melee landed
  onHurt(ctx, event) {},          // you took damage
  hud(ctx) { return undefined; }  // extra action-bar segment, or undefined
});
```

**2. Add one line to `quirks/index.js`:**

```js
import "./gigantification.js";
```

Then `npm run check`. The test suite asserts the shape of every registered
quirk and runs both abilities end to end, and `validate.mjs` fails the build if
you forget the `index.js` line.

## The ability context

Every `run`, `passive`, `onHit`, `onHurt` and `hud` receives one `ctx`:

| Field | What it is |
| --- | --- |
| `ctx.player` | The `Player` |
| `ctx.state` | Their `PlayerState` — stamina, mastery, flags, cooldowns |
| `ctx.dimension` | Shorthand for `player.dimension` |
| `ctx.origin` | Feet position |
| `ctx.eye` | Head position — use this for rays and beams |
| `ctx.view` | Normalised look direction |
| `ctx.power` | Mastery (and Trigger) scaling multiplier — multiply damage and durations by it |
| `ctx.mastery` | Raw 1–10 level |
| `ctx.scaled(n)` | `n * ctx.power` |
| `ctx.notify(text)` | Action bar |
| `ctx.say(text)` | Chat |

## Per-quirk state

Do not add new dynamic properties for one quirk. Use what `PlayerState`
already provides:

- `state.charges` / `state.heat` / `state.mode` — persisted small values
- `state.setFlag(key, value)` / `state.flag(key, fallback)` — in-memory,
  cleared on logout and on quirk change. Anything that should not survive a
  relog (stance timers, target lists) belongs here.
- `state.setCooldown(key, ticks)` / `state.cooldownRemaining(key)` — also
  usable for quirk-internal timers, not just abilities.
- `state.lockQuirk(ticks, reason)` — suppress all ability use, with the reason
  shown in the HUD. Erasure, short-circuits and Trigger withdrawal all use it.

## Why compat.js exists

`@minecraft/server` 2.0 changed two things the add-on relies on:

| API | 1.x | 2.x |
| --- | --- | --- |
| `applyKnockback` | `(dirX, dirZ, hStrength, vStrength)` | `({ x, z }, vStrength)` |
| `isValid` | method | property |

`compat.js` probes the modern form and falls back, so the same pack runs on
both. It also wraps every particle, sound, effect and damage call: a bad
particle ID degrades one visual, rather than throwing out of the middle of an
ability and leaving the player charged for something that never happened.

Call the game through `compat.js`. If you need something it doesn't wrap, add a
wrapper there rather than importing `@minecraft/server` into a quirk.

## Tooling

```bash
npm run validate   # JSON, manifest UUIDs, texture keys, imports, ESM syntax
npm test           # util maths, progression, registry shape, all abilities
npm run textures   # regenerate every PNG from tools/gen_textures.py
npm run build      # validate + test + dist/PlusUltra.mcaddon

node --import ./tools/test-register.mjs tools/gen_docs.mjs   # refresh docs/QUIRKS.md
```

The tests import the real modules with `@minecraft/server` swapped for
`tools/stubs/` via a Node resolver hook, so quirk logic is testable outside the
game. The stub deliberately implements very little — most calls fail and are
swallowed by `compat.js`, which is exactly the path the tests need to cover.

## Balance knobs

All in `core/constants.js`: `STAMINA`, `MASTERY`, `EXHAUSTION`, `QUIRK_CHANCE`,
`TICKS`. Per-ability numbers live on the abilities themselves. After changing
anything, re-run `node --import ./tools/test-register.mjs tools/gen_docs.mjs`
so `docs/QUIRKS.md` matches.
