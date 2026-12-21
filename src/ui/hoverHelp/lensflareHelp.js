/** Hover-help for AI / Project Art workspaces, Lensflare Editor, and light Details. */

export const LENSFLARE_HELP = {
  'workspace.projectArt': {
    title: 'Project Art',
    body: 'Bridge-style library for concept and reference art: folders, collections, tags, favorites, External Drive libraries, and the Generation References tray. Project Art is a fullscreen shell. Send images or regions to AI Assets — this workspace does not run OpenArt or Meshy jobs. Avatars, Motion Shop, Movie Works, and asset tool windows can float over it and dock beside it.',
    tips: 'Use as Reference pins to the tray across workspace switches. Send to Generation / Send Region opens AI Assets with the handoff already staged.',
  },
  'workspace.ai': {
    title: 'AI Assets',
    body: 'Asset Generation workspace: OpenArt images/textures, Meshy Image-to-3D / Auto-rig, Tripo / Tripo Studio, and ElevenLabs speech / music / sound effects. AI Assets is a fullscreen shell. OpenArt puts a Meshy-style Reference image stage at the top of Generation Settings (drop / Import / Select Region). Estimate cost, approve spend, then import or save results. Concept browsing lives in Project Art. Click AI Assets again if Image Editor or another tool tab is covering Generation Settings. Avatars, Motion Shop, Movie Works, and asset tool windows can float over this shell and dock beside it.',
    tips: 'OpenArt, Meshy, Tripo, and ElevenLabs use their official CLIs with browser sign-in. All require explicit spend approval. ElevenLabs imports go to Sounds/. After Image-to-3D, Auto-rig creates a skinned mesh for Avatars. Meshy/Tripo Import and Discard live on the Results bar only (no greyed RMB on the 3D preview).',
  },
  'workspace.skybox': {
    title: 'Sky Works',
    body: 'Author Skybox objects stored under Skyboxes/ in the Content Browser: an optional HDR or sky-image texture, a fallback color, rotation, exposure, lights, and an optional sky scene (distant content drawn behind the level). Opens as a floating tool window (same as Materials / Visual FX), not a full top-bar workspace. The Sky Box pickers on every 3D preview list these assets.',
    tips: 'Use Level → Open Sky Works or double-click a Skybox (globe tile) in the Asset Viewer. Drag a Skybox or sky-image texture onto the Preview display to set the draft look; drag a mesh or prefab onto Preview to place it in the sky scene (Create/Edit starts if needed). Create / Edit sky scene uses the Level Viewport, Outliner, and Details; Done editing restores the level. While editing a sky scene, drop a Skybox onto the Level viewport to set that scene’s World Settings sky (no Skybox actor).',
  },
  'workspace.lensflare': {
    title: 'Light Works',
    body: 'Author named lensflare stacks as Content Browser assets under Lensflares/. Texture Editor–style: live preview left; Library, Identity, Elements, and Apply on the right. Opens as a floating tool window (same as Materials / Skybox), not a full top-bar workspace. Save the asset, then Apply to selected lights or drag it onto a light in the Level viewport. Details → Light → Lensflare can Load preset… from the same library. Soft presets bake white RGB + alpha discs; at play time flares do not draw through walls.',
    tips: 'Use Level → Open Light Works or double-click a Lensflare tile in the Asset Viewer. Play uses baked elements on the light (no live library resolve). Orthographic panes hide flares; the Flare viewport chip toggles preview per pane. Wall blocking uses a camera→light ray (soft sprites do not depth-test).',
  },

  'lensflare.library.select': {
    title: 'Lensflare library',
    body: 'Pick which Lensflares/ asset you are editing. Create New or Duplicate to branch a stack without changing the original until Save.',
  },
  'lensflare.library.new': {
    title: 'New lensflare',
    body: 'Creates a new Lensflares/ asset seeded with the Soft element stack and selects it for editing.',
  },
  'lensflare.library.duplicate': {
    title: 'Duplicate lensflare',
    body: 'Copies the current asset (elements, spread, name) into a new Lensflares/ entry and opens that draft.',
  },

  'lensflare.identity.name': {
    title: 'Lensflare name',
    body: 'Display name in the Content Browser and in Details → Load preset…. Does not change the stable asset id.',
  },
  'lensflare.identity.spread': {
    title: 'Spread',
    body: 'Scales how far secondary sprites sit along the light→camera axis (0–3). 1 keeps authored Distance; higher values push ghosts farther out (clamped to 0–1 on the axis). Saved on the asset and baked onto lights as lensflareSpread.',
    tips: 'Drag the number sideways, or click it to type a value. Also editable per light under Details → Light → Lensflare → Spread after Apply / Load preset….',
  },
  'lensflare.identity.save': {
    title: 'Save lensflare',
    body: 'Writes the draft name, spread, and elements to the Lensflares/ asset. Dirty status clears after a successful save.',
  },
  'lensflare.identity.saveAs': {
    title: 'Save lensflare as',
    body: 'Saves the draft, unsaved edits included, as a new Lensflares/ asset under a name you choose and opens it. The original keeps its last saved version.',
  },
  'lensflare.identity.cancel': {
    title: 'Cancel lensflare edits',
    body: 'Discards unsaved draft changes and reloads the last saved asset definition.',
  },

  'lensflare.element.enable': {
    title: 'Element enabled',
    body: 'When off, the sprite stays in the asset but is skipped in the preview and at Play. Use this to try stacks without deleting rows.',
  },
  'lensflare.element.shape': {
    title: 'Shape / texture',
    body: 'Sprite for this element. Lists textures tagged lensflare (seed shapes plus anything you Generate… or Import). Changing shape syncs Generate shape when the texture maps to a procedural recipe.',
  },
  'lensflare.element.generateShape': {
    title: 'Generate shape',
    body: 'Procedural recipe used by Generate… (main, hex, ring, streak, stars, sci-fi sparks, …). The thumbnail next to Smooth previews shape + blur before you bake a PNG.',
  },
  'lensflare.element.smooth': {
    title: 'Smooth',
    body: 'Blur amount (0–1) applied when baking a Generate… texture. Updates the live thumbnail; click Generate… to import the softened PNG and assign it to this element.',
    tips: 'Drag the number sideways, or click it to type. Higher Smooth softens rays and rings; 0 keeps the recipe sharp.',
  },
  'lensflare.element.generate': {
    title: 'Generate…',
    body: 'Bakes the selected Generate shape + Smooth into a PNG, imports it as a lensflare-tagged texture, and assigns it to this element.',
  },
  'lensflare.element.import': {
    title: 'Import new…',
    body: 'Import a PNG/JPEG/WebP (or similar) into Textures with the lensflare tag and assign it to this element.',
  },
  'lensflare.element.color': {
    title: 'Element color',
    body: 'Tint multiplied onto the sprite. Combined with Opacity for additive brightness in the flare stack.',
  },
  'lensflare.element.size': {
    title: 'Element size',
    body: 'Sprite size in pixels for the Three.js lensflare element (independent of world light range).',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'lensflare.element.distance': {
    title: 'Element distance',
    body: 'Position along the light→camera flare axis (0 = on the light, 1 = toward the far side). Spread multiplies this before clamp. Higher Distance also dims the sprite via Falloff.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'lensflare.element.opacity': {
    title: 'Element opacity',
    body: 'Brightness scale for this sprite (0–1), independent of color. Three.js lensflare has no true alpha — BloodBound applies this as a color scale with Falloff.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'lensflare.element.falloff': {
    title: 'Element falloff',
    body: 'How hard Distance dims this sprite: brightness × (1 − distance × falloff). 0 = no distance dim; 1 = black at distance 1. Default 0.7 ≈ 30% at the far end.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'lensflare.element.add': {
    title: 'Add element',
    body: 'Appends another sprite row to the stack (default soft hex-style entry).',
  },
  'lensflare.element.resetSoft': {
    title: 'Reset soft',
    body: 'Replaces all elements with the built-in Soft preset stack (gentle photographic ghosts).',
  },
  'lensflare.element.resetBright': {
    title: 'Reset bright',
    body: 'Replaces all elements with the built-in Bright preset stack (hotter core and stronger secondaries).',
  },

  'lensflare.apply': {
    title: 'Apply to selected lights',
    body: 'Bakes this asset’s elements, spread, and id onto lights selected in the Level Editor (enables lensflare). Undoable. Play uses the baked data — no live asset resolve required.',
    tips: 'You can also drag a Lensflares/ asset from Asset Viewer onto a light (or onto empty space with lights selected).',
  },
  'lensflare.apply.levelEditor': {
    title: 'Level Editor',
    body: 'Switch to the Level Editor workspace to select lights, then return here or use Details → Lensflare to finish applying.',
  },

  'details.light.lensflarePreset': {
    title: 'Built-in lensflare preset',
    body: 'Soft / Bright / none stacks baked onto this light. Choosing a built-in clears any library asset id. For named stacks, use Load preset… or the Lensflare Editor.',
  },
  'details.light.lensflareLibrary': {
    title: 'Load lensflare preset',
    body: 'Apply a named Lensflares/ Content Browser asset onto this light (bakes elements + spread and enables lensflare). Edit stacks in the Lensflare Editor (Level → Open Light Works).',
  },
  'details.light.lensflareSpread': {
    title: 'Lensflare spread',
    body: 'Per-light scale of element Distance along the flare axis (0–3). Comes from the asset on Apply / Load preset…; you can tweak it here without reopening the workspace.',
  },
};
