/**
 * Hover-help for panel dropdown headers (Collapsible sections).
 * Ids match each section's storageKey. Existing field/section entries win when
 * HELP_CONTENT already defines the same id.
 */

/** @type {Record<string, { title: string, body: string, tips?: string }>} */
export const COLLAPSIBLE_HELP = {
  'characters.identity': {
    title: 'Character',
    body: 'Pick the skeletal character to edit, or None for controller-only work. Rename and Delete apply to the selected character file.',
  },
  'characters.controller': {
    title: 'Controller',
    body: 'The Play controller loaded with this pawn: name, mode, and Rename. Collision and Play / Camera below belong to this controller.',
  },
  'characters.collision': {
    title: 'Collision',
    body: 'Play collider for the pawn: shape, size, and related capsule fields. The hierarchy wireframe follows these values.',
  },
  'characters.play': {
    title: 'Play / Camera',
    body: 'Controller Play settings: move speed, look, and camera boom or eye height. Saved on the controller asset.',
  },
  'characters.preview': {
    title: 'Preview',
    body: 'Preview-only light and clip test controls for the Avatars display. These do not change the character file.',
  },
  'characters.mesh': {
    title: 'Mesh',
    body: 'Skeletal mesh assigned to this character, plus rig notes. Only skinned meshes appear in the picker.',
  },
  'characters.prefabNode': {
    title: 'Prefab node',
    body: 'Mesh picker and Location / Rotation / Scale for the selected Character Prefab actor or socket. A socket can also pick a body Bone.',
  },
  'characters.previewIk': {
    title: 'Preview IK',
    body: 'Preview-only foot, hand, and look-at IK while a Rig check clip plays. Not saved as an animation clip.',
  },
  'characters.stats': {
    title: 'Mesh info',
    body: 'Read-only mesh stats for the loaded character: bones, vertices, and related counts.',
  },
  'animation.target': {
    title: 'Target character',
    body: 'Character used for Motion Shop preview, Text to Motion retarget, and clip playback.',
  },
  'animation.preview': {
    title: 'Preview',
    body: 'Motion Shop preview light and Disable root motion. Preview-only; the clip file is unchanged until you edit it.',
  },
  'animation.previewIk': {
    title: 'Preview IK',
    body: 'Preview-only foot, hand, and look-at IK on the target character while a clip plays.',
  },
  'animation.stats': {
    title: 'Mesh info',
    body: 'Read-only mesh and rig stats for the Motion Shop target character.',
  },
  'animation.ttm': {
    title: 'Text to Motion',
    body: 'Paid Meshy flow: Text-to-Motion then Animate retarget onto the target character’s Meshy rig. Estimate first, then approve the spend.',
  },
  'animation.clip': {
    title: 'Selected clip',
    body: 'Details for the clip selected in the library: duration, loop, and related clip fields.',
  },
  'animation.aiAuthoring': {
    title: 'AI Authoring',
    body: 'Ask the local or cloud model to draft Motion Shop clip changes. Generate / Refine runs only after you click it.',
  },
  'characters.aiAuthoring': {
    title: 'AI Authoring',
    body: 'Ask the local or cloud model to draft Avatars character changes. Generate / Refine runs only after you click it.',
  },
  'details.asset.aiAuthoring': {
    title: 'AI Authoring',
    body: 'Ask the local or cloud model to draft asset inspector changes. Generate / Refine runs only after you click it.',
  },
  'particle.aiAuthoring': {
    title: 'AI Authoring',
    body: 'Ask the local or cloud model to draft Visual FX particle changes. Generate / Refine runs only after you click it.',
  },
  'materials.form.aiAuthoring': {
    title: 'AI Authoring',
    body: 'Ask the local or cloud model to draft material changes. Generate / Refine runs only after you click it.',
  },
  'world.aiAuthoring': {
    title: 'AI Authoring',
    body: 'Ask the local or cloud model to draft World Settings changes. Generate / Refine runs only after you click it.',
  },
  'details.level.aiAuthoring': {
    title: 'AI Authoring',
    body: 'Ask the local or cloud model to draft Level Details changes. Generate / Refine runs only after you click it.',
  },
  'aiAuthoring.section': {
    title: 'AI Authoring',
    body: 'Ask the local or cloud model to draft changes for this panel. Generate / Refine runs only after you click it.',
  },
  'lensflareEditor.library': {
    title: 'Library',
    body: 'Lensflare assets in the project. Select one to edit, or create a new stack.',
  },
  'lensflareEditor.identity': {
    title: 'Identity',
    body: 'Name and identity of the open lensflare asset.',
  },
  'lensflareEditor.elements': {
    title: 'Elements',
    body: 'Ordered flare sprites in this stack. Each element has its own dropdown.',
  },
  'lensflareEditor.element': {
    title: 'Flare element',
    body: 'One sprite in the lensflare stack: texture, size, offset, and on/off.',
  },
  'lensflareEditor.apply': {
    title: 'Apply',
    body: 'Bake this lensflare onto the selected lights, or keep editing the asset.',
  },
  'details.asset.identity': {
    title: 'Identity',
    body: 'Asset name, id, and kind for the selection in the Asset Viewer inspector.',
  },
  'details.asset.preview': {
    title: 'Preview',
    body: 'Preview of the selected asset. Show lists Measuring on the preview.',
  },
  'details.asset.texture': {
    title: 'Texture',
    body: 'Texture sampling and transform for the selected texture asset.',
  },
  'details.asset.texture.sampling': {
    title: 'Sampling',
    body: 'Wrap, filters, mipmaps, anisotropy, and color space for this texture.',
  },
  'details.asset.texture.transform': {
    title: 'Transform',
    body: 'Asset-default UV repeat, offset, rotation, center, and flip for this texture.',
  },
  'details.asset.material': {
    title: 'Material',
    body: 'Material definition fields for the selected material asset.',
  },
  'details.asset.prefab': {
    title: 'Prefab',
    body: 'Prefab contents and related actions for the selected prefab asset.',
  },
  'details.asset.controller': {
    title: 'Play Controller',
    body: 'Play controller asset fields for the selected controller.',
  },
  'textureEditor.identity': {
    title: 'Identity',
    body: 'Name and identity of the texture open in the Texture Editor.',
  },
  'textureEditor.sampling': {
    title: 'Sampling',
    body: 'Wrap, filters, mipmaps, anisotropy, and color space for the open texture.',
  },
  'textureEditor.transform': {
    title: 'Transform',
    body: 'UV repeat, offset, rotation, center, and flip for the open texture.',
  },
  'skyboxEditor.library': {
    title: 'Library',
    body: 'Skybox assets in the project. Select one to edit its sky, lights, and optional sky scene.',
  },
  'skyboxEditor.sky': {
    title: 'Sky',
    body: 'Sky image, cloud texture, fallback color, rotation, and exposure for the open Skybox.',
  },
  'skyboxEditor.lights': {
    title: 'Lights',
    body: 'Preview lights used while editing this Skybox.',
  },
  'skyboxEditor.level': {
    title: 'Level',
    body: 'Optional sky scene linked to this Skybox: distant content drawn behind the level.',
  },
  'skyboxEditor.downloadHdr': {
    title: 'Download HDRI',
    body: 'Browse free CC0 skies and download one into Project Content/Environments.',
  },
  'skyboxEditor.convertHdr': {
    title: 'Convert to HDR',
    body: 'Convert an LDR sky image to an HDR sky for this Skybox.',
  },
  'skyboxEditor.generate': {
    title: 'Generate sky',
    body: 'Paid sky generation for this Skybox. Estimate first, then approve the spend.',
  },
  'skyboxEditor.crop': {
    title: 'Crop to 2:1',
    body: 'Crop the sky image to a 2:1 panorama before using it as a sky.',
  },
  'skyboxEditor.transform': {
    title: 'Transform',
    body: 'Location, rotation, and scale of the selected sky-scene actor.',
  },
  'prefabEditor.prefab': {
    title: 'Prefab',
    body: 'Name and parent of the open prefab.',
  },
  'prefabEditor.overrides': {
    title: 'Overrides',
    body: 'Fields this instance changes from its parent. Reset restores the parent value.',
  },
  'prefabEditor.weapon': {
    title: 'Weapon',
    body: 'Fire, ammo, sounds, animations, and hit-decal fields for this weapon prefab.',
  },
  'prefabEditor.health': {
    title: 'Health',
    body: 'Maximum and starting Health, invulnerability, and regeneration for this prefab.',
  },
  'prefabEditor.player': {
    title: 'Player',
    body: 'Controller, character, starting weapon, and weapon attachment for this player prefab.',
  },
  'prefabEditor.enemy': {
    title: 'Enemy',
    body: 'Controller, character, starting weapon, drop on death, and weapon attachment for this enemy prefab.',
  },
  'prefabEditor.ai': {
    title: 'AI',
    body: 'Accuracy, movement speed, reaction time, fire interval, detection range, and stop distance for this enemy prefab.',
  },
  'prefabEditor.socket': {
    title: 'Socket',
    body: 'Location, rotation, and scale of the selected prefab socket.',
  },
  'prefabEditor.transform': {
    title: 'Transform',
    body: 'Location, rotation, and scale of the selected prefab actor.',
  },
  'particle.identity': {
    title: 'Identity',
    body: 'Name, category, description, and seed for the open particle system.',
  },
  'particle.emitters': {
    title: 'Emitters',
    body: 'Emitter list for this particle system. Select one to edit it below.',
  },
  'particle.selectedEmitter': {
    title: 'Selected emitter',
    body: 'Shape, motion, texture, and lifetime fields for the selected emitter.',
  },
  'particle.generate': {
    title: 'Generate',
    body: 'Random generate and OpenArt generate for this particle. Paid OpenArt jobs need Estimate, then approval.',
  },
  'settings.viewport': {
    title: 'Viewport',
    body: 'Editor viewport preferences such as camera feel and preview options.',
  },
  'settings.grid': {
    title: 'Grid',
    body: 'Default move grid, rotation snap, and related editor grid settings.',
  },
  'settings.characterHeights': {
    title: 'Character heights',
    body: 'Adult, Teenager, and Child eye-line heights used by measuring marks and import normalize.',
  },
  'settings.play': {
    title: 'Play',
    body: 'Editor Play preferences, including play window size.',
  },
  'settings.localAi': {
    title: 'Local AI',
    body: 'Ollama provider and model for Ask and AI Authoring. Local chat is $0; Generate still needs a click.',
  },
  'settings.general': {
    title: 'General',
    body: 'General editor settings such as notice dialogs and personal defaults.',
  },
  'imageEditor.orientation': {
    title: 'Orientation',
    body: 'Rotate or flip the image in Image Works.',
  },
  'imageEditor.crop': {
    title: 'Crop',
    body: 'Crop the image to a rectangle or region.',
  },
  'imageEditor.size': {
    title: 'Size',
    body: 'Resize the image in Image Works.',
  },
  'imageEditor.adjust': {
    title: 'Adjust',
    body: 'Brightness, contrast, and other image adjustments.',
  },
  'imageEditor.spriteSheet': {
    title: 'Sprite Sheet',
    body: 'Sprite-sheet grid on this texture: columns, rows, frame count, and optional fps.',
  },
  'imageEditor.send': {
    title: 'Send to',
    body: 'Send the image or a region to another workspace, or convert it into a new sky in Sky Works.',
  },
  'imageEditor.prompt': {
    title: 'Prompt',
    body: 'Prompt used for image generation or edit jobs in Image Works.',
  },
  'imageEditor.upscale': {
    title: 'Upscale',
    body: 'Upscale the image. Paid jobs need Estimate, then approval.',
  },
  'imageEditor.view': {
    title: 'View',
    body: 'Image Works view controls: zoom and related display options.',
  },
  'imageEditor.grid': {
    title: 'Grid & Snap',
    body: 'Image Works grid and snap for crop and region tools.',
  },
  'details.material': {
    title: 'Material',
    body: 'Material assigned to the selected brush or surface.',
  },
  'details.extrudeClip': {
    title: 'Extrude / Clip',
    body: 'Geometry tools for extruding faces or clipping the selected brush.',
  },
  'details.collision': {
    title: 'Collision',
    body: 'Whether Play builds a Rapier collider from this brush. Subtractive brushes never collide.',
  },
  'details.npcCharacter': {
    title: 'NPC Character',
    body: 'Character and optional clip for this Play NPC.',
  },
  'prefabEditor.npcCharacter': {
    title: 'NPC Character',
    body: 'Character and optional clip for this Play NPC.',
  },
  'details.light.base': {
    title: 'Base',
    body: 'Core light fields: type, color, intensity, decay, and power.',
  },
  'details.light.spot': {
    title: 'Spot',
    body: 'Spot light cone, penumbra, and gobo map.',
  },
  'details.light.target': {
    title: 'Target',
    body: 'Aim target for spot and directional lights.',
  },
  'details.light.shadows': {
    title: 'Shadows',
    body: 'Shadow bias and shadow camera settings for this light.',
  },
  'details.light.lensflare': {
    title: 'Lensflare',
    body: 'Lensflare preset and library assignment for this light.',
  },
  'details.light.helper': {
    title: 'Helper',
    body: 'Optional native light helper visibility in the editor.',
  },
  'materials.form.base': {
    title: 'Base',
    body: 'Shading model and base color for the open material.',
  },
  'materials.form.sounds': {
    title: 'Sounds',
    body: 'Footstep, body hit, object hit, and wall sounds for this material. Wall plays when a shot hits this surface. Walking into a wall stays silent. Empty slots stay silent in Play.',
  },
  'materials.form.hitDecal': {
    title: 'Hit decal',
    body: 'Weapon, hole, variation, and rotation for a Play shot on this surface. Default weapon with an empty hole stamps Bullet Hit 01, Fixed, and no rotation. None leaves the surface unmarked.',
  },
  'materials.hitDecal.weapon': {
    title: 'Weapon',
    body: 'The Play shot that stamps this surface. Default is the shot already in the game.',
  },
  'materials.hitDecal.material': {
    title: 'Hit decal',
    body: 'Decal material stamped on this surface. Empty uses Bullet Hit 01. None leaves the surface unmarked.',
  },
  'materials.hitDecal.variation': {
    title: 'Hit Decal Variation',
    body: 'Fixed stamps the chosen hole every shot. Cycle walks Bullet Hit 01 through 04.',
  },
  'materials.hitDecal.rotation': {
    title: 'Hit Decal Rotation',
    body: 'None keeps every hole upright. Step turns each stamp another 22.5 degrees.',
  },
  'materials.form.hitParticle': {
    title: 'Hit particle',
    body: 'Particle burst for a Play shot on this surface. Default plays Spark Burst, Dust Puff, and Debris Chips together. None leaves the hit without particles.',
  },
  'materials.hitParticle.asset': {
    title: 'Hit particle',
    body: 'Particle system played at the hit. Empty uses Spark Burst, Dust Puff, and Debris Chips. None leaves the hit without particles.',
  },
  'materials.pbr.tiling': {
    title: 'Tiling',
    body: 'Wrapped sampling on tiled axes keeps generated map seams continuous. Non-tiled axes clamp at the edge.',
  },
  'materials.pbr.normal': {
    title: 'Normal',
    body: 'Shapes the height field used to build the draft normal map.',
  },
  'materials.pbr.roughness': {
    title: 'Roughness',
    body: 'Derives a roughness map from the base color, or writes one uniform roughness.',
  },
  'materials.pbr.ao': {
    title: 'Height & AO',
    body: 'Height becomes the bump map on Apply. AO is approximate crevice darkening from that height.',
  },
  'materials.pbr.preview': {
    title: 'Preview',
    body: 'Compares the lit result with and without the draft maps, and tiles the inspected map.',
  },
  'materials.pbr.maps': {
    title: 'Generated maps',
    body: 'Draft Normal, Roughness, Height, and AO thumbs. Click to inspect, or Edit Image to open the draft.',
  },
  'materials.form.reflection': {
    title: 'Reflection',
    body: 'Reflective IBL / probe response for the open material.',
  },
  'materials.form.surface': {
    title: 'Surface response',
    body: 'Roughness, metalness, and related surface fields.',
  },
  'materials.form.maps': {
    title: 'Maps',
    body: 'Texture maps for the open material: color, normal, roughness, and the rest.',
  },
  'materials.form.emissive': {
    title: 'Emissive',
    body: 'Emissive color, intensity, and map.',
  },
  'materials.form.clearcoat': {
    title: 'Clearcoat',
    body: 'Clearcoat layer strength and roughness.',
  },
  'materials.form.transmission': {
    title: 'Transmission / glass',
    body: 'Transmission, thickness, and glass-like refraction fields.',
  },
  'materials.form.sheen': {
    title: 'Sheen',
    body: 'Sheen color and roughness for cloth-like materials.',
  },
  'materials.form.specular': {
    title: 'Specular',
    body: 'Specular intensity and color.',
  },
  'materials.form.iridescence': {
    title: 'Iridescence',
    body: 'Iridescence thickness and strength.',
  },
  'materials.form.anisotropy': {
    title: 'Anisotropy',
    body: 'Anisotropic highlight direction and strength.',
  },
  'materials.form.opacity': {
    title: 'Opacity & coverage',
    body: 'Opacity, alpha test, and coverage for the open material.',
  },
  'materials.form.flags': {
    title: 'Surface flags',
    body: 'Side, depth write, and other material render flags.',
  },
  'materials.form.uv': {
    title: 'Material UV (Layer 2)',
    body: 'Material-level UV transform applied on top of the texture transform.',
  },
  'materials.form.mapChannels': {
    title: 'UV Channels',
    body: 'Which geometry UV set each material map uses.',
  },
  'details.surface': {
    title: 'Selected Surface',
    body: 'Material and UV for the selected brush face.',
  },
  'world.play': {
    title: 'Play / Camera',
    body: 'Level Play controller, move speed, look, and camera settings.',
  },
  'world.song': {
    title: 'Song',
    body: 'Level song. Pick a Sounds clip for Play and the player, or No music for silence. Loop repeats the song.',
  },
  'world.level': {
    title: 'Level',
    body: 'Level mode and other level-wide authoring fields.',
  },
  'world.editor': {
    title: 'Editor',
    body: 'Editor-only World Settings that are not shipped as game look.',
  },
  'world.pp.effect': {
    title: 'Post-processing effect',
    body: 'One fullscreen effect in Post Processing. Turn it on and set its fields.',
  },
  'world.pp.category': {
    title: 'Post-processing group',
    body: 'A group of related post-processing effects.',
  },
  'details.asset.mesh.inspection': {
    title: 'Mesh Inspection',
    body: 'Inspect the selected mesh: counts, bounds, and related diagnostics.',
  },
  'details.asset.mesh.compression': {
    title: 'Compression',
    body: 'Mesh compression options for the selected mesh asset.',
  },
  'details.asset.mesh.simplify': {
    title: 'Simplify',
    body: 'Reduce triangle count on the selected mesh.',
  },
  'details.asset.mesh.lod': {
    title: 'Auto LOD',
    body: 'Generate automatic LODs for the selected mesh.',
  },
  'details.asset.mesh.pivot': {
    title: 'Placement Pivot',
    body: 'Placement pivot for the selected mesh asset.',
  },
  'details.asset.mesh.export': {
    title: 'Export',
    body: 'Export the selected mesh.',
  },
  'details.openings': {
    title: 'Openings',
    body: 'Doors, windows, and arches cut into the selected wall.',
  },
  'details.particleEmitter': {
    title: 'Particle Emitter',
    body: 'Particle system bound to this emitter actor.',
  },
  'details.staticMesh': {
    title: 'Static Mesh',
    body: 'Mesh asset, materials, collision, LOD, and rendering for this static mesh actor.',
  },
  'details.staticMesh.collision': {
    title: 'Collision',
    body: 'Collision mode and related collider fields for this static mesh.',
  },
  'details.staticMesh.materials': {
    title: 'Materials',
    body: 'Material slots on this static mesh.',
  },
  'details.staticMesh.lod': {
    title: 'LOD',
    body: 'Level-of-detail meshes for this static mesh.',
  },
  'details.staticMesh.rendering': {
    title: 'Rendering',
    body: 'Shadow and rendering flags for this static mesh.',
  },
  'details.primitiveMesh.size': {
    title: 'Size',
    body: 'Width, height, and depth of this primitive mesh.',
  },
  'details.primitiveMesh.radius': {
    title: 'Radius / length',
    body: 'Radius and length for sphere, cylinder, cone, and similar primitives.',
  },
  'details.primitiveMesh.procedural': {
    title: 'Procedural',
    body: 'Procedural primitive options such as text or extrusion.',
  },
  'details.primitiveMesh.collision': {
    title: 'Collision / shadows',
    body: 'Collision and shadow flags for this primitive mesh.',
  },
  'details.spawn': {
    title: 'Player Spawn',
    body: 'Player spawn transform and optional character override.',
  },
  'details.actor': {
    title: 'Actor',
    body: 'Name, id, Duplicate, Delete, and the component chips for the selected actor.',
  },
  'details.hierarchy': {
    title: 'Hierarchy',
    body: 'Parent, visibility, lock, and authoring layer for the selected actor.',
  },
  'details.prefab': {
    title: 'Prefab',
    body: 'Prefab source, overrides, and apply / unpack actions for the selected instance.',
  },
  'details.transform': {
    title: 'Transform',
    body: 'Location, rotation, and scale of the selected actor. 100 editor units = 1 meter.',
  },
  'details.brush': {
    title: 'Brush',
    body: 'Brush operation, size, and construction fields for the selected brush.',
  },
  'details.convexBrush': {
    title: 'Convex Brush',
    body: 'Convex brush geometry fields for the selected convex solid.',
  },
  'elevenlabs.advanced': {
    title: 'Advanced',
    body: 'Advanced ElevenLabs generation fields.',
  },
  'videoEditor.inspector.sequence': {
    title: 'Sequence',
    body: 'Name, frame size, and read-only frame rate and track counts for the open Movie Works sequence.',
  },
  'videoEditor.inspector.clip': {
    title: 'Clip',
    body: 'Name, timing, speed, volume, opacity, and fades for the selected Movie Works clip.',
  },
  'videoEditor.inspector.transition': {
    title: 'Transition',
    body: 'Cross Dissolve or Dip to Black on the cut in front of the selected video clip.',
  },
  'lineProducer.section.asset': {
    title: 'Asset',
    body: 'Preview, current and proposed name and folder, and the content lock for the inspected asset.',
  },
  'lineProducer.section.review': {
    title: 'Review',
    body: 'Where the proposal came from, whether it needs review, and any conflict.',
  },
  'lineProducer.section.details': {
    title: 'Details',
    body: 'Read-only asset id, filename, type, tags, and import or generation details.',
  },
  'lineProducer.section.proposals': {
    title: 'Proposals',
    body: 'Generate proposed names and folders from the project rules. Replace manual edits also applies to AI suggestions.',
  },
  'lineProducer.section.ai': {
    title: 'AI Suggestions',
    body: 'Ask the chat model for names based on asset metadata.',
  },
  'lineProducer.section.visual': {
    title: 'Visual Identification',
    body: 'Ask a vision model to identify assets from their previews.',
  },
  'lineProducer.section.locks': {
    title: 'Content Locks',
    body: 'Lock or unlock every asset in Project Content or Engine Content.',
  },
};

/** Dynamic Collapsible storageKeys that share one help entry. */
export function collapsibleHelpFallback(id) {
  if (!id) return null;
  if (id.startsWith('lensflareEditor.el.')) return COLLAPSIBLE_HELP['lensflareEditor.element'] || null;
  if (id.startsWith('world.pp.cat.')) return COLLAPSIBLE_HELP['world.pp.category'] || null;
  if (id.startsWith('world.pp.')) return COLLAPSIBLE_HELP['world.pp.effect'] || null;
  if (id.startsWith('aiAuthoring.')) return COLLAPSIBLE_HELP['aiAuthoring.section'] || null;
  return null;
}
