/**
 * Reflective materials + Reflection Probe + SSR hover help (kept out of helpContent.js line budget).
 */

export const MATERIALS_REFLECTIVE_HELP = {
  'materials.reflective': {
    title: 'Reflective',
    body: 'Master switch under Reflection. When on, this material samples the scene environment map and nearby Reflection Probes, and Reflective faces get planar character reflections with no post-processing. When off, environment, probe, planar, and SSR reflections are ignored. New materials start off; older assets that never stored the flag stay on.',
    tips: 'Material Editor → Reflection edits the asset for every use. Selected Surface forks a unique face material when the asset is shared, then edits that clone only. Use Planar Mix to dial sparkle.',
  },
  'materials.envMapIntensity': {
    title: 'Env Map Intensity',
    body: 'Scales how strongly this Reflective material samples the world environment map and nearby Reflection Probes (IBL chrome). Does not control planar character reflections — use Planar Mix for that.',
    tips: 'Disabled while Reflective is off.',
  },
  'materials.planarMix': {
    title: 'Planar Mix',
    body: 'Strength of planar character reflections on Reflective floors / ceilings / ramps (no post-processing). Vertical walls use Env Map / probes instead — planar on walls caused stretch smear. Play uses a smaller Reflector budget than the editor.',
    tips: 'Disabled while Reflective is off. Default is quiet (~0.28); 0 turns planar off. Raise toward 1 for stronger floor character reflections. Roughness still softens the mix.',
  },
  'materials.reflection.roughness': {
    title: 'Roughness (Reflection)',
    body: 'Drives the lit PBR response and softly scales planar mix. Prefer Planar Mix for character-reflection strength so Roughness 0 is not a full wet mirror.',
    tips: 'Try 0.3–0.6 for walls. Maps live under Surface response.',
  },
  'materials.reflection.metalness': {
    title: 'Metalness (Reflection)',
    body: 'Higher metalness strengthens the metallic IBL look and adds a little planar mix on Reflective materials.',
    tips: 'Small increases (0.2–0.5) help walls and floors read wetter without going full chrome.',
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
    body: 'Optional screen-space reflections on Reflective materials whose roughness is at or below Max Roughness. Flat floors already get planar reflections without this effect. Keep Opacity modest and Infinite thickness off to avoid firefly noise on walls.',
    tips: 'Enable master Post Processing and the viewport PP chip. Multi-material walls need every Reflective face glossy before the whole mesh is selected. Off-screen objects are not reflected.',
  },
  'viewport.faceEditMaterial': {
    title: 'Edit Material',
    body: 'Opens the Material Editor on the material used by this face (face override if set, otherwise the actor material).',
    tips: 'Right-click a brush face in the viewport. Disabled when the face has no material id.',
  },
};
