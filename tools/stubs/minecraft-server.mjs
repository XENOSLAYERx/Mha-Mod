/**
 * Test double for `@minecraft/server`.
 *
 * Only the surface the add-on touches at import time, plus enough behaviour
 * for the pure-logic tests (tick counter, player registry, dynamic property
 * storage). Nothing here tries to simulate Minecraft - it exists so the real
 * modules can be loaded and their maths exercised outside the game.
 */

export const system = {
  currentTick: 0,
  _timers: [],
  runInterval(callback, ticks) {
    const handle = system._timers.length;
    system._timers.push({ callback, ticks, kind: "interval" });
    return handle;
  },
  runTimeout(callback, ticks) {
    const handle = system._timers.length;
    system._timers.push({ callback, ticks, kind: "timeout" });
    return handle;
  },
  run(callback) {
    callback();
    return -1;
  },
  clearRun(handle) {
    delete system._timers[handle];
  },
  afterEvents: {
    scriptEventReceive: { subscribe() {} }
  },
  beforeEvents: {
    startup: { subscribe() {} }
  }
};

function eventStub() {
  return { subscribe() {}, unsubscribe() {} };
}

export const world = {
  _players: [],
  getAllPlayers() {
    return world._players;
  },
  getPlayers() {
    return world._players;
  },
  afterEvents: {
    itemUse: eventStub(),
    entityHitEntity: eventStub(),
    entityHurt: eventStub(),
    playerSpawn: eventStub(),
    playerLeave: eventStub()
  },
  beforeEvents: {
    chatSend: eventStub()
  }
};

export class ItemStack {
  constructor(typeId, amount = 1) {
    this.typeId = typeId;
    this.amount = amount;
  }
}

export class MolangVariableMap {
  setColorRGB() {}
  setFloat() {}
}

/** Minimal fake player good enough for PlayerState. */
export function makeFakePlayer(id = "fake-1", name = "Tester") {
  const properties = new Map();
  return {
    id,
    name,
    typeId: "minecraft:player",
    isSneaking: false,
    isSprinting: false,
    isOnGround: true,
    isInWater: false,
    location: { x: 0, y: 64, z: 0 },
    dimension: { id: "minecraft:overworld", spawnParticle() {}, playSound() {}, getEntities: () => [] },
    getDynamicProperty(key) {
      return properties.get(key);
    },
    setDynamicProperty(key, value) {
      if (value === undefined) properties.delete(key);
      else properties.set(key, value);
    },
    getComponent() {
      return undefined;
    },
    onScreenDisplay: { setActionBar() {}, setTitle() {} },
    sendMessage() {},
    addEffect() {},
    removeEffect() {},
    getViewDirection: () => ({ x: 0, y: 0, z: 1 }),
    getHeadLocation: () => ({ x: 0, y: 65.6, z: 0 }),
    isValid: true
  };
}
