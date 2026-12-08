/**
 * Reflective materials + Reflection Probe + SSR hover help (kept out of helpContent.js line budget).
 */

export const MATERIALS_REFLECTIVE_HELP = {
  'materials.reflective': {
    title: 'Reflective',
    body: 'When on, this material samples the scene environment map and nearby Reflection Probes (Env Map Intensity scales the look). With World Settings → Post Processing → SSR on, low-roughness Reflective meshes also receive screen-space reflections of characters and nearby geometry. When off, environment, probe, and SSR reflections are ignored.',
    tips: 'Turn off for matte surfaces that should not pick up HDRI, probe chrome, or SSR. Keep roughness at or below SSR Max Roughness for floor character reflections.',
  },
  'toolbar.reflectionProbe': {
    title: 'Reflection Probe',
    body: 'Places a chrome reflection-probe sphere. It captures a local cube map; materials with Reflective on that sit inside its influence radius use that capture instead of the world environment. Probes do not show moving characters — use SSR (Post Processing) for that.',
    tips: 'Same chrome look as the Skybox preview mirror ball. Adjust Influence radius and Resolution in Details.',
  },
  'details.environment.reflectionProbe': {
    title: 'Reflection Probe',
    body: 'Influence radius (editor units) sets which Reflective materials use this probe for IBL chrome. Resolution is the cube-map size. Update mode: Realtime refreshes while editing / playing; Once captures when the probe is built. Floor character reflections come from Post Processing → SSR, not from the probe.',
  },
  'world.postProcessing.ssr': {
    title: 'SSR',
    body: 'Screen-space reflections on Reflective materials whose roughness is at or below Max Roughness. Shows characters and nearby on-screen geometry in floors and similar surfaces without a Mirror actor.',
    tips: 'Enable master Post Processing and the viewport PP chip. Off-screen or behind-camera objects are not reflected. Use a Mirror actor for true planar mirrors.',
  },
  'viewport.faceEditMaterial': {
    title: 'Edit Material',
    body: 'Opens the Material Editor on the material used by this face (face override if set, otherwise the actor material).',
    tips: 'Right-click a brush face in the viewport. Disabled when the face has no material id.',
  },
};
