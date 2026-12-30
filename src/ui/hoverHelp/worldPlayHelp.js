/**
 * Hover-help entries for World Settings → Play / Camera.
 */

/** @type {Record<string, { title: string, body: string, tips?: string, shortcut?: string, meta?: string }>} */
export const WORLD_PLAY_HELP = {
  'world.song': {
    title: 'Song',
    body: 'Music for this level. Play and the standalone player start it when Play begins. No music stays silent. The list is every Sounds clip.',
  },
  'world.songLoop': {
    title: 'Loop',
    body: 'When on, the song repeats until Play stops. When off, the song plays once. Loop starts on.',
  },
  'toolbar.playWindow': {
    title: 'Play Window Size',
    body: 'In Editor · Full plays inside the viewport. Other sizes (16:9, 16:10, 4:3, 21:9, 9:16, or Custom width×height) open a separate browser window at that resolution. Allow pop-ups for this site.',
    tips: 'Pick a size before Play. Custom remembers the last width and height. Stop or close the window to return.',
  },
  'toolbar.launchGame': {
    title: 'Launch Game',
    body: 'Opens a separate game-only window at player.html and loads the project Starting Map from Game Settings — not the map open in the editor. Play In Editor still tests the current map.',
    tips: 'Set Starting Map under Level → Game Settings… · Same URL works with the editor closed while the dev server runs.',
  },
  'toolbar.renderQuality': {
    title: 'Render Quality',
    body: 'Preview quality for the editor viewport and Play: Low, Medium, High or Ultra. Auto is Ultra while editing and High in Play. It only caps what the renderer spends; the level is never changed. Same setting as Level → Rendering Settings.',
    tips: 'The game’s own default is Level → Game Settings → Default Quality.',
  },
  'menu.gameSettings': {
    title: 'Game Settings',
    body: 'Project settings for the shipped game. Starting Map chooses which saved map Launch Game and player.html load; Default Quality chooses their render quality preset.',
  },
  'menu.launchGame': {
    title: 'Launch Game',
    body: 'Opens the standalone game window for the Starting Map. Does not use the map currently open in the editor.',
  },
  'gameSettings.startingMap': {
    title: 'Starting Map',
    body: 'The saved map Launch Game and the standalone player load when no ?level= is in the URL. Stored in the project’s game-settings.json using the same short level name as the Levels list.',
  },
  'gameSettings.defaultQuality': {
    title: 'Default Quality',
    body: 'The render quality preset Launch Game and the standalone player use. Add ?quality=low|medium|high|ultra to the player URL to override it for one run. Stored in game-settings.json; empty means the engine default (High).',
  },
  'menu.renderingSettings': {
    title: 'Rendering Settings',
    body: 'Shows what each quality preset (Low, Medium, High, Ultra) caps, and sets the editor Preview quality. Presets cap cost at runtime and never change level data.',
  },
  'renderingSettings.previewQuality': {
    title: 'Preview quality',
    body: 'Which preset the editor viewport and Play use while you work. Auto is Ultra while editing and High in Play. A per-user editor setting, not saved in the level or the project.',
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
  'world.play.firstPerson.motion.gunLag': {
    title: 'Gun Lag',
    body: 'Weapon lag while looking. The camera and hitscan stay on the look direction. Off by default.',
  },
  'world.play.firstPerson.motion.gunLag.enabled': {
    title: 'Enable Gun Lag',
    body: 'Turns weapon look-lag on. Independent of Gun Sway and Head Bob.',
  },
  'world.play.firstPerson.motion.gunLag.horizontal': {
    title: 'Horizontal lag',
    body: 'How far the weapon shifts opposite a horizontal turn, in editor units per look rate.',
  },
  'world.play.firstPerson.motion.gunLag.vertical': {
    title: 'Vertical lag',
    body: 'How far the weapon shifts opposite a vertical turn, in editor units per look rate.',
  },
  'world.play.firstPerson.motion.gunLag.rotation': {
    title: 'Rotational lag',
    body: 'How much the weapon rotates opposite look, in degrees per look rate.',
  },
  'world.play.firstPerson.motion.gunLag.maxDisplacement': {
    title: 'Max displacement',
    body: 'Largest Gun Lag shift, in editor units (100 eu = 1 m).',
  },
  'world.play.firstPerson.motion.gunLag.maxRotation': {
    title: 'Max rotation',
    body: 'Largest Gun Lag rotation, in degrees.',
  },
  'world.play.firstPerson.motion.gunLag.recovery': {
    title: 'Recovery speed',
    body: 'How quickly Gun Lag returns to rest after looking stops. Higher is faster.',
  },
  'world.play.firstPerson.motion.gunSway': {
    title: 'Gun Sway',
    body: 'Weapon movement while walking on the ground. Off by default. Jumping recovers to rest.',
  },
  'world.play.firstPerson.motion.gunSway.enabled': {
    title: 'Enable Gun Sway',
    body: 'Turns walk sway on. Independent of Gun Lag and Head Bob.',
  },
  'world.play.firstPerson.motion.gunSway.horizontal': {
    title: 'Horizontal displacement',
    body: 'Side-to-side Gun Sway amplitude at walk speed, in editor units.',
  },
  'world.play.firstPerson.motion.gunSway.vertical': {
    title: 'Vertical displacement',
    body: 'Up-and-down Gun Sway amplitude at walk speed, in editor units.',
  },
  'world.play.firstPerson.motion.gunSway.rotation': {
    title: 'Rotation amount',
    body: 'Gun Sway roll amplitude at walk speed, in degrees.',
  },
  'world.play.firstPerson.motion.gunSway.frequency': {
    title: 'Frequency',
    body: 'Gun Sway cycles per second at walk speed.',
  },
  'world.play.firstPerson.motion.gunSway.smoothing': {
    title: 'Smoothing',
    body: 'How quickly Gun Sway follows the walk cycle and returns to rest. Higher is faster.',
  },
  'world.play.firstPerson.motion.headBob': {
    title: 'Head Bob',
    body: 'Camera bob while walking on the ground. Hitscan follows the bobbed camera. Off by default.',
  },
  'world.play.firstPerson.motion.headBob.enabled': {
    title: 'Enable Head Bob',
    body: 'Turns walk camera bob on. Independent of Gun Lag and Gun Sway.',
  },
  'world.play.firstPerson.motion.headBob.horizontal': {
    title: 'Horizontal amplitude',
    body: 'Side-to-side Head Bob at walk speed, in editor units.',
  },
  'world.play.firstPerson.motion.headBob.vertical': {
    title: 'Vertical amplitude',
    body: 'Up-and-down Head Bob at walk speed, in editor units.',
  },
  'world.play.firstPerson.motion.headBob.frequency': {
    title: 'Frequency',
    body: 'Head Bob cycles per second at walk speed.',
  },
  'world.play.firstPerson.motion.headBob.smoothing': {
    title: 'Smoothing',
    body: 'How quickly Head Bob follows the walk cycle and returns to rest. Higher is faster.',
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

/** Avatars pawn hierarchy help (merged into HELP_CONTENT). */
export const CHARACTER_PAWN_HELP = {
  'characters.pawnHierarchy': {
    title: 'Pawn hierarchy',
    body: 'Left Avatars rail → Hierarchy panel. Editable PlayerPawn tree for Play: Root, Mesh, Boom, Camera, Attachments, plus custom sockets. Bind the character on a Player Spawn to use it in Play.',
  },
  'toolbar.npcCharacter': {
    title: 'NPC Character',
    body: 'Places a Play NPC that can loop a character clip and be shoved into ragdoll. Bind Character and Animation in Details after placing.',
  },
  'details.playerSpawn.playerPrefab': {
    title: 'Spawn Player prefab',
    body: 'Optional Player prefab for this Player Spawn, including children that inherit a Player block. Play uses that prefab’s Controller, Character, Health, and starting Weapon. Clear the field to return to the Character and level defaults.',
  },
  'details.playerSpawn.character': {
    title: 'Spawn character',
    body: 'Optional Characters-library character for this Player Spawn. When no Player prefab is assigned and this is set, that character’s Play / Camera and pawn hierarchy override World Settings defaults for Play.',
  },
  'details.npcCharacter.character': {
    title: 'NPC character',
    body: 'Characters-library body for this NPC. In Play the mesh spawns at the actor transform and can loop a clip until hit into ragdoll.',
  },
  'details.npcCharacter.animation': {
    title: 'NPC animation',
    body: 'Optional clip to loop in Play. Leave empty to use the character’s default clip, or bind pose if none is set.',
  },
  'details.npcCharacter.material': {
    title: 'Enemy material',
    body: 'Material whose Hit particle plays when this NPC is shot. Empty uses Enemy Flesh and Blood Spray. The character mesh keeps its own look.',
  },
  'details.npcCharacter.loop': {
    title: 'Loop clip in Play',
    body: 'When on, the chosen clip repeats until the NPC is hit into ragdoll. When off, the clip plays once then holds.',
  },
};
