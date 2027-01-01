/**
 * Hover-help for World Settings ambient / scene / renderer / post-processing.
 */

/** @type {Record<string, { title: string, body: string, tips?: string, shortcut?: string, meta?: string }>} */
export const WORLD_SCENE_HELP = {
  'world.ambient': {
    title: 'World Ambient',
    body: 'Scene fill for the whole level (studio IBL, tint, and editor fill lights). Separate from placeable Ambient Light actors. Edit intensity applies in the editor; Play intensity applies when you enter Play. Each intensity is a slider with the number after it. Drag or type for a live preview and one Undo entry on commit; Escape cancels to the pre-edit values. Undo on the row restores that field. Copy writes the current value. Lock stops further edits until you unlock it.',
    tips: 'Black color or intensity 0 removes fill light. G = Game View (helpers hide; selection stays). Color changes are undoable immediately.',
  },

  'world.scene': {
    title: 'Scene Lighting',
    body: 'Level-authored scene look: background mode (color / environment / sky), HDRI environment lighting, and grounded skybox. Saved with the map for edit and Play. Bounded numbers are sliders with the value after them. Sky scale stays a number box because its range is too wide for a slider.',
    tips: 'Empty Environment map keeps RoomEnvironment studio IBL. Ortho panes hide sky and use a dark editor clear. 100 eu = 1 m.',
  },
  'world.fog': {
    title: 'Fog',
    body: 'Level-authored distance fog and moving atmosphere: Mist, Noise, and Volumetric. Saved with the map for edit and Play. Bounded fog numbers are sliders with the value after them, plus Undo, Copy, and Lock for that row.',
    tips: 'Ortho panes hide fog. Perspective and Play show the authored fog.',
  },
  'world.scene.backgroundType': {
    title: 'Background Mode',
    body: 'Solid color, environment map, or procedural sky as the scene backdrop. Blurriness and background rotation apply when the background is the environment texture.',
    tips: 'Perspective and Play show the authored background; ortho panes keep the editor clear color.',
  },
  'world.scene.backgroundRotation': {
    title: 'Background Rotation',
    body: 'Euler degrees applied to texture/environment backgrounds (Three.js scene.backgroundRotation).',
  },
  'world.scene.skybox': {
    title: 'Skybox',
    body: 'A Skybox asset (Skyboxes/ in the Content Browser, edited in the Skybox Editor float). When set, its HDR or sky-image, color, rotation and exposure drive the level background and environment lighting in the editor, Play and the standalone player. The Skybox\'s preview lights are not used; the level keeps its own lights. Rotation turns that sky for this level. Objects offset raises sky-scene objects and clouds. Sky offset raises the image sky.',
    tips: 'None keeps the Background / Environment settings below exactly as authored. Reset environment also clears the Skybox, Rotation, Objects offset, Sky offset, Top fade and Bottom fade. In a sky scene nest, dropping a Skybox asset sets this field (no Skybox actor).',
  },
  'world.scene.skyboxRotation': {
    title: 'Skybox Rotation',
    body: 'Turns the Skybox for this level only, in degrees. It adds to the Skybox asset rotation from Sky Works. Saved with the map for edit, Play and the standalone player.',
    tips: '0 keeps the Skybox asset rotation. A Skybox actor that sets the sky still uses this level Rotation.',
  },
  'world.scene.skyboxOffset': {
    title: 'Objects offset',
    body: 'Raises or lowers sky-scene objects and the cloud sphere for this level, in editor units. Positive offset lifts them so they can sit above the walls. Saved with the map for edit, Play and the standalone player.',
    tips: '0 keeps the authored height of sky-scene objects and clouds.',
  },
  'world.scene.skyboxSkyOffset': {
    title: 'Sky offset',
    body: 'Raises or lowers the image sky for this level, in editor units. Positive offset lifts the panorama and the horizon stays level. 0 keeps the same panorama mapping Sky Works draws. Saved with the map for edit, Play and the standalone player.',
    tips: '0 keeps the Sky Works panorama. Lighting stays on the unshifted environment map.',
  },
  'world.scene.skyboxTopFade': {
    title: 'Top fade',
    body: 'How far the image sky fades at the zenith, as a fraction of the panorama. The fade blends the top toward the sky colour on the ring under that cap, which hides the pole pinch. 0 leaves the top unfaded. Saved with the map for edit, Play and the standalone player.',
    tips: '0.5 fades the upper half of the panorama. Lighting stays on the unfaded environment map.',
  },
  'world.scene.skyboxBottomFade': {
    title: 'Bottom fade',
    body: 'How far the image sky fades at the nadir, as a fraction of the panorama. The fade blends the bottom toward the sky colour on the ring above that cap. 0 leaves the bottom unfaded. Saved with the map for edit, Play and the standalone player.',
    tips: '0.5 fades the lower half of the panorama. Lighting stays on the unfaded environment map.',
  },
  'world.scene.environment': {
    title: 'Environment Map',
    body: 'HDR/EXR asset converted through PMREM into scene.environment for PBR reflections. Import via Asset Viewer or the World Settings file picker. Empty = RoomEnvironment fallback. Numeric intensity/rotation/blurriness scrub once into Undo (live preview while dragging).',
    tips: 'Assets live under Environments / Textures with .hdr or .exr. Independent of Ambient fill when an authored map is set.',
  },
  'world.scene.environmentIntensity': {
    title: 'Environment Intensity',
    body: 'First-class IBL gain for an authored HDRI/EXR (scene.environmentIntensity). Disabled while using RoomEnvironment — Ambient edit/play intensity drives that fallback.',
  },
  'world.scene.environmentRotation': {
    title: 'Environment Rotation',
    body: 'Euler degrees for the environment map (scene.environmentRotation). Does not rotate the camera.',
  },
  'world.scene.lightProbe': {
    title: 'Light Probe',
    body: 'Bakes a Three.js LightProbe from the authored PMREM cubemap (LightProbeGenerator). Adds diffuse irradiance on top of the environment map.',
    tips: 'Requires an HDR/EXR environment asset. Rebuilds when the map changes.',
  },
  'world.scene.sky': {
    title: 'Procedural Sky',
    body: 'Preetham analytical sky (three/addons/objects/Sky.js). Set Background mode to Procedural sky. Turbidity, Rayleigh, Mie, and sun elevation/azimuth control the look.',
    tips: 'Hidden in orthographic panes. WebGL Sky — not SkyMesh.',
  },
  'world.scene.groundedSkybox': {
    title: 'Grounded Skybox',
    body: 'Ground-projected env map mesh (GroundedSkybox). Uses the active environment texture. Height and radius are meters.',
    tips: 'Requires an authored HDR/EXR. Hidden in ortho panes.',
  },
  'world.scene.atmosphere': {
    title: 'Moving Atmosphere',
    body: 'Optional layers on top of distance fog: world-space particle Mist, lagged Noise sheets, and a local Volumetric volume. Soft depth fades stop fog at walls. Independent of post-processing.',
    tips: 'Perspective and Play only. Mist drifts in world space (you move through it). Volumetric steps trade quality for cost. Noise alone uses soft sheets; with Volumetric on, noise drives the volume shader instead.',
  },
  'world.scene.mist': {
    title: 'Mist',
    body: 'World-space particle fog that drifts through the level. You fly through it; it does not stick to the camera.',
    tips: 'Count, speed, opacity, and size control density and motion. Soft additive puffs — keep opacity mid-range so mist stays haze, not floating discs. Soft depth fades keep mist from cutting through walls.',
  },
  'world.scene.noise': {
    title: 'Noise Atmosphere',
    body: 'Lagged noise sheets that break up fog density. Alone they render as soft sheets; with Volumetric on, the same noise drives the volume shader.',
    tips: 'Strength, scale, speed, opacity, contrast, coverage, sheet size, and follow lag tune the pattern. Each value has a slider and a number box.',
  },
  'world.scene.noiseStrength': {
    title: 'Noise Strength',
    body: 'How strongly the fog noise shows. Higher strength makes the drifting patches easier to see.',
  },
  'world.scene.noiseScale': {
    title: 'Noise Scale',
    body: 'Size of the noise pattern in the world. Higher scale makes smaller, busier patches.',
  },
  'world.scene.noiseSpeed': {
    title: 'Noise Speed',
    body: 'How fast the noise pattern drifts. 0 holds the pattern still.',
  },
  'world.scene.noiseOpacity': {
    title: 'Noise Opacity',
    body: 'How solid the noise is. Sheets use this as peak alpha. Volumetric fog uses it as the amount of density variation.',
  },
  'world.scene.noiseContrast': {
    title: 'Noise Contrast',
    body: 'How far the noise separates light and dark patches. Higher contrast makes the pattern sharper.',
  },
  'world.scene.noiseCoverage': {
    title: 'Noise Coverage',
    body: 'How much of the fog the noise fills. Lower coverage leaves more open gaps; higher coverage fills more of the fog.',
  },
  'world.scene.noiseSheetSize': {
    title: 'Noise Sheet Size',
    body: 'Width of each noise sheet in meters. The sheets keep their current proportions. Volumetric fog ignores sheet size.',
  },
  'world.scene.noiseFollowLag': {
    title: 'Noise Follow Lag',
    body: 'Seconds the noise sheets take to catch the camera. Higher lag lets the sheets trail farther. Volumetric fog ignores follow lag.',
  },
  'world.scene.volumetric': {
    title: 'Volumetric Fog',
    body: 'Local raymarched fog volume with soft depth against geometry. Heavier than Mist or Noise alone.',
    tips: 'Density and steps trade look for cost. Combine with Noise for animated density inside the volume. Light shafts use this same volume.',
  },
  'world.scene.volumetricLight': {
    title: 'Light Shafts',
    body: 'Adds sun shafts inside the volumetric volume. Each march sample reads the Directional Sun shadow map, so openings can throw beams even when the sun is off screen. Volume Steps set the shaft quality.',
    tips: 'Needs Volumetric on, Fog on, shadows on, and a shadow-casting Directional Sun. God Rays stay the look-at-sun glow.',
  },
  'world.scene.volumetricLightIntensity': {
    title: 'Shaft Intensity',
    body: 'How strongly sunlit fog samples brighten. 0 hides the shafts and leaves the unlit volume. Saved with the map.',
  },

  'world.renderer': {
    title: 'World Renderer',
    body: 'Level-authored WebGLRenderer settings: tone mapping mode/exposure, output color space, and shadow map on/off + type. Saved with the map.',
    tips: 'This is the single owner of tone mapping and exposure; Post Processing applies the same values when it composes. Shadow types: Basic, PCF, VSM. Legacy PCF Soft loads as PCF.',
  },
  'world.renderer.outputColorSpace': {
    title: 'Output Color Space',
    body: 'Renderer outputColorSpace: sRGB (default display) or Linear sRGB. Independent of tone mapping.',
  },

  'world.postProcessing': {
    title: 'Post Processing',
    body: 'Map-authored fullscreen image effects (bloom, SSAO, SSR, vignette, tone mapping, and more) applied after scene lighting. Uses the pmndrs postprocessing library (SSR is a custom Three-adapted pass). Disabled maps keep the previous ACES look.',
    tips: 'Checking an effect also turns master Enabled on. Floor character reflections come from Planar Reflector actors (no PP). SSR is optional for other glossy meshes. Ambient = scene fill. Lights = local. Exposure / tone mapping (World Settings → Renderer) = HDR→display. Ortho / wireframe stay raw. Use Show → Post Processing to preview per pane.',
  },
  'world.postProcessingExposure': {
    title: 'Exposure',
    body: 'Retired: exposure is set once in World Settings → Renderer and applies with or without post-processing. A saved post-processing exposure value is kept in the level file but ignored.',
    tips: 'Raise Renderer exposure to brighten the whole image without changing World Ambient or individual lights.',
  },
  'world.postProcessingPreview': {
    title: 'Editor Preview',
    body: 'When on, perspective Lit panes with Show → Post Processing on show map post-processing while editing. Play always uses map settings. This toggle is an editor preference, not saved in the level JSON.',
  },
};
