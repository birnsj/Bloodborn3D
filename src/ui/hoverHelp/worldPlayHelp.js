/**
 * Hover-help entries for World Settings → Play / Camera.
 */

/** @type {Record<string, { title: string, body: string, tips?: string, shortcut?: string, meta?: string }>} */
export const WORLD_PLAY_HELP = {
  'toolbar.playWindow': {
    title: 'Play Window Size',
    body: 'In Editor · Full plays inside the viewport. Other sizes (16:9, 16:10, 4:3, 21:9, 9:16, or Custom width×height) open a separate browser window at that resolution. Allow pop-ups for this site.',
    tips: 'Pick a size before Play. Custom remembers the last width and height. Stop or close the window to return.',
  },
  'world.play.controller': {
    title: 'Player controller',
    body: 'Which Play controller possesses the player pawn: First person (eye camera), Third person (spring-arm boom), or Isometric (high-angle / ortho). Saved on the level in World Settings.',
  },
  'world.play.moveSpeed': {
    title: 'Move speed',
    body: 'Play walk speed in editor units per second (100 eu = 1 m). Shared by all three controllers.',
  },
  'world.play.lookSensitivity': {
    title: 'Look sensitivity',
    body: 'Play mouse / stick look multiplier for the active controller. Authored on the level (not Edit → Settings).',
  },
  'world.play.invertY': {
    title: 'Invert Y',
    body: 'Flips vertical look for Play. Independent of editor Invert Y.',
  },
  'world.play.firstPerson.eyeHeight': {
    title: 'Eye height',
    body: 'First-person camera height and capsule height (editor units).',
  },
  'world.play.firstPerson.fov': {
    title: 'First-person FOV',
    body: 'Perspective field of view for first-person Play.',
  },
  'world.play.thirdPerson.boomLength': {
    title: 'Boom length',
    body: 'Third-person spring-arm length behind the pawn (editor units).',
  },
  'world.play.thirdPerson.boomHeight': {
    title: 'Boom height',
    body: 'Vertical offset of the third-person boom focus (editor units).',
  },
  'world.play.thirdPerson.shoulderOffset': {
    title: 'Shoulder offset',
    body: 'Lateral offset of the third-person boom (positive = right).',
  },
  'world.play.thirdPerson.boomLag': {
    title: 'Boom lag',
    body: 'How much the boom lags behind the ideal arm (0 = snappy, 100 = floaty).',
  },
  'world.play.thirdPerson.pitch': {
    title: 'Boom pitch limits',
    body: 'Min / max pitch degrees for third-person orbit.',
  },
  'world.play.thirdPerson.fov': {
    title: 'Third-person FOV',
    body: 'Perspective field of view for third-person Play.',
  },
  'world.play.thirdPerson.collision': {
    title: 'Boom collision',
    body: 'Pulls the boom in when a ray from the pawn to the camera hits level geometry.',
  },
  'world.play.isometric.distance': {
    title: 'Isometric distance',
    body: 'Camera distance from the pawn for isometric / high-angle Play.',
  },
  'world.play.isometric.pitch': {
    title: 'Isometric pitch',
    body: 'Fixed downward pitch in degrees.',
  },
  'world.play.isometric.yaw': {
    title: 'Isometric yaw',
    body: 'Starting yaw in degrees (classic iso often uses 45°).',
  },
  'world.play.isometric.orthographic': {
    title: 'Orthographic',
    body: 'Use an orthographic play camera (typical isometric). Off = perspective.',
  },
  'world.play.isometric.orthoSize': {
    title: 'Ortho size',
    body: 'Half-height of the orthographic view in editor units.',
  },
  'world.play.isometric.yawOrbit': {
    title: 'Yaw orbit',
    body: 'Allow mouse / stick to rotate isometric yaw while playing.',
  },
};

/** Characters-workspace pawn hierarchy help (merged into HELP_CONTENT). */
export const CHARACTER_PAWN_HELP = {
  'characters.pawnHierarchy': {
    title: 'Pawn hierarchy',
    body: 'Left Characters rail → Hierarchy panel. Editable PlayerPawn tree for Play: Root, Mesh, Boom, Camera, Attachments, plus custom sockets. Bind the character on a Player Spawn to use it in Play.',
  },
  'details.playerSpawn.character': {
    title: 'Spawn character',
    body: 'Optional Characters-library character for this Player Spawn. When set, that character’s Play / Camera and pawn hierarchy override World Settings defaults for Play.',
  },
};
