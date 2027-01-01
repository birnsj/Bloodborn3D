/** Standalone player startup: assets, level, world, meshes, then play. */

export const PLAYER_BOOT_MESH_TIMEOUT_MS = 20000;

export function countPendingLevelMeshes(scene) {
  if (!scene || typeof scene.traverse !== 'function') return 0;
  let pending = 0;
  scene.traverse((obj) => {
    if (obj?.userData?.placeholder || obj?.userData?.characterPending) pending += 1;
  });
  return pending;
}

export function playerBootProgress({
  assetsReady = false,
  levelReady = false,
  worldReady = false,
  meshesReady = false,
  playReady = false,
} = {}) {
  const steps = [
    { id: 'assets', label: 'Loading assets…', done: !!assetsReady },
    { id: 'level', label: 'Loading level…', done: !!levelReady },
    { id: 'world', label: 'Building the level…', done: !!worldReady },
    { id: 'meshes', label: 'Loading level meshes…', done: !!meshesReady },
    { id: 'play', label: 'Starting…', done: !!playReady },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  const current = steps.find((step) => !step.done) || steps[steps.length - 1];
  return {
    ready: doneCount === steps.length,
    fraction: doneCount / steps.length,
    label: current.label,
    steps,
  };
}

export function levelMeshesReady({
  worldReady = false,
  pendingMeshes = 0,
  waitedMs = 0,
  timeoutMs = PLAYER_BOOT_MESH_TIMEOUT_MS,
} = {}) {
  if (!worldReady) return false;
  if (pendingMeshes <= 0) return true;
  return waitedMs >= timeoutMs;
}

export function nextFrame() {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => resolve());
    else resolve();
  });
}

/**
 * Wait until the open scene has no mesh or character placeholders, or the timeout passes.
 * A stuck load must not keep the game behind the bar forever.
 */
export async function waitForLevelMeshes(scene, {
  timeoutMs = PLAYER_BOOT_MESH_TIMEOUT_MS,
  now = () => performance.now(),
  schedule = nextFrame,
} = {}) {
  const started = now();
  while (!levelMeshesReady({
    worldReady: true,
    pendingMeshes: countPendingLevelMeshes(scene),
    waitedMs: now() - started,
    timeoutMs,
  })) {
    await schedule();
  }
}

/**
 * Play starts NPC and enemy loads without awaiting them. Hold the bar until those
 * systems exist and their meshes have settled, or the timeout passes.
 */
export async function waitForPlayActors(runtime, {
  timeoutMs = PLAYER_BOOT_MESH_TIMEOUT_MS,
  now = () => performance.now(),
  schedule = nextFrame,
} = {}) {
  const started = now();
  while (now() - started < timeoutMs) {
    const actorsReady = runtime?._npcPlay != null && runtime?._enemyPlay != null;
    const pending = countPendingLevelMeshes(runtime?.sceneView?.scene);
    if (actorsReady && pending <= 0) return;
    await schedule();
  }
}
