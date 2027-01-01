/**
 * Muzzle flash and its synced light for the equipped weapon.
 * One shot starts both on the same frame; the light fades out over the flash's lifetime.
 * Both sit at the Muzzle socket. Without that socket there is no flash.
 */
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { findMuzzleSocket } from '../../prefabs/prefabSockets.js';
import { normalizeParticleSystemDefinition } from '../../particles/ParticleSystemDefinition.js';
import { createParticleEmitterVisual } from '../particles/createParticleEmitterVisual.js';
import { FIRST_PERSON_WEAPON_LAYER } from './equippedWeaponVisuals.js';

export const MUZZLE_FLASH_NAME = 'equipped-weapon-muzzle-flash';
export const MUZZLE_LIGHT_NAME = 'equipped-weapon-muzzle-light';
const DEFAULT_LIGHT_SECONDS = 0.08;
const MAX_LIGHT_SECONDS = 0.5;
/** Looping effects have no end of their own, so a shot cuts them off. */
const MAX_EFFECT_SECONDS = 3;

function emitterSeconds(e) {
  const emitting = e.emissionRate > 0 || e.burstInterval > 0 ? e.duration : 0;
  return (e.emitStart || 0) + emitting + e.lifetimeMax;
}

/** How long the light lasts: the glowing (additive) part of the effect, ignoring smoke. */
export function muzzleLightSeconds(def) {
  const emitters = def ? normalizeParticleSystemDefinition(def).emitters.filter((e) => e.enabled) : [];
  if (!emitters.length) return DEFAULT_LIGHT_SECONDS;
  const glowing = emitters.filter((e) => e.blending === 'additive');
  const seconds = Math.max(...(glowing.length ? glowing : emitters).map(emitterSeconds));
  return Math.min(MAX_LIGHT_SECONDS, seconds);
}

function effectSeconds(def) {
  const emitters = normalizeParticleSystemDefinition(def).emitters.filter((e) => e.enabled);
  if (emitters.some((e) => !(e.duration > 0))) return MAX_EFFECT_SECONDS;
  return Math.min(MAX_EFFECT_SECONDS, Math.max(0, ...emitters.map(emitterSeconds)) + 0.05);
}

/**
 * @returns {Promise<ReturnType<typeof buildFlash>|null>}
 */
export async function createEquippedWeaponMuzzleFlash({
  camera = null,
  lightParent = null,
  firstPersonLayer = true,
  visuals,
  definition,
  assetResolver = null,
  qualityId,
  createVisual = createParticleEmitterVisual,
} = {}) {
  const weapon = definition?.weapon;
  const socket = findMuzzleSocket(definition?.sockets);
  const node = socket && visuals?.animRoot?.getObjectByName(socket.id);
  const intensity = Number(weapon?.muzzleLightIntensity) || 0;
  const fxId = weapon?.muzzleFlashParticleAssetId;
  const host = lightParent || camera;
  if (!host || !node || (!fxId && intensity <= 0)) return null;

  let def = null;
  let visual = null;
  if (fxId) {
    try {
      def = await assetResolver?.getParticleDefinition?.(fxId);
      if (def) {
        visual = await createVisual(def, {
          resolveTextureUrl: (id) => assetResolver.getTextureUrl?.(id) || null,
          qualityId,
          held: firstPersonLayer,
        });
      }
    } catch {
      visual = null;
    }
  }
  if (!visual && intensity <= 0) return null;
  return buildFlash({
    camera,
    lightParent: host,
    firstPersonLayer,
    visuals,
    node,
    weapon,
    def: visual ? def : null,
    visual,
    intensity,
  });
}

function buildFlash({
  camera,
  lightParent,
  firstPersonLayer,
  visuals,
  node,
  weapon,
  def,
  visual,
  intensity,
}) {
  const { animRoot, hold } = visuals;
  const lightSeconds = muzzleLightSeconds(def);
  const totalSeconds = Math.max(lightSeconds, def ? effectSeconds(def) : 0);

  // Effects emit along +Y. Point that down the weapon's forward axis (-Z), whatever the socket's parents.
  const anchor = new THREE.Group();
  anchor.name = MUZZLE_FLASH_NAME;
  const socketRot = new THREE.Quaternion();
  for (let n = node; n && n !== animRoot; n = n.parent) socketRot.premultiply(n.quaternion);
  anchor.quaternion
    .setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
    .premultiply(socketRot.invert());
  node.add(anchor);
  if (visual) {
    anchor.add(visual.root);
    anchor.visible = false;
  }
  if (firstPersonLayer) {
    anchor.traverse((obj) => {
      obj.layers.set(FIRST_PERSON_WEAPON_LAYER);
      obj.userData.pickable = false;
      obj.raycast = () => {};
    });
  } else {
    anchor.traverse((obj) => {
      obj.userData.pickable = false;
      obj.raycast = () => {};
    });
  }

  // Kept at zero intensity: adding or hiding a light recompiles every lit material.
  let light = null;
  if (intensity > 0) {
    light = new THREE.PointLight(weapon.muzzleLightColor, 0, toMeters(weapon.muzzleLightRange), 2);
    light.name = MUZZLE_LIGHT_NAME;
    light.castShadow = false;
    lightParent.add(light);
  }

  let age = Infinity;
  let fresh = false;

  function apply() {
    const on = age < totalSeconds && hold.visible !== false;
    anchor.visible = on && Boolean(visual);
    if (!light) return;
    const left = on ? Math.max(0, 1 - age / lightSeconds) : 0;
    light.intensity = intensity * left * left;
    if (left > 0) {
      anchor.getWorldPosition(light.position);
      if (firstPersonLayer && camera) camera.worldToLocal(light.position);
    }
  }

  return {
    light,
    anchor,
    fire() {
      age = 0;
      fresh = true;
      visual?.restart();
      apply();
    },
    update(dt) {
      if (age >= totalSeconds) return;
      if (hold.visible === false) age = Infinity;
      // The first frame after a shot shows the flash at full strength.
      if (fresh) {
        fresh = false;
      } else {
        const step = Math.min(0.05, Math.max(0, Number(dt) || 0));
        age += step;
        visual?.advance(step);
      }
      apply();
    },
    isActive() { return age < totalSeconds; },
    dispose() {
      age = Infinity;
      anchor.removeFromParent();
      visual?.dispose();
      if (light) {
        light.removeFromParent();
        light.dispose();
      }
    },
  };
}
