export const lensflareWorkspaceLesson = {
  id: 'lensflare-workspace',
  title: 'Lensflare Editor',
  summary:
    'Author Lensflares/ assets with Spread, Generate… + Smooth, opacity/falloff, Apply or drag onto lights, and Show → Flare.',
  order: 32,
  starterPath: 'tutorials/materials-shading.json',
  steps: [
    {
      id: 'intro',
      title: 'Open Lensflare',
      body: 'Open the Lensflare Editor from the top-bar Light Works button (after Sky Works) or by double-clicking a Lensflares/ asset in the Asset Viewer. Library lists named stacks; the left pane previews the stack; the right sidebar has Library, Identity, Elements, and Apply — same idea as the Texture Editor.',
      terms: [
        {
          term: 'Lensflare asset',
          def: 'A Content Browser asset under Lensflares/ whose elements bake onto lights for Play.',
        },
      ],
      highlight: ['workspace.lensflare', 'lensflare.library.select'],
      verify: { type: 'manualConfirm', label: 'I opened Lensflare' },
      explain: 'Help → Encyclopedia… → Lensflare asset covers the glossary entry. Hover Help on each control when Show Hover Help is on.',
    },
    {
      id: 'identity-spread',
      title: 'Name and Spread',
      body: 'Under Identity, rename the asset and scrub Spread (0–3). Spread scales how far secondary sprites sit along the light→camera axis. Save when the draft is dirty.',
      highlight: ['lensflare.identity.name', 'lensflare.identity.spread', 'lensflare.identity.save'],
      verify: { type: 'manualConfirm', label: 'I adjusted Spread' },
    },
    {
      id: 'elements-generate',
      title: 'Elements and Generate…',
      body: 'Open an Element. Toggle Enabled, pick Shape / texture, or choose a Generate shape and drag Smooth — the thumbnail updates live. Click Generate… to bake and assign a soft PNG, or Import new… for your own image. Scrub Opacity and Falloff for brightness vs distance dim.',
      terms: [
        { term: 'Opacity', def: 'Per-sprite brightness scale (color multiplier).' },
        { term: 'Falloff', def: 'How hard Distance dims the sprite (0 = flat, 1 = black at distance 1).' },
        { term: 'Smooth', def: 'Blur applied when baking Generate… textures.' },
      ],
      highlight: [
        'lensflare.element.shape',
        'lensflare.element.generateShape',
        'lensflare.element.smooth',
        'lensflare.element.generate',
        'lensflare.element.opacity',
        'lensflare.element.falloff',
      ],
      verify: { type: 'manualConfirm', label: 'I generated or edited an element' },
    },
    {
      id: 'apply-flare',
      title: 'Apply and Show Flare',
      body: 'Select a Point or Spot in Level Editor, return to the Lensflare float, and Apply to selected lights — or drag a Lensflares/ asset onto a light in the viewport. Open Show on the viewport chrome, then Flare, to toggle preview per pane. Orthographic panes hide flares; Play always shows authored ones.',
      highlight: [
        'lensflare.apply',
        'details.light.lensflare',
        'details.light.lensflareLibrary',
        'details.light.lensflareSpread',
        'viewport.show',
        'viewport.showLensflare',
      ],
      verify: { type: 'manualConfirm', label: 'Finish' },
      explain: 'Details → Light → Lensflare also has Built-in preset, Load preset…, and Spread after the Base Lensflare checkbox.',
    },
  ],
};
