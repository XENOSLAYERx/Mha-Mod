# Controls, Items and Commands

## Controls

Bedrock gives scripts one reliable input signal — "the player used an item" —
so the **Hero Gauntlet** multiplexes it.

| Input | Result |
| --- | --- |
| **Use** with the Hero Gauntlet | Primary ability |
| **Sneak + Use** with the Hero Gauntlet | Secondary ability |
| **Use** the Quirk Registry | Opens the codex UI |
| Melee attack | Fires your quirk's melee rider, if it has one |
| Sneak (some quirks) | Frog wall-clings, Erasure gets night vision |

"Use" is right-click on Windows, long-press on touch, and left trigger on a
controller.

Everything else is automatic: passives, stamina regeneration, heat drift,
short-circuits, exhaustion.

## Items

| Item | What it does | Recipe |
| --- | --- | --- |
| **Hero Gauntlet** | Activates your quirk. Use / Sneak + Use. | `I·I` / `IRI` / `·I·` — iron ingot, block of redstone |
| **Quirk Registry** | Opens the UI: your quirk, stats, full codex, HUD toggle. | shapeless: book + gold ingot + paper |
| **Quirk Serum** | Rerolls your quirk (never straight back into the same one). Consumed. | shapeless: glass bottle + ghast tear + nether wart + glowstone dust |
| **Provisional Hero License** | +1 hero rank, +20 max stamina, up to rank 5. Consumed. | `GGG` / `PEP` / `GGG` — gold ingot, paper, emerald |
| **Capture Weapon** | Works for any quirk: drags the target to you and roots them. | `SSS` / `SIS` / `SSS` — string, iron ingot |
| **Support Energy Drink** | +60 stamina and clears Quirk Exhaustion. Consumed. | shapeless: glass bottle + sugar + glowstone dust + melon slice → 2 |
| **Trigger** | Villain drug: ×1.6 quirk output and a full tank for 30s, then an empty pool, exhaustion, a 10s quirk lock and 3 hearts of damage. Consumed. | shapeless: glass bottle + fermented spider eye + blaze powder + redstone |
| **Hero Costume** (4 pieces) | Armour set: 3/8/6/3 protection, enchantable, repairable with iron or leather. | leather + iron, in the usual armour shapes |

## Commands

Two entry points, same command set:

```
!quirk <args>                        chat prefix
/scriptevent mha:quirk <args>        always available, works in command blocks
```

### Everyone

| Command | Result |
| --- | --- |
| `!quirk` | Your quirk, mastery, stamina, and both abilities with live costs |
| `!quirk list` | Every registered quirk with id, rarity and category |
| `!quirk info <id>` | Full detail for one quirk |
| `!quirk hud` | Toggle the action-bar HUD |
| `!quirk help` | Command list |

### Operators only

| Command | Result |
| --- | --- |
| `!quirk set <player> <id\|random>` | Assign a quirk (`@s` targets yourself) |
| `!quirk mastery <player> <1-10>` | Set mastery for that player's current quirk |
| `!quirk rank <player> <0-5>` | Set hero rank (max stamina) |
| `!quirk stamina <player> <amount\|full>` | Refill or set stamina |
| `!quirk reset <player>` | Wipe progression and re-roll |

Operator checks use `commandPermissionLevel`, so they respect the world's
normal op list.

## Reading the HUD

```
One For All │ Mst4 │ ████████░░ 84/100 │ Detroit Smash 2.1s │ COWL 9s
     │          │          │                   │                  └ per-quirk readout
     │          │          │                   └ shortest live cooldown
     │          │          └ stamina bar and exact value
     │          └ mastery level for this quirk
     └ quirk name, coloured by rarity
```

Per-quirk readouts: Half-Cold Half-Hot's heat meter, Zero Gravity's remaining
touches (`●●●○○`), One For All's Full Cowling timer, Hardening's stance,
Permeation's phase timer, Navel Laser's stomach strain, Electrification's
short-circuit, Erasure's dry-eye counter.

`✖ 4.0s` replaces the cooldown slot when your quirk is locked (erased, shorted
out, or in Trigger withdrawal); `EXHAUSTED` shows when you have run the tank dry.
