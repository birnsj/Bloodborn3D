/** Hover-help for Particle Editor controls (panel chrome stays quiet). */

export const PARTICLE_HELP = {
  'menu.openParticleEditor': {
    title: 'Visual FX',
    body: 'Opens the floating Visual FX window (Level dock). Author multi-emitter particle system assets under Particles/ with a live preview. Place emitters from Environment → Particle Emitter, or drag a Particles thumbnail into the viewport.',
    tips: 'Also available from the top-bar Visual FX button and by double-clicking a particle asset in the Asset Viewer. Sample library lives under Project Content → Particles categories.',
  },
  'toolbar.particleEmitter': {
    title: 'Particle Emitter',
    body: 'Places a Particle Emitter actor in the level. Bind a Particles/ asset in Details, or drag a particle thumbnail from the Asset Viewer to place one already bound. Plays in editor Play and player.html.',
  },
  'details.particleEmitter.asset': {
    title: 'Particle system',
    body: 'Content Browser particle asset this emitter plays. Empty uses a built-in default spray until you assign one.',
  },

  'particle.name': {
    title: 'Name',
    body: 'Display name in the Content Browser. Does not change the stable asset id.',
  },
  'particle.category': {
    title: 'Category',
    body: 'Optional library category (Fire, Magic, …). Used for organization and AI few-shot examples.',
  },
  'particle.description': {
    title: 'Description',
    body: 'Short author note. Shown in Find References context and used as AI sample metadata.',
  },
  'particle.seed': {
    title: 'Seed',
    body: 'Reproducible random seed for this effect. Same seed + same settings give the same spray.',
  },
  'particle.emitterList': {
    title: 'Emitters',
    body: 'Each row is one layer. It shows the name, whether the layer is on, and Spray or Flipbook. Click a row to edit that emitter. Add, Duplicate, and Remove sit under the list.',
  },
  'particle.emitterName': {
    title: 'Emitter name',
    body: 'Label for this layer inside the effect.',
  },
  'particle.emitterEnabled': {
    title: 'Enabled',
    body: 'Disabled emitters are kept on the asset but do not simulate or draw.',
  },
  'particle.maxParticles': {
    title: 'Max particles',
    body: 'Hard cap on how many particles this emitter can keep alive. Quality presets may clamp the total further at runtime.',
  },
  'particle.emissionRate': {
    title: 'Emission rate',
    body: 'Particles spawned per second while the emitter is active. Set Duration to 0 to loop continuously.',
  },
  'particle.duration': {
    title: 'Duration',
    body: 'How long emission runs in seconds. 0 means looping (emit forever).',
  },
  'particle.burstCount': {
    title: 'Burst count',
    body: 'Extra particles spawned on each burst. With Burst interval 0, fires once at the start.',
  },
  'particle.burstInterval': {
    title: 'Burst interval',
    body: 'Seconds between repeating bursts. 0 = single burst at start only.',
  },
  'particle.shape': {
    title: 'Shape',
    body: 'Spawn volume: point, cone, sphere, box, or disc.',
  },
  'particle.direction': {
    title: 'Direction',
    body: 'Main emission axis: Float in place (gentle drift), Up, Down, Forward, Back, Left, or Right. Stored as a vector on the emitter.',
  },
  'particle.shapeRadius': {
    title: 'Shape radius',
    body: 'Radius for sphere and disc shapes (editor units / 100 = meters).',
  },
  'particle.spread': {
    title: 'Spread',
    body: 'Cone angle in degrees around the emission direction.',
  },
  'particle.speedMin': {
    title: 'Speed min',
    body: 'Lowest initial launch speed for a particle.',
  },
  'particle.speedMax': {
    title: 'Speed max',
    body: 'Highest initial launch speed for a particle.',
  },
  'particle.lifetimeMin': {
    title: 'Lifetime min',
    body: 'Shortest particle lifetime in seconds.',
  },
  'particle.lifetimeMax': {
    title: 'Lifetime max',
    body: 'Longest particle lifetime in seconds.',
  },
  'particle.gravity': {
    title: 'Gravity',
    body: 'Constant Y acceleration (negative falls down).',
  },
  'particle.drag': {
    title: 'Drag',
    body: 'Velocity damping. Higher values slow particles more quickly.',
  },
  'particle.turbulence': {
    title: 'Turbulence',
    body: 'Periodic noise force strength. Adds swirl without changing the base gravity.',
  },
  'particle.angularVelocity': {
    title: 'Angular velocity',
    body: 'Min/max spin rate for the particle sprite (radians per second).',
  },
  'particle.simulationSpace': {
    title: 'Simulation space',
    body: 'Local follows the actor. World keeps particles in world space after spawn (good for trails and weather).',
  },
  'particle.blending': {
    title: 'Blending',
    body: 'How particles composite: Additive (fire/glow), Normal (alpha), or Multiply.',
  },
  'particle.texture': {
    title: 'Texture',
    body: 'Optional Content Browser texture, grouped into particle sprites, sprite sheets and other textures. Soft disc when empty. Picking a sprite sheet copies its grid into the flipbook below; one emitter uses one texture, so mix sheets and single images with separate emitters.',
  },
  'particle.flipbook': {
    title: 'Flipbook',
    body: 'Sheet grid (columns × rows) and playback speed in frames per second (0 = hold one frame). Changing the grid plays every cell again from the first. Single-image textures stay 1 × 1.',
  },
  'particle.flipbookFrames': {
    title: 'Frames / first frame',
    body: 'How many frames to play, and which frame each particle starts on (numbered like Edit Image\'s sprite sheet grid). With fps 0, the first frame is the one every particle shows — pick a still from a stills sheet this way.',
  },
  'particle.flipbookLoop': {
    title: 'Loop flipbook',
    body: 'When on, the frames repeat for as long as the particle lives. When off, the last frame holds.',
  },
  'particle.useTextureGrid': {
    title: 'Use texture grid',
    body: 'Copy the sprite sheet grid saved on this texture (Edit Image → Sprite Sheet) into the flipbook again, replacing your hand edits.',
  },
  'particle.sizeRange': {
    title: 'Size range',
    body: 'Random size at birth between min and max, then scaled by Size over life.',
  },
  'particle.sizeOverLife': {
    title: 'Size over life',
    body: 'Piecewise keys (t 0–1 → multiplier). Scales the birth size across the particle lifetime.',
  },
  'particle.colorOverLife': {
    title: 'Color over life',
    body: 'Piecewise color keys across lifetime.',
  },
  'particle.opacityOverLife': {
    title: 'Opacity over life',
    body: 'Piecewise alpha keys across lifetime.',
  },
  'particle.velocityOverLife': {
    title: 'Velocity over life',
    body: 'Multiplies velocity over lifetime (1 = unchanged).',
  },
  'particle.fxPromptPreset': {
    title: 'Emitters',
    body: 'Fills the Random generate Hint and the OpenArt Prompt from a categorized effect. The OpenArt prompt asks for a lot of still variations of that sprite on one sheet, with each cell a different still of the same sprite. Cluster effects such as Floating Embers ask for one small particle still. Sets Random generate Emitter and OpenArt Emitter. Choosing Emitters clears the Flipbook dropdown.',
  },
  'particle.fxFlipbookPreset': {
    title: 'Flipbook',
    body: 'Fills the Random generate Hint and the OpenArt Prompt from a categorized effect. The OpenArt prompt asks for one continuous game particle animation of that effect. Cluster effects such as Floating Embers ask for drifting particles with no flame body. Shared Chaos motion is not flame-specific. Sets Random generate Flipbook, OpenArt Flipbook, and the Flipbook Loop boxes. Choosing Flipbook clears the Emitters dropdown. Flipbook Loop wording follows the OpenArt Flipbook Loop box if you change it before editing the text.',
  },
  'particle.aiPrompt': {
    title: 'Random generate hint',
    body: 'Optional style hint for offline Random generate. Texture names, sample-style words, colours, and look words steer the roll. Leave blank for a fully random effect. The Emitters and Flipbook dropdowns fill this box. OpenArt uses its own Prompt box. Separate from AI Authoring.',
  },
  'particle.openArtPrompt': {
    title: 'OpenArt prompt',
    body: 'Required description of the particle art OpenArt should draw. Emitter fills the page with many still variations of that sprite. Flipbook makes one continuous animation sheet. OpenArt is asked for a transparent background, and imported sheets have the plate knocked out to transparency. Greyscale and Style add language to this prompt. This prompt is not used by Random generate or AI Authoring. A Refine prompt, when filled, is used instead of this box.',
  },
  'particle.openArtRefinePrompt': {
    title: 'OpenArt refine prompt',
    body: 'Describe what to change on the current OpenArt sheet. Estimate uploads that sheet and asks OpenArt to keep the same subject, grid, and layout. Leave this box empty to generate a new sheet from the Prompt. Does not spend until OpenArt Generate after spend confirm.',
  },
  'particle.openArtChaos': {
    title: 'Chaos',
    body: 'How wild the next OpenArt generate or refine should be, from 0 to 200. Low keeps neighboring frames or stills close. 120 asks for sharp silhouette changes. 200 asks for a wilder change, with the outline breaking and reforming. The default is 200. This changes the OpenArt prompt only. Estimate again after moving it.',
  },
  'particle.openArtSize': {
    title: 'Size',
    body: 'How large the effect is drawn inside each OpenArt cell. Low leaves a large empty margin. High fills most of the cell. This changes the OpenArt prompt only. Estimate again after moving it.',
  },
  'particle.openArtBlackAndWhite': {
    title: 'Greyscale',
    body: 'On: OpenArt is asked to draw greyscale white and grey art with no colour. Off: OpenArt may use colour. This changes the OpenArt prompt only.',
  },
  'particle.openArtStyle': {
    title: 'Style',
    body: 'Art look for the next OpenArt generate or refine. Game VFX keeps the current look. Pixel art, Realistic, Painted / illustrated, and Cartoon / stylized add that look to the OpenArt prompt. Changing Style rewrites an unedited preset prompt. Random generate is unchanged. Estimate again after changing Style.',
  },
  'particle.aiEmitter': {
    title: 'Emitter',
    body: 'When checked, Random Generate includes spray emitters. OpenArt Generate uses Emitter or Flipbook, not both. Emitter fills a stills sheet of random sprite variations. OpenArt has no Emitter Loop box.',
  },
  'particle.aiEmitterLoop': {
    title: 'Emitter loop',
    body: 'On: Random generate spray emitters run continuously. Off: they fire one burst and stop. OpenArt has no Emitter Loop box.',
  },
  'particle.aiEmitterColor': {
    title: 'Emitter colour',
    body: 'Slide through the colour palette for spray emitters. The bar stays grey while Random is on. Moving the slider turns Random off. The hint does not need a colour word.',
  },
  'particle.aiEmitterColorRandom': {
    title: 'Emitter colour random',
    body: 'On: spray colour comes from the hint, or from the family palette when the hint has no colour. The colour bar stays grey. Off: spray emitters use the palette slider.',
  },
  'particle.openArtEmitterColor': {
    title: 'OpenArt emitter colour',
    body: 'Optional tint after OpenArt draws the sprite. The bar stays grey while Keep colours is on. Sliding the bar turns Keep colours off and tints the emitter. This does not change the OpenArt prompt.',
  },
  'particle.openArtEmitterKeepColor': {
    title: 'Keep emitter colours',
    body: 'On: keep the colours OpenArt painted. The colour bar stays grey. Off: tint the spray with the palette after generate.',
  },
  'particle.aiFlipbook': {
    title: 'Flipbook',
    body: 'When checked, Random Generate adds stationary sprite-sheet emitters from the shipped sheets. OpenArt Generate uses Flipbook or Emitter, not both. Flipbook draws a sheet using Flipbook cols / rows / fps (default 8×8 at 12 fps, like Fire Ball 01). Speed, gravity, and spread stay at zero so the flipbook stays in place.',
  },
  'particle.aiFlipbookLoop': {
    title: 'Flipbook loop',
    body: 'On: the sheet repeats. Off: it plays through once and holds the last frame.',
  },
  'particle.aiFlipbookColor': {
    title: 'Flipbook colour',
    body: 'Slide through the colour palette for flipbook emitters. The bar stays grey while Random is on. Moving the slider turns Random off. The hint does not need a colour word.',
  },
  'particle.aiFlipbookColorRandom': {
    title: 'Flipbook colour random',
    body: 'On: flipbook colour comes from the hint, or from the family palette when the hint has no colour. The colour bar stays grey. Off: flipbook emitters use the palette slider.',
  },
  'particle.openArtFlipbookColor': {
    title: 'OpenArt flipbook colour',
    body: 'Optional tint after OpenArt draws the sheet. The bar stays grey while Keep colours is on. Sliding the bar turns Keep colours off and tints the flipbook. This does not change the OpenArt prompt.',
  },
  'particle.openArtFlipbookKeepColor': {
    title: 'Keep flipbook colours',
    body: 'On: keep the colours OpenArt painted on the sheet. The colour bar stays grey. Off: tint the flipbook with the palette after generate.',
  },
  'particle.openArtFlipbookGrid': {
    title: 'OpenArt flipbook grid',
    body: 'Columns, rows, and playback fps for the next OpenArt flipbook at 1K. Set these before Estimate. Default is 8×8 at 12 fps. A larger image keeps that cell size and adds cells. fps stays the playback rate.',
  },
  'particle.openArtDisplayControls': {
    title: 'Display controls',
    body: 'Off: the preview sheet shows the picture without the grid, pan, or zoom. On: the grid, gold numbers, left-drag pan, and mouse-wheel zoom are available. Starts off.',
  },
  'particle.openArtFlipbookTemplate': {
    title: 'OpenArt flipbook template',
    body: 'Sits under OpenArt Generate. Shows the grid, used cell count, and pixel size for the next OpenArt flipbook on a transparency checkerboard. After generate, this box shows the generated flipbook sheet, and an animation preview under it plays the frames. Display controls starts off: the generated sheet shows the picture without the grid, pan, or zoom. Turn Display controls on for the grid, gold numbers, left-drag pan, and mouse-wheel zoom. With no generated sheet, the empty numbered grid stays visible. Cols / rows / fps are the 1K sheet. A larger image adds cells and keeps that cell size; extra cells stay empty. Default 8×8 at 1:1 1K is 64 cells on 1024×1024 with 128×128 cells. 2K is 16×16 with 64 used cells, still 128×128 cells. If OpenArt returns a 1K picture for that 2K request, playback uses the 8×8 grid so each frame is a whole cell. OpenArt is asked to draw that sheet on a transparent background.',
  },
  'particle.openArtEmitterTemplate': {
    title: 'OpenArt sprite sheet template',
    body: 'Sits under OpenArt Generate. Shows the grid, stills count, and pixel size for the next OpenArt Emitter stills sheet on a transparency checkerboard. After generate, this box shows the generated stills sheet. Display controls starts off: the generated sheet shows the picture without the grid, pan, or zoom. Turn Display controls on for the grid, gold numbers, left-drag pan, and mouse-wheel zoom. With no generated sheet, the empty numbered grid stays visible. Default 4×4 at 1:1 1K is 16 stills on 1024×1024 with 256×256 cells. A larger image adds stills and keeps that cell size; every cell is used. OpenArt is asked to draw that sheet on a transparent background.',
  },
  'particle.aiGenerate': {
    title: 'Random Generate',
    body: 'Build an effect from the Emitter and Flipbook checkboxes. Emitter adds spray layers. Flipbook adds stationary sheets with random colour, a size range, and a random grow or shrink over life. Offline — no model, no spend. Undoable. OpenArt Generate is a separate paid path. For LLM authoring use the AI Authoring section.',
  },
  'particle.openArtModel': {
    title: 'OpenArt model',
    body: 'Text-to-image model for OpenArt particle art. Changing the model reloads the aspect and resolution choices that model offers. Default is nano-banana-2.',
  },
  'particle.openArtAspect': {
    title: 'OpenArt aspect ratio',
    body: 'Picture aspect for the Emitter stills sheet or Flipbook sheet. Default 1:1.',
  },
  'particle.openArtResolution': {
    title: 'OpenArt resolution',
    body: 'Picture resolution for the Emitter stills sheet or Flipbook sheet. Default 1K. Changing this updates the sheet size and cell count. Some models list 1k / 2k / 4k.',
  },
  'particle.openArtEstimate': {
    title: 'Estimate',
    body: 'Ask OpenArt for the credit cost of the one planned image. Emitter or Flipbook, not both. A filled Refine prompt estimates an image-to-image edit of the current sheet. Does not spend.',
  },
  'particle.openArtGenerate': {
    title: 'OpenArt Generate',
    body: 'Paid. Requires a prompt or a refine prompt, a current estimate, and spend confirm. A progress bar under the button shows estimate, generate, download, and import. Imports textures without creating a material, writes the stills or flipbook sheet record, and applies the particle to this draft. Visual FX keeps that last generate after reload. Does not save. No automatic retries.',
  },
  'particle.aiRandomRefine': {
    title: 'Random generate Refine',
    body: 'Keep the current particle and apply the Hint to it. Colour, size, speed, direction, density, and named sprites change the open effect. An empty Hint lightly varies size, speed, and life. Textures and Loop stay unless the Hint names a sprite. Offline. Undoable. Re-roll still replaces the whole effect.',
  },
  'particle.aiRefine': {
    title: 'Re-roll',
    body: 'Replace the current draft with another random effect (keeps the same asset id). Uses the Emitter and Flipbook checkboxes the same way Generate does. Offline. Undoable.',
  },
  'particles.previewPivot': {
    title: 'Preview Pivot',
    body: 'Shows the effect origin in this preview: RGB axes and a gold mark at the point the effect is placed. Preview only — it is not saved with the effect.',
  },
  'particles.previewFog': {
    title: 'Preview Fog',
    body: 'Applies the current level’s World → Fog settings in this Particle preview (same idea as the Level viewport Fog chip). Off clears preview fog only — does not change World Settings.',
  },
  'particles.previewPp': {
    title: 'Preview PP',
    body: 'Applies the current level’s World → Post Processing stack in this Particle preview (same idea as the Level viewport PP chip). Tone mapping / exposure still follow World → Renderer. Off skips the composer for this preview only.',
  },

  // Legacy V1 keys (still referenced by older docs / accidental ids)
  'particle.lifetime': {
    title: 'Lifetime',
    body: 'Use Lifetime min / max on the selected emitter.',
  },
  'particle.lifetimeRandom': {
    title: 'Lifetime random',
    body: 'Replaced by Lifetime min / max ranges in Particle Editor V2.',
  },
  'particle.startSize': {
    title: 'Start size',
    body: 'Use Size min / max and Size over life on the selected emitter.',
  },
  'particle.endSize': {
    title: 'End size',
    body: 'Use Size over life keys on the selected emitter.',
  },
  'particle.startColor': {
    title: 'Start color',
    body: 'Use Color over life keys on the selected emitter.',
  },
  'particle.endColor': {
    title: 'End color',
    body: 'Use Color over life keys on the selected emitter.',
  },
  'particle.startOpacity': {
    title: 'Start opacity',
    body: 'Use Opacity over life keys on the selected emitter.',
  },
  'particle.endOpacity': {
    title: 'End opacity',
    body: 'Use Opacity over life keys on the selected emitter.',
  },
  'particle.speed': {
    title: 'Speed',
    body: 'Use Speed min / max on the selected emitter.',
  },
  'particle.speedRandom': {
    title: 'Speed random',
    body: 'Replaced by Speed min / max ranges in Particle Editor V2.',
  },
  'particle.sizeAttenuation': {
    title: 'Size attenuation',
    body: 'When on, particles shrink with distance from the camera.',
  },
  'particle.depthWrite': {
    title: 'Depth write',
    body: 'When on, particles write the depth buffer. Off is usual for additive glow.',
  },
};
