/** Hover-help for Particle Editor controls (panel chrome stays quiet). */

export const PARTICLE_HELP = {
  'menu.openParticleEditor': {
    title: 'Particle Editor',
    body: 'Opens the floating Particle Editor (Level dock). Author particle system assets under Particles/ with a live preview. Place emitters from Environment → Particle Emitter, or drag a Particles thumbnail into the viewport.',
    tips: 'Also available from the top-bar Particles button and by clicking a particle asset in the Asset Viewer.',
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
  'particle.maxParticles': {
    title: 'Max particles',
    body: 'Hard cap on how many particles can be alive at once in the preview simulation.',
  },
  'particle.emissionRate': {
    title: 'Emission rate',
    body: 'Particles spawned per second while the emitter is active. Set Duration to 0 to loop continuously.',
  },
  'particle.duration': {
    title: 'Duration',
    body: 'How long emission runs in seconds. 0 means looping (emit forever). After a finite duration the sim restarts once particles die out.',
  },
  'particle.burstCount': {
    title: 'Burst count',
    body: 'Extra particles spawned once at the start of each emission cycle, in addition to the continuous rate.',
  },
  'particle.lifetime': {
    title: 'Lifetime',
    body: 'Base lifetime of each particle in seconds before it despawns.',
  },
  'particle.lifetimeRandom': {
    title: 'Lifetime random',
    body: '0–1 spread around Lifetime. Higher values make some particles die sooner or later.',
  },
  'particle.startSize': {
    title: 'Start size',
    body: 'Particle size at birth (preview world units).',
  },
  'particle.endSize': {
    title: 'End size',
    body: 'Particle size at death. Interpolates over lifetime.',
  },
  'particle.startColor': {
    title: 'Start color',
    body: 'RGB color at birth. Interpolates toward End color over lifetime.',
  },
  'particle.endColor': {
    title: 'End color',
    body: 'RGB color at death.',
  },
  'particle.startOpacity': {
    title: 'Start opacity',
    body: 'Alpha at birth (0–1).',
  },
  'particle.endOpacity': {
    title: 'End opacity',
    body: 'Alpha at death (0–1). Often 0 for soft fade-out.',
  },
  'particle.speed': {
    title: 'Speed',
    body: 'Initial launch speed along the emission cone.',
  },
  'particle.speedRandom': {
    title: 'Speed random',
    body: '0–1 variation around Speed.',
  },
  'particle.spread': {
    title: 'Spread',
    body: 'Cone angle in degrees from the up axis. 0 is a thin jet; 180 fills a hemisphere-ish spray.',
  },
  'particle.gravity': {
    title: 'Gravity',
    body: 'Constant Y acceleration applied each frame (negative falls down).',
  },
  'particle.drag': {
    title: 'Drag',
    body: 'Velocity damping. Higher values slow particles more quickly.',
  },
  'particle.blending': {
    title: 'Blending',
    body: 'How particles composite: Additive (fire/glow), Normal (alpha), or Multiply.',
  },
  'particle.texture': {
    title: 'Texture',
    body: 'Optional Content Browser texture for the particle sprite. Soft disc when empty.',
  },
  'particle.sizeAttenuation': {
    title: 'Size attenuation',
    body: 'When on, particles shrink with distance from the camera (perspective foreshortening).',
  },
  'particle.depthWrite': {
    title: 'Depth write',
    body: 'When on, particles write the depth buffer (can harden soft sprites). Off is usual for additive glow.',
  },
};
