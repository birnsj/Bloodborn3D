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
    body: 'An effect can layer several emitters. Select one to edit its shape, motion, curves and texture.',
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
  'particle.aiPrompt': {
    title: 'Random generate hint',
    body: 'Optional style hint. Texture names (smoke, sparks, stars, rain…), sample-style words, colours, and look words (big, slow, falling, dense, glow…) steer the roll. Multicolored or rainbow paints several hues. Emitter / Flipbook and Loop stay on the checkboxes. Leave blank for a fully random effect. Separate from AI Authoring (which needs a model).',
  },
  'particle.aiEmitter': {
    title: 'Emitter',
    body: 'When checked, Random Generate and Re-roll include the usual spray emitters. Uncheck it and check Flipbook to make a stationary flipbook effect on its own.',
  },
  'particle.aiEmitterLoop': {
    title: 'Emitter loop',
    body: 'On: spray emitters run continuously. Off: they fire one burst and stop.',
  },
  'particle.aiEmitterColor': {
    title: 'Emitter colour',
    body: 'Slide through the colour palette for spray emitters. Moving the slider turns Random off. The prompt does not need a colour word.',
  },
  'particle.aiEmitterColorRandom': {
    title: 'Emitter colour random',
    body: 'On: spray colour comes from the hint, or from the family palette when the hint has no colour. Off: spray emitters use the palette slider.',
  },
  'particle.aiFlipbook': {
    title: 'Flipbook',
    body: 'When checked, Random Generate and Re-roll add one or more stationary sprite-sheet emitters. Colour can vary. Each gets a size range and randomly grows or shrinks over life. Speed, gravity, and spread stay at zero so the flipbook stays in place.',
  },
  'particle.aiFlipbookLoop': {
    title: 'Flipbook loop',
    body: 'On: the sheet repeats. Off: it plays through once and holds the last frame.',
  },
  'particle.aiFlipbookColor': {
    title: 'Flipbook colour',
    body: 'Slide through the colour palette for flipbook emitters. Moving the slider turns Random off. The prompt does not need a colour word.',
  },
  'particle.aiFlipbookColorRandom': {
    title: 'Flipbook colour random',
    body: 'On: flipbook colour comes from the hint, or from the family palette when the hint has no colour. Off: flipbook emitters use the palette slider.',
  },
  'particle.aiGenerate': {
    title: 'Random Generate',
    body: 'Build an effect from the Emitter and Flipbook checkboxes. Emitter adds spray layers. Flipbook adds stationary sheets with random colour, a size range, and a random grow or shrink over life. Offline — no model, no spend. Undoable. For LLM authoring use the AI Authoring section.',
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
