/** Resolver hook that points `@minecraft/*` imports at the test stubs. */

const STUBS = {
  "@minecraft/server": "./stubs/minecraft-server.mjs",
  "@minecraft/server-ui": "./stubs/minecraft-server-ui.mjs"
};

export function resolve(specifier, context, nextResolve) {
  const stub = STUBS[specifier];
  if (stub) {
    return { url: new URL(stub, import.meta.url).href, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}
