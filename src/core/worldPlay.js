/**
 * Level-authored Play / camera controller settings (World Settings → Play / Camera).
 * Engine-neutral — no Three.js.
 */

export const PLAY_CONTROLLER_IDS = Object.freeze([
  'firstPerson',
  'thirdPerson',
  'isometric',
]);

/** Display names for Content Browser / World Settings. */
export const PLAY_CONTROLLER_LABELS = Object.freeze({
  firstPerson: 'First Person',
  thirdPerson: 'Third Person',
  isometric: 'Isometric',
});

export const PLAY_CONTROLLER_DESCRIPTIONS = Object.freeze({
  firstPerson: 'Eye-height camera looking with the pawn. WASD walk, mouse look, jump.',
  thirdPerson: 'Spring-arm boom behind the pawn with orbit pitch/yaw and optional boom collision.',
  isometric: 'High-angle camera (ortho by default). Move relative to view yaw.',
});

export const DEFAULT_WORLD_PLAY = Object.freeze({
  controller: 'firstPerson',
  moveSpeed: 450,
  lookSensitivity: 1,
  invertY: false,
  firstPerson: Object.freeze({
    eyeHeight: 160,
    fov: 60,
    motion: Object.freeze({
      gunLag: Object.freeze({
        enabled: false,
        horizontal: 0.9,
        vertical: 0.7,
        rotation: 1.4,
        maxDisplacement: 3,
        maxRotation: 3,
        recovery: 12,
      }),
      gunSway: Object.freeze({
        enabled: false,
        horizontal: 1.1,
        vertical: 0.7,
        rotation: 1.1,
        frequency: 1.5,
        smoothing: 10,
      }),
      headBob: Object.freeze({
        enabled: false,
        horizontal: 0.8,
        vertical: 1.4,
        frequency: 1.7,
        smoothing: 10,
      }),
    }),
  }),
  thirdPerson: Object.freeze({
    boomLength: 350,
    boomHeight: 120,
    shoulderOffset: 40,
    boomLag: 0,
    pitchMin: -40,
    pitchMax: 60,
    fov: 60,
    collision: true,
  }),
  isometric: Object.freeze({
    distance: 1200,
    pitchDegrees: 45,
    yawDegrees: 45,
    orthographic: true,
    orthoSize: 800,
    yawOrbit: true,
  }),
});

function clampNum(value, fallback, { min = -Infinity, max = Infinity } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function asObject(value) {
  return value && typeof value === 'object' ? value : {};
}

function normalizeGunLag(value) {
  const d = DEFAULT_WORLD_PLAY.firstPerson.motion.gunLag;
  const src = asObject(value);
  return {
    enabled: src.enabled === true,
    horizontal: clampNum(src.horizontal, d.horizontal, { min: 0, max: 8 }),
    vertical: clampNum(src.vertical, d.vertical, { min: 0, max: 8 }),
    rotation: clampNum(src.rotation, d.rotation, { min: 0, max: 12 }),
    maxDisplacement: clampNum(src.maxDisplacement, d.maxDisplacement, { min: 0, max: 20 }),
    maxRotation: clampNum(src.maxRotation, d.maxRotation, { min: 0, max: 20 }),
    recovery: clampNum(src.recovery, d.recovery, { min: 0.5, max: 40 }),
  };
}

function normalizeGunSway(value) {
  const d = DEFAULT_WORLD_PLAY.firstPerson.motion.gunSway;
  const src = asObject(value);
  return {
    enabled: src.enabled === true,
    horizontal: clampNum(src.horizontal, d.horizontal, { min: 0, max: 12 }),
    vertical: clampNum(src.vertical, d.vertical, { min: 0, max: 12 }),
    rotation: clampNum(src.rotation, d.rotation, { min: 0, max: 12 }),
    frequency: clampNum(src.frequency, d.frequency, { min: 0.2, max: 6 }),
    smoothing: clampNum(src.smoothing, d.smoothing, { min: 0.5, max: 40 }),
  };
}

function normalizeHeadBob(value) {
  const d = DEFAULT_WORLD_PLAY.firstPerson.motion.headBob;
  const src = asObject(value);
  return {
    enabled: src.enabled === true,
    horizontal: clampNum(src.horizontal, d.horizontal, { min: 0, max: 12 }),
    vertical: clampNum(src.vertical, d.vertical, { min: 0, max: 12 }),
    frequency: clampNum(src.frequency, d.frequency, { min: 0.2, max: 6 }),
    smoothing: clampNum(src.smoothing, d.smoothing, { min: 0.5, max: 40 }),
  };
}

/** Engine-neutral first-person procedural motion. Missing blocks stay off. */
export function normalizeFirstPersonMotion(value) {
  const src = asObject(value);
  return {
    gunLag: normalizeGunLag(src.gunLag),
    gunSway: normalizeGunSway(src.gunSway),
    headBob: normalizeHeadBob(src.headBob),
  };
}

function mergeMotionBlock(base, partial) {
  const b = asObject(base);
  const p = asObject(partial);
  return { ...b, ...p };
}

function mergeFirstPersonMotion(base, partial) {
  if (!partial || typeof partial !== 'object') return normalizeFirstPersonMotion(base);
  const b = normalizeFirstPersonMotion(base);
  return normalizeFirstPersonMotion({
    gunLag: mergeMotionBlock(b.gunLag, partial.gunLag),
    gunSway: mergeMotionBlock(b.gunSway, partial.gunSway),
    headBob: mergeMotionBlock(b.headBob, partial.headBob),
  });
}

function normalizeFirstPerson(value) {
  const d = DEFAULT_WORLD_PLAY.firstPerson;
  const src = value && typeof value === 'object' ? value : {};
  return {
    eyeHeight: clampNum(src.eyeHeight, d.eyeHeight, { min: 40, max: 400 }),
    fov: clampNum(src.fov, d.fov, { min: 30, max: 120 }),
    motion: normalizeFirstPersonMotion(src.motion),
  };
}

function normalizeThirdPerson(value) {
  const d = DEFAULT_WORLD_PLAY.thirdPerson;
  const src = value && typeof value === 'object' ? value : {};
  let pitchMin = clampNum(src.pitchMin, d.pitchMin, { min: -89, max: 89 });
  let pitchMax = clampNum(src.pitchMax, d.pitchMax, { min: -89, max: 89 });
  if (pitchMin > pitchMax) {
    const t = pitchMin;
    pitchMin = pitchMax;
    pitchMax = t;
  }
  return {
    boomLength: clampNum(src.boomLength, d.boomLength, { min: 50, max: 2000 }),
    boomHeight: clampNum(src.boomHeight, d.boomHeight, { min: 0, max: 800 }),
    shoulderOffset: clampNum(src.shoulderOffset, d.shoulderOffset, { min: -400, max: 400 }),
    boomLag: clampNum(src.boomLag, d.boomLag, { min: 0, max: 100 }),
    pitchMin,
    pitchMax,
    fov: clampNum(src.fov, d.fov, { min: 30, max: 120 }),
    collision: src.collision !== false,
  };
}

function normalizeIsometric(value) {
  const d = DEFAULT_WORLD_PLAY.isometric;
  const src = value && typeof value === 'object' ? value : {};
  return {
    distance: clampNum(src.distance, d.distance, { min: 200, max: 8000 }),
    pitchDegrees: clampNum(src.pitchDegrees, d.pitchDegrees, { min: 10, max: 89 }),
    yawDegrees: clampNum(src.yawDegrees, d.yawDegrees, { min: -180, max: 180 }),
    orthographic: src.orthographic !== false,
    orthoSize: clampNum(src.orthoSize, d.orthoSize, { min: 100, max: 5000 }),
    yawOrbit: src.yawOrbit !== false,
  };
}

export function normalizePlayControllerId(value) {
  return PLAY_CONTROLLER_IDS.includes(value) ? value : DEFAULT_WORLD_PLAY.controller;
}

/** Registry id of a Controllers/ asset (`controller_<…>`), or '' when absent/malformed. */
export function normalizeControllerAssetId(value) {
  const id = typeof value === 'string' ? value.trim() : '';
  return /^controller_[A-Za-z0-9_-]+$/.test(id) ? id : '';
}

/** Registry id of a Sounds/ asset (`aud_<…>`), or '' when absent/malformed. */
export function normalizeSongAssetId(value) {
  const id = typeof value === 'string' ? value.trim() : '';
  return /^aud_[A-Za-z0-9_-]+$/.test(id) ? id : '';
}

/**
 * @param {unknown} value
 * @returns {typeof DEFAULT_WORLD_PLAY extends Readonly<infer T> ? T : object}
 */
export function normalizeWorldPlay(value) {
  const src = value && typeof value === 'object' ? value : {};
  const controllerAssetId = normalizeControllerAssetId(src.controllerAssetId);
  const songAssetId = normalizeSongAssetId(src.songAssetId);
  return {
    controller: normalizePlayControllerId(src.controller),
    // Optional: the Controllers/ asset whose pawn (collision shapes, hierarchy) Play uses.
    // Omitted when unset so existing levels stay byte-identical.
    ...(controllerAssetId ? { controllerAssetId } : {}),
    // Optional song for Play and the player. Omitted when unset.
    ...(songAssetId ? { songAssetId, songLoop: src.songLoop !== false } : {}),
    moveSpeed: clampNum(src.moveSpeed, DEFAULT_WORLD_PLAY.moveSpeed, { min: 50, max: 2000 }),
    lookSensitivity: clampNum(src.lookSensitivity, DEFAULT_WORLD_PLAY.lookSensitivity, {
      min: 0.25,
      max: 4,
    }),
    invertY: Boolean(src.invertY),
    firstPerson: normalizeFirstPerson(src.firstPerson),
    thirdPerson: normalizeThirdPerson(src.thirdPerson),
    isometric: normalizeIsometric(src.isometric),
  };
}

/**
 * Deep-merge a partial play patch onto a normalized base (for undoable edits).
 * @param {object} base
 * @param {object} partial
 */
export function mergeWorldPlay(base, partial) {
  const b = normalizeWorldPlay(base);
  const p = partial && typeof partial === 'object' ? partial : {};
  const pFirst = p.firstPerson && typeof p.firstPerson === 'object' ? p.firstPerson : {};
  return normalizeWorldPlay({
    ...b,
    ...p,
    firstPerson: {
      ...b.firstPerson,
      ...pFirst,
      motion: mergeFirstPersonMotion(b.firstPerson.motion, pFirst.motion),
    },
    thirdPerson: {
      ...b.thirdPerson,
      ...(p.thirdPerson && typeof p.thirdPerson === 'object' ? p.thirdPerson : {}),
    },
    isometric: {
      ...b.isometric,
      ...(p.isometric && typeof p.isometric === 'object' ? p.isometric : {}),
    },
  });
}
