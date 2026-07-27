/**
 * Thin defensive layer over `@minecraft/server`.
 *
 * Two problems this solves:
 *   1. Signatures changed between script API 1.x and 2.x (`applyKnockback`,
 *      `isValid`). We probe the modern form and fall back to the legacy one.
 *   2. A single bad particle/sound id, or an entity that despawned between
 *      ticks, should degrade one visual effect - not abort the whole ability.
 */

import { world, system } from "@minecraft/server";
import { normalize } from "./util.js";

/** Run `fn`, swallowing (but logging) anything it throws. */
export function safe(fn, label = "op") {
  try {
    return fn();
  } catch (err) {
    if (DEBUG) console.warn(`[PlusUltra] ${label} failed: ${err}`);
    return undefined;
  }
}

export const DEBUG = false;

/** `isValid` is a method in API 1.x and a property in 2.x. */
export function isValid(entity) {
  if (!entity) return false;
  try {
    const v = entity.isValid;
    return typeof v === "function" ? Boolean(v.call(entity)) : Boolean(v);
  } catch {
    return false;
  }
}

/**
 * Push an entity. `dir` only needs a direction; `horizontal` / `vertical`
 * carry the magnitude.
 *
 * API 2.x: applyKnockback({ x, z }, verticalStrength)
 * API 1.x: applyKnockback(dirX, dirZ, horizontalStrength, verticalStrength)
 */
export function knockback(entity, dir, horizontal, vertical) {
  if (!isValid(entity)) return;
  const flat = normalize({ x: dir.x, y: 0, z: dir.z });
  try {
    entity.applyKnockback({ x: flat.x * horizontal, z: flat.z * horizontal }, vertical);
  } catch {
    safe(
      () => entity.applyKnockback(flat.x, flat.z, horizontal, vertical),
      "knockback-legacy"
    );
  }
}

/**
 * Launch an entity along an arbitrary 3D vector. Players reject
 * `applyImpulse` on most runtimes, so they fall through to knockback.
 */
export function impulse(entity, vector) {
  if (!isValid(entity)) return;
  const isPlayer = entity.typeId === "minecraft:player";
  if (!isPlayer) {
    try {
      entity.applyImpulse(vector);
      return;
    } catch {
      /* fall through */
    }
  }
  const horizontal = Math.hypot(vector.x, vector.z);
  knockback(entity, { x: vector.x, y: 0, z: vector.z }, horizontal, vector.y);
}

export function particle(dimension, id, location, molang) {
  safe(() => dimension.spawnParticle(id, location, molang), `particle:${id}`);
}

/** Spawn the same particle at every point of a trail. */
export function particleTrail(dimension, id, points) {
  for (const point of points) particle(dimension, id, point);
}

export function sound(dimension, id, location, options) {
  safe(() => dimension.playSound(id, location, options), `sound:${id}`);
}

export function effect(entity, id, durationTicks, amplifier = 0, showParticles = false) {
  if (!isValid(entity)) return;
  safe(
    () => entity.addEffect(id, Math.max(1, Math.floor(durationTicks)), { amplifier, showParticles }),
    `effect:${id}`
  );
}

export function removeEffect(entity, id) {
  if (!isValid(entity)) return;
  safe(() => entity.removeEffect(id), `removeEffect:${id}`);
}

export function damage(entity, amount, source) {
  if (!isValid(entity) || amount <= 0) return;
  safe(
    () =>
      entity.applyDamage(amount, {
        cause: "entityAttack",
        damagingEntity: source && isValid(source) ? source : undefined
      }),
    "damage"
  );
}

export function health(entity) {
  return safe(() => entity.getComponent("minecraft:health"), "health");
}

export function heal(entity, amount) {
  const hp = health(entity);
  if (!hp) return;
  safe(() => hp.setCurrentValue(Math.min(hp.effectiveMax, hp.currentValue + amount)), "heal");
}

export function explode(dimension, location, radius, options = {}) {
  safe(
    () =>
      dimension.createExplosion(location, radius, {
        breaksBlocks: false,
        causesFire: false,
        allowUnderwater: true,
        ...options
      }),
    "explode"
  );
}

/** Nearby entities, excluding the caster, items and XP orbs. */
export function nearbyEntities(source, radius, extra = {}) {
  const found = safe(
    () =>
      source.dimension.getEntities({
        location: source.location,
        maxDistance: radius,
        excludeTypes: ["minecraft:item", "minecraft:xp_orb", "minecraft:arrow"],
        ...extra
      }),
    "nearbyEntities"
  );
  if (!found) return [];
  return found.filter((e) => isValid(e) && e.id !== source.id);
}

/** First entity on the caster's crosshair within `maxDistance`. */
export function entityInSight(player, maxDistance = 24) {
  const hits = safe(
    () => player.getEntitiesFromViewDirection({ maxDistance }),
    "entityInSight"
  );
  if (!hits || hits.length === 0) return undefined;
  for (const hit of hits) {
    if (hit.entity && hit.entity.id !== player.id && isValid(hit.entity)) return hit.entity;
  }
  return undefined;
}

export function blockInSight(player, maxDistance = 24) {
  return safe(
    () => player.getBlockFromViewDirection({ maxDistance, includeLiquidBlocks: false }),
    "blockInSight"
  );
}

export function eyeLocation(entity) {
  return safe(() => entity.getHeadLocation(), "eyeLocation") ?? entity.location;
}

export function viewDirection(entity) {
  return safe(() => entity.getViewDirection(), "viewDirection") ?? { x: 0, y: 0, z: 1 };
}

export function mainhandItem(player) {
  const equippable = safe(() => player.getComponent("minecraft:equippable"), "equippable");
  if (!equippable) return undefined;
  return safe(() => equippable.getEquipment("Mainhand"), "mainhand");
}

export function actionBar(player, text) {
  safe(() => player.onScreenDisplay.setActionBar(text), "actionBar");
}

export function title(player, text, subtitle) {
  safe(
    () =>
      player.onScreenDisplay.setTitle(text, {
        subtitle,
        fadeInDuration: 2,
        stayDuration: 24,
        fadeOutDuration: 6
      }),
    "title"
  );
}

export function tell(player, text) {
  safe(() => player.sendMessage(text), "tell");
}

/** Run a callback `times` times, `everyTicks` apart. Returns a cancel handle. */
export function repeat(times, everyTicks, callback) {
  let count = 0;
  const handle = system.runInterval(() => {
    if (count >= times) {
      system.clearRun(handle);
      return;
    }
    const index = count++;
    safe(() => callback(index), "repeat");
  }, everyTicks);
  return () => system.clearRun(handle);
}

export function delay(ticks, callback) {
  return system.runTimeout(() => safe(callback, "delay"), Math.max(1, Math.floor(ticks)));
}

export { world, system };
