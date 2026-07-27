# The Prompt

## What was originally asked

> "Make a mha minecraft bedrock mod"

That prompt is missing everything a builder needs to know: which Minecraft
edition and version, what "mod" means on Bedrock (there are no Forge mods —
only add-ons), which quirks, how the player triggers them, how power is
balanced, and what "done" looks like. Below is the rewritten version, followed
by the implementation that satisfies it.

---

## Rewritten prompt

> Build **"Plus Ultra"**, a *My Hero Academia* add-on for **Minecraft Bedrock
> Edition** (v1.21.70+), as a paired behavior pack + resource pack driven by the
> `@minecraft/server` Script API. Ship it as an installable `.mcaddon`.
>
> ### 1. Quirk system (the core)
> * Every player has exactly one **Quirk**, persisted across sessions via entity
>   dynamic properties.
> * On first join, roll a quirk: **80% quirked / 20% Quirkless**, mirroring the
>   series' population statistic. Quirkless players are not dead weight — they
>   get a compensating passive (higher stamina pool + faster regen) and can
>   awaken later.
> * Ship **at least 12 canon-flavoured quirks**, each with a *distinct*
>   playstyle — not 12 reskins of "shoot a projectile". Each quirk defines:
>   a **primary** ability, a **secondary** ability, an optional **passive**
>   ticked buff, and an optional **on-melee-hit** effect.
>
> ### 2. Resource economy (so quirks aren't spam)
> * **Stamina**: 0–100 pool, drains per activation, regenerates over time,
>   pauses regen briefly after use. Hitting zero inflicts **Quirk Exhaustion**
>   (slowness + mining fatigue + weakness) — the anime's "overuse" drawback.
> * **Cooldowns**: per-ability, in ticks, independent of stamina.
> * **Mastery**: 1–10 per quirk, earned by using it. Higher mastery = cheaper,
>   faster, stronger. This is the progression loop.
> * **Quirk-specific drawbacks**: One For All recoils on the user, Half-Cold
>   Half-Hot overheats/frostbites if one side is spammed, Electrification
>   short-circuits, Navel Laser causes stomach ache, Zero Gravity has a
>   five-touch limit, Erasure needs to blink.
>
> ### 3. Controls that work within Bedrock's input limits
> * A craftable **Hero Gauntlet** is the activation item:
>   **Use** = primary, **Sneak + Use** = secondary.
> * A **Quirk Registry** book opens a UI (`@minecraft/server-ui`) showing the
>   player's quirk, stats, mastery, ability costs, and the full quirk codex.
> * Admin/creative control through `/scriptevent mha:*` **and** `!` chat
>   commands, with chat registration failing soft if the runtime lacks it.
>
> ### 4. Items, gear, crafting
> * Hero Gauntlet, Quirk Serum (reroll), Quirk Registry, Provisional Hero
>   License (raises stamina cap / hero rank), Capture Weapon (binds a target),
>   Support Energy Drink (restores stamina), Trigger (villain drug: huge power,
>   brutal drawback), and a 4-piece **Hero Costume** armour set.
> * Every item needs a real crafting recipe, a 16×16 texture, and a lang entry.
>
> ### 5. HUD
> * Action-bar readout, refreshed a few times a second: quirk name, a segmented
>   stamina bar, mastery level, active cooldowns, exhaustion warning.
>
> ### 6. Engineering requirements
> * ES-module scripts, one file per quirk, registered through a single registry
>   so adding quirk #13 is a one-file change.
> * A **compatibility shim** for API signatures that changed between
>   `@minecraft/server` 1.x and 2.x (`applyKnockback`), and defensive wrappers
>   around particles/sounds so an unknown ID never breaks a whole ability.
> * No hand-drawn binary assets checked in blind: textures are produced by a
>   committed generator script so they can be regenerated or restyled.
> * A build script that emits `dist/PlusUltra.mcaddon`.
> * Docs: install guide, quirk codex, controls reference, and a guide for
>   adding new quirks.
>
> ### 7. Definition of done
> Drop the `.mcaddon` on a Bedrock world, enable **Beta APIs**, craft the
> gauntlet, and every one of the 12 quirks fires with correct cost, cooldown,
> particles, sound, and drawback — with the HUD reflecting all of it.

---

## What was built against it

See [`README.md`](README.md) for install steps, [`docs/QUIRKS.md`](docs/QUIRKS.md)
for the codex, [`docs/CONTROLS.md`](docs/CONTROLS.md) for controls and commands,
and [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md) for adding your own quirks.
