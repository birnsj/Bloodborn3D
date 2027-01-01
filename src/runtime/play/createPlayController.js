import { normalizeWorldPlay, DEFAULT_WORLD_PLAY } from '../../core/World.js';
import {
  listCollisionShapes,
  normalizePlayerPawnHierarchy,
  primaryCollisionCapsule,
} from '../../characters/playerPawnHierarchy.js';
import { PlayerPawn } from './PlayerPawn.js';
import { FirstPersonController } from './FirstPersonController.js';
import { ThirdPersonController } from './ThirdPersonController.js';
import { IsometricController } from './IsometricController.js';
import { applyPawnHierarchy } from './applyPawnHierarchy.js';

/**
 * Resolve play settings: Character play (if bound) else world.play,
 * with PlayerSpawn eye/speed fallbacks when still at factory defaults.
 * When a Player prefab is assigned, Controller play wins over Character play.
 */
export function resolvePlaySettings(world, spawnComp = null, characterDoc = null, options = {}) {
  const preferController = options?.preferController === true;
  const controllerDoc = options?.controllerDoc || null;
  const fromController = preferController && Boolean(controllerDoc?.play);
  const fromCharacter = !preferController && Boolean(characterDoc?.play);
  const play = normalizeWorldPlay(
    fromController ? controllerDoc.play : fromCharacter ? characterDoc.play : world?.play,
  );
  const spawnEye = Number(spawnComp?.eyeHeight);
  const spawnSpeed = Number(spawnComp?.moveSpeed);

  let eyeHeight = play.firstPerson.eyeHeight;
  if (!fromCharacter && !fromController
    && play.firstPerson.eyeHeight === DEFAULT_WORLD_PLAY.firstPerson.eyeHeight
    && Number.isFinite(spawnEye)) {
    eyeHeight = spawnEye;
  }

  let moveSpeed = play.moveSpeed;
  if (!fromCharacter && !fromController
    && play.moveSpeed === DEFAULT_WORLD_PLAY.moveSpeed
    && Number.isFinite(spawnSpeed)) {
    moveSpeed = spawnSpeed;
  }

  return {
    ...play,
    moveSpeed,
    firstPerson: { ...play.firstPerson, eyeHeight },
  };
}

/**
 * Build pawn hierarchy + possessing controller for Play.
 * Hierarchy: Character pawn → Controller asset pawn → default capsule.
 * When a Player prefab is assigned, Controller pawn wins over Character pawn.
 * @returns {{ pawn: PlayerPawn, player: object, settings: object, characterDoc: object|null }}
 */
export function createPlayController({
  scene,
  physics,
  canvas,
  world,
  spawnComp = null,
  characterDoc = null,
  controllerDoc = null,
  controllerOwnsPlay = false,
  aspect = 1,
  getGamepads = null,
  input = null,
  showBody = null,
}) {
  const settings = resolvePlaySettings(world, spawnComp, characterDoc, {
    preferController: controllerOwnsPlay,
    controllerDoc,
  });
  const lookSens = (Number(settings.lookSensitivity) || 1) * 0.002;
  const fov = settings.controller === 'thirdPerson'
    ? settings.thirdPerson.fov
    : settings.firstPerson.fov;

  const pawn = new PlayerPawn({ scene, fov });
  pawn.setAspect(aspect);

  const hierarchy = controllerOwnsPlay
    ? (controllerDoc?.pawn
      ? normalizePlayerPawnHierarchy(controllerDoc.pawn)
      : characterDoc?.pawn
        ? normalizePlayerPawnHierarchy(characterDoc.pawn)
        : normalizePlayerPawnHierarchy(null))
    : (characterDoc?.pawn
      ? normalizePlayerPawnHierarchy(characterDoc.pawn)
      : controllerDoc?.pawn
        ? normalizePlayerPawnHierarchy(controllerDoc.pawn)
        : normalizePlayerPawnHierarchy(null));

  applyPawnHierarchy(pawn, hierarchy);

  const collisionShapes = listCollisionShapes(hierarchy);
  const primary = primaryCollisionCapsule(hierarchy);

  const bodyVisible = showBody == null
    ? (settings.controller === 'thirdPerson' || settings.controller === 'isometric')
    : Boolean(showBody);
  if (bodyVisible) {
    // Wireframe series matches authored Play collision (default: capsule).
    pawn.setBodyCollisionWireframes(hierarchy, true);
  }

  // Expose for GameRuntime.spawnPlayer
  const playerCollision = {
    shapes: collisionShapes,
    height: primary.height,
    radius: primary.radius,
  };

  const shared = {
    pawn,
    physics,
    canvas,
    moveSpeed: settings.moveSpeed,
    mouseSensitivity: lookSens,
    invertY: settings.invertY,
    getGamepads,
    input,
  };

  let player;
  if (settings.controller === 'thirdPerson') {
    player = new ThirdPersonController({
      ...shared,
      thirdPerson: settings.thirdPerson,
    });
  } else if (settings.controller === 'isometric') {
    player = new IsometricController({
      ...shared,
      isometric: settings.isometric,
      aspect,
    });
  } else {
    player = new FirstPersonController({
      ...shared,
      eyeHeight: settings.firstPerson.eyeHeight,
      capsuleHeight: primary.height,
      fov: settings.firstPerson.fov,
    });
  }

  // Mesh to show on the pawn: the hierarchy's mesh socket wins, then the Character's own mesh.
  const meshNode = hierarchy.nodes.find((n) => n.id === 'mesh');
  const characterMeshAssetId = meshNode?.meshAssetId || characterDoc?.meshAssetId || null;

  return {
    pawn,
    player,
    settings,
    characterDoc: characterDoc || null,
    characterMeshAssetId,
    playerCollision,
  };
}
