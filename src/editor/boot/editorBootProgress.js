/** Startup gate: assets, the restored level, the first world build, then the open level's meshes. */

export const EDITOR_BOOT_MESH_TIMEOUT_MS = 20000;

export function countPendingLevelMeshes(scene) {
  if (!scene || typeof scene.traverse !== 'function') return 0;
  let pending = 0;
  scene.traverse((obj) => {
    if (obj?.userData?.placeholder || obj?.userData?.characterPending) pending += 1;
  });
  return pending;
}

export function editorBootProgress({
  assetsReady = false,
  levelReady = false,
  worldReady = false,
  meshesReady = false,
} = {}) {
  const steps = [
    { id: 'assets', label: 'Loading assets…', done: !!assetsReady },
    { id: 'level', label: 'Loading level…', done: !!levelReady },
    { id: 'world', label: 'Building the level…', done: !!worldReady },
    { id: 'meshes', label: 'Loading level meshes…', done: !!meshesReady },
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
  timeoutMs = EDITOR_BOOT_MESH_TIMEOUT_MS,
} = {}) {
  if (!worldReady) return false;
  if (pendingMeshes <= 0) return true;
  return waitedMs >= timeoutMs;
}
