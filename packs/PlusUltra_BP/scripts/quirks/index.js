/**
 * Quirk manifest.
 *
 * Importing a quirk module registers it (each one calls `registerQuirk` at
 * module scope). Adding a quirk = drop a file in this folder and add one line
 * here. Order matters only for the codex listing.
 */

import "./quirkless.js";
import "./one_for_all.js";
import "./explosion.js";
import "./half_cold_half_hot.js";
import "./hardening.js";
import "./engine.js";
import "./zero_gravity.js";
import "./electrification.js";
import "./permeation.js";
import "./navel_laser.js";
import "./frog.js";
import "./creation.js";
import "./erasure.js";

export { allQuirks, getQuirk, rollableQuirks } from "../core/registry.js";
