/**
 * Rapier is ~4.3 MB (1.7 MB gzip) because the WASM is inlined, and only Play, the standalone player and the
 * ragdoll preview need it. It is therefore loaded with a dynamic import instead of being part of the editor's
 * first download.
 *
 * Usage: `await loadRapier()` once before touching physics (PhysicsWorld.init and the ragdoll preview do),
 * then read the `RAPIER` live binding anywhere. Reading it before `loadRapier()` resolved is a programming
 * error and fails loudly rather than returning undefined behaviour.
 */
let rapier = null;
let loading = null;
let provided = null;

/** Live ESM binding: null until `loadRapier()` has resolved. */
export { rapier as RAPIER };

/** Entries that always need physics (player, Play popup) hand in a statically imported Rapier. */
export function provideRapier(lib) {
  provided = lib;
}

/** Starts the download only (no WASM init). Used for idle prefetch; safe to call repeatedly. */
export function prefetchRapier() {
  return import('@dimforge/rapier3d-compat').then(() => undefined, () => undefined);
}

export function loadRapier() {
  if (!loading) {
    loading = (provided ? Promise.resolve({ default: provided }) : import('@dimforge/rapier3d-compat'))
      .then(async (mod) => {
        const lib = mod.default;
        await lib.init();
        rapier = lib;
        return lib;
      })
      .catch((err) => {
        // Allow a retry after a transient chunk-load failure instead of caching the rejection.
        loading = null;
        throw err;
      });
  }
  return loading;
}

export function isRapierLoaded() {
  return rapier !== null;
}
