/**
 * Reflective materials + Reflection Probe + SSR hover help (kept out of helpContent.js line budget).
 */

export const MATERIALS_REFLECTIVE_HELP = {
  'materials.reflective': {
    title: 'Reflective (retired)',
    body: 'This per-material switch no longer exists. Environment light is controlled by Env Map Intensity (0 = none). Mirror-like floors with live character reflections are Planar Reflector actors bound to a surface.',
    tips: 'Older assets that had Reflective off now load with Env Map Intensity 0, so they look the same.',
  },
  'materials.envMapIntensity': {
    title: 'Env Map Intensity',
    body: 'How strongly this material picks up the world environment map and nearby Reflection Probes (IBL). 0 turns environment light off for this material. It does not control planar character reflections - those come from a Planar Reflector actor.',
    tips: 'Material Editor edits the asset for every use. Selected Surface forks a unique face material when the asset is shared, then edits that clone only.',
  },
  'materials.planarMix': {
    title: 'Planar Mix (retired)',
    body: 'Planar reflection strength is now the Mix field on a Planar Reflector actor, not a material property.',
    tips: 'Selected Surface -> Reflect this surface creates the actor for that face.',
  },
  'materials.reflection.roughness': {
    title: 'Roughness (Reflection)',
    body: 'Drives the lit PBR response and the SSR gate: only surfaces at or below SSR Max Roughness can show screen-space reflections.',
    tips: 'Try 0.3-0.6 for walls. Maps live under Surface response.',
  },
  'materials.reflection.metalness': {
    title: 'Metalness (Reflection)',
    body: 'Higher metalness strengthens the metallic IBL look.',
    tips: 'Small increases (0.2-0.5) help walls and floors read wetter without going full chrome.',
  },
  'toolbar.reflectionProbe': {
    title: 'Reflection Probe',
    body: 'Places a chrome reflection-probe sphere. It captures a local cube map; materials that sit inside its influence radius use that capture instead of the world environment. Probes do not show moving characters - use a Planar Reflector actor on a floor for that (no PP).',
    tips: 'Same chrome look as the Skybox preview mirror ball. Adjust Influence radius and Resolution in Details.',
  },
  'details.environment.reflectionProbe': {
    title: 'Reflection Probe',
    body: 'Influence radius (editor units) sets which materials use this probe for IBL chrome. Resolution is the cube-map size. Update mode: Once (default) captures a moment after the probe is built; press Recapture after you move lights or props. Realtime re-captures while editing / playing (six scene renders per capture, only one probe captures per frame), so use it sparingly. Floor character reflections come from a Planar Reflector actor, not from the probe.',
  },
  'toolbar.planarReflector': {
    title: 'Planar Reflector',
    body: 'Click a face (floor, ramp, ceiling or wall) to bind a planar reflection to it. Plane and edges come from that face, so there is nothing to line up. The reflection blends over the surface material and is independent of material flags.',
    tips: 'Mix sets the strength; resolution, update interval and distance cull set the cost. Delete or disable the actor to remove it.',
  },
  'details.environment.planarReflector': {
    title: 'Planar Reflector',
    body: 'Target actor and Surface choose the face that is reflected. Mix is the blend strength over the material (0 = off, no render pass). Resolution scales the reflection texture, Update interval re-renders every Nth frame, Cull distance stops rendering when the camera is farther away.',
  },
  'world.postProcessing.ssr': {
    title: 'SSR',
    body: 'Optional screen-space reflections on glossy surfaces whose roughness is at or below Max Roughness (no per-material switch). Floors that need live character reflections use a Planar Reflector actor instead. Keep Opacity modest and Infinite thickness off to avoid firefly noise on walls.',
    tips: 'Enable master Post Processing and Show → Post Processing. Multi-material walls need every face glossy before the whole mesh is selected. Off-screen objects are not reflected.',
  },
  'viewport.faceEditMaterial': {
    title: 'Edit Material',
    body: 'Opens the Material Editor on the material used by this face (face override if set, otherwise the actor material).',
    tips: 'Right-click a brush face in the viewport. Disabled when the face has no material id.',
  },
  'viewport.faceGetMaterial': {
    title: 'Get Material',
    body: 'Copies this face’s material (face override or actor material) into a session clipboard for Assign Material on another face.',
    tips: 'Right-click face A → Get Material, then right-click face B → Assign Material. Cleared on reload.',
  },
  'viewport.faceAssignMaterial': {
    title: 'Assign Material',
    body: 'Applies the material from Get Material to this face as a per-face override.',
    tips: 'Disabled until you have used Get Material on a face in this session.',
  },
  'viewport.faceAssignSelectedMaterial': {
    title: 'Assign Selected Material',
    body: 'Applies the material currently selected in the Content Browser / Asset Viewer to this face as a per-face override.',
    tips: 'Select a material asset first, then right-click the face. Disabled when the browser selection is not a material.',
  },
  'viewport.faceNavigateCurrentMaterial': {
    title: 'Navigate to Current Material',
    body: 'Opens the Content Browser on the folder of this face’s material and selects that asset.',
    tips: 'Uses the face override if set, otherwise the actor material. Disabled when the face has no material id.',
  },
  'viewport.faceGetUv': {
    title: 'Get UV',
    body: 'Copies this face’s effective UV (scale, offset, rotation) into a session clipboard for Assign UV on another face.',
    tips: 'Right-click face A → Get UV, then right-click face B → Assign UV. Cleared on reload.',
  },
  'viewport.faceAssignUv': {
    title: 'Assign UV',
    body: 'Writes the UV from Get UV onto this face as a per-face override.',
    tips: 'Disabled until you have used Get UV on a face in this session.',
  },
  'viewport.objectGetMaterial': {
    title: 'Get Material',
    body: 'Copies this object’s actor material into a session clipboard for Assign Material on other objects or faces.',
    tips: 'Select tool right-click. Cleared on reload.',
  },
  'viewport.objectAssignMaterial': {
    title: 'Assign Material',
    body: 'Applies the material from Get Material to every face of each selected structural object (brush, ramp, stair, column, arch, curved wall) and clears per-face overrides.',
    tips: 'Disabled until you have used Get Material in this session.',
  },
  'viewport.objectAssignSelectedMaterial': {
    title: 'Assign Selected Material',
    body: 'Applies the Content Browser material to every face of each selected structural object and clears per-face overrides.',
    tips: 'Select a material asset first, then right-click with the Select tool.',
  },
  'viewport.objectNavigateCurrentMaterial': {
    title: 'Navigate to Current Material',
    body: 'Opens the Content Browser on the folder of this object’s actor material.',
  },
  'viewport.objectGetUv': {
    title: 'Get UV',
    body: 'Copies this object’s actor UV into a session clipboard for Assign UV.',
  },
  'viewport.objectAssignUv': {
    title: 'Assign UV',
    body: 'Writes the UV from Get UV onto every selected structural object’s actor UV.',
  },
  'viewport.objectEditMaterial': {
    title: 'Edit Material',
    body: 'Opens the Material Editor on this object’s actor material.',
  },
  'viewport.objectTexture': {
    title: 'Object Texture',
    body: 'Scale or reset actor UV on every selected structural object. Face Fit / Generate stay on the Surface tool face menu.',
  },
};
