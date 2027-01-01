/**
 * Player death freeze and encounter restart for GameRuntime.
 * Restart restores the original Play-start snapshot and stays in Play.
 */
import { assertWorldGeometry } from '../../serialization/levelGeometryValidation.js';
import { createPlayDeathOverlay } from './playDeathOverlay.js';
import {
  resolvePlayPlayerPossession,
} from './playPlayerPossession.js';

export function isPlayGameplayFrozen(runtime) {
  return runtime?.mode === 'play'
    && (runtime._playerDead === true || runtime._restartPending === true
      || runtime._startHold === true);
}

export function ensurePlayDeathOverlay(runtime) {
  if (runtime._deathOverlay) return runtime._deathOverlay;
  runtime._deathOverlay = createPlayDeathOverlay({ canvas: runtime.canvas });
  return runtime._deathOverlay;
}

export function disposePlayDeathOverlay(runtime) {
  unbindDeathRestartKey(runtime);
  try { runtime._deathOverlay?.dispose?.(); } catch { /* ignore */ }
  runtime._deathOverlay = null;
}

export function unbindDeathRestartKey(runtime) {
  if (typeof window === 'undefined' || !runtime._onDeathRestartKey) return;
  window.removeEventListener('keydown', runtime._onDeathRestartKey, true);
}

export function bindDeathRestartKey(runtime) {
  if (typeof window === 'undefined' || !runtime._onDeathRestartKey) return;
  window.removeEventListener('keydown', runtime._onDeathRestartKey, true);
  window.addEventListener('keydown', runtime._onDeathRestartKey, true);
}

function freezePlayerMotion(runtime) {
  runtime.player?.input?.clearHeld?.();
  const body = runtime.physics?.playerBody;
  if (!body || typeof runtime.physics?.setPlayerVelocity !== 'function') return;
  const v = typeof body.linvel === 'function' ? body.linvel() : { y: 0 };
  runtime.physics.setPlayerVelocity(0, Number(v?.y) || 0, 0);
}

export function enterPlayerDeath(runtime) {
  if (!runtime || runtime.mode !== 'play') return;
  if (runtime._playerDead || runtime._restartPending) return;
  runtime._playerDead = true;
  freezePlayerMotion(runtime);
  ensurePlayDeathOverlay(runtime).show();
  bindDeathRestartKey(runtime);
}

export function handleDeathRestartKey(runtime, event) {
  if (!runtime?._playerDead || runtime._restartPending) return;
  if (runtime.mode !== 'play' || runtime._disposed) return;
  if (runtime.isPlayConsoleOpen?.()) return;
  if (event?.repeat) return;
  if (event?.code !== 'Enter' && event?.key !== 'Enter') return;
  event.preventDefault?.();
  event.stopPropagation?.();
  void restartPlayEncounter(runtime);
}

function playSessionCancelled(runtime, token, { requirePlay = false } = {}) {
  if (token !== runtime._playToken || runtime._disposed) return true;
  if (requirePlay && runtime.mode !== 'play') return true;
  return false;
}

/**
 * Rebuild Play from the original authored snapshot. Does not recapture it.
 * @param {import('../GameRuntime.js').GameRuntime} runtime
 */
export async function restartPlayEncounter(runtime) {
  if (!runtime || runtime._disposed) return;
  if (runtime.mode !== 'play' || !runtime._playerDead) return;
  if (runtime._restartPending || runtime._playPending) return;
  if (!runtime.authoredSnapshot) return;

  runtime._restartPending = true;
  const token = ++runtime._playToken;
  runtime._deathOverlay?.hide?.();
  unbindDeathRestartKey(runtime);

  try {
    runtime._disposePlayerSession();
    runtime._playerPossession = null;
    runtime.physics.dispose();
    runtime._applyAuthoredSnapshot(runtime.authoredSnapshot);
    runtime.sceneView.syncFromWorld(runtime.world);

    assertWorldGeometry(runtime.world, { context: 'Play' });
    await runtime.physics.init();
    if (playSessionCancelled(runtime, token, { requirePlay: true })) {
      runtime.physics.dispose();
      return;
    }
    await runtime.physics.preloadStaticMeshColliders?.(runtime.world);
    if (playSessionCancelled(runtime, token, { requirePlay: true })) {
      runtime.physics.dispose();
      return;
    }

    const spawn = runtime.world?.actors?.find((a) => a.getComponent?.('PlayerSpawn'));
    const spawnComp = spawn?.getComponent?.('PlayerSpawn') || null;
    const possession = await resolvePlayPlayerPossession({
      spawnComp,
      world: runtime.world,
      getPrefabDefinition: (id) => runtime.sceneView?.assetResolver?.getPrefabDefinition?.(id) || null,
      resolveCharacter: runtime.resolveCharacter,
      resolveController: runtime.resolveController,
    });
    for (const message of possession.diagnostics) {
      console.warn(`[player possession] ${message}`);
    }
    if (playSessionCancelled(runtime, token, { requirePlay: true })) {
      runtime.physics.dispose();
      return;
    }

    runtime._playerDead = false;
    runtime._beginPlaySession(possession.characterDoc, possession.controllerDoc, possession);
  } catch (err) {
    if (runtime.mode === 'play') runtime.stop();
    throw err;
  } finally {
    runtime._restartPending = false;
  }
}

/** Render the frozen death or in-progress restart frame. */
export function updateFrozenPlayFrame(runtime, dt) {
  if (runtime._restartPending || !runtime.player) {
    runtime.sceneView.render(runtime.sceneView.camera);
    return;
  }
  runtime.physics.step(dt);
  runtime._npcPlay?.update?.(dt);
  runtime._playHealth?.update?.(dt);
  runtime.player?.syncCamera?.(dt);
  const camera = runtime.player?.camera || runtime.sceneView.camera;
  runtime.sceneView.render(camera);
}
