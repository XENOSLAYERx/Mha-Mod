/**
 * Pure math / vector helpers. No Minecraft API imports live here so this file
 * stays trivially testable outside the game.
 */

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

export function roundTo(value, places = 1) {
  const f = 10 ** places;
  return Math.round(value * f) / f;
}

export function randomInt(min, max) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

export function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/** Weighted pick. `entries` is an array of `[value, weight]` pairs. */
export function pickWeighted(entries) {
  let total = 0;
  for (const [, weight] of entries) total += weight;
  let roll = Math.random() * total;
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return value;
  }
  return entries[entries.length - 1][0];
}

export function add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function sub(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function scale(v, s) {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function length(v) {
  return Math.hypot(v.x, v.y, v.z);
}

export function normalize(v) {
  const len = length(v);
  return len === 0 ? { x: 0, y: 0, z: 0 } : scale(v, 1 / len);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

/** Points sampled along a ray, useful for beam / projectile trails. */
export function raySamples(origin, direction, distanceBlocks, step = 0.5) {
  const dir = normalize(direction);
  const points = [];
  for (let travelled = 0; travelled <= distanceBlocks; travelled += step) {
    points.push(add(origin, scale(dir, travelled)));
  }
  return points;
}

/** Convert a tick count into a short human string like `3.5s`. */
export function ticksToSeconds(ticks, places = 1) {
  return `${roundTo(ticks / 20, places)}s`;
}

/**
 * Render a value as a segmented bar, e.g. `|||||-----`.
 * Used by the action-bar HUD, which cannot render real progress bars.
 */
export function bar(current, max, segments = 10, filled = "█", empty = "░") {
  const ratio = max <= 0 ? 0 : clamp(current / max, 0, 1);
  const on = Math.round(ratio * segments);
  return filled.repeat(on) + empty.repeat(segments - on);
}
