/**
 * Reflective materials + Reflection Probe + SSR hover help (kept out of helpContent.js line budget).
 */

export const MATERIALS_REFLECTIVE_HELP = {
  'materials.reflective': {
    title: 'Reflective',
    body: 'When on, this material samples the scene environment map and nearby Reflection Probes (Env Map Intensity scales the look). Flat low-roughness Reflective floors also get planar character reflections in the normal scene pass — no post-processing required. Optional World Settings → Post Processing → SSR can add screen-space reflections on other Reflective meshes. When off, environment, probe, planar floor, and SSR reflections are ignored. New materials start off; older assets that never stored the flag stay on.',
    tips: 'Check Reflective for chrome / wet floors. Keep roughness at or below ~0.45 for floor character reflections. Reset surface turns Reflective back on.',
  },
  'toolbar.reflectionProbe': {
    title: 'Reflection Probe',
    body: 'Places a chrome reflection-probe sphere. It captures a local cube map; materials with Reflective on that sit inside its influence radius use that capture instead of the world environment. Probes do not show moving characters — Reflective floors use a planar reflector for that (no PP).',
    tips: 'Same chrome look as the Skybox preview mirror ball. Adjust Influence radius and Resolution in Details.',
  },
  'details.environment.reflectionProbe': {
    title: 'Reflection Probe',
    body: 'Influence radius (editor units) sets which Reflective materials use this probe for IBL chrome. Resolution is the cube-map size. Update mode: Realtime refreshes while editing / playing; Once captures when the probe is built. Floor character reflections come from the planar floor reflector on Reflective materials, not from the probe.',
  },
  'world.postProcessing.ssr': {
    title: 'SSR',
    body: 'Optional screen-space reflections on Reflective materials whose roughness is at or below Max Roughness. Flat floors already get planar reflections without this effect. Max distance and thickness are meters (runtime world units).',
    tips: 'Enable master Post Processing and the viewport PP chip only if you want SSR on non-floor Reflective meshes. Off-screen or behind-camera objects are not reflected.',
  },
  'viewport.faceEditMaterial': {
    title: 'Edit Material',
    body: 'Opens the Material Editor on the material used by this face (face override if set, otherwise the actor material).',
    tips: 'Right-click a brush face in the viewport. Disabled when the face has no material id.',
  },
};
