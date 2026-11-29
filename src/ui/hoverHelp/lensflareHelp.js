/** Hover-help for AI / Project Art / Lensflare workspaces and Details library load. */

export const LENSFLARE_HELP = {
  'workspace.projectArt': {
    title: 'Project Art',
    body: 'Bridge-style library for concept and reference art: folders, collections, tags, favorites, External Drive libraries, and the Generation References tray. Send images or regions to the AI Assets workspace — this workspace does not run OpenArt or Meshy jobs.',
    tips: 'Use as Reference pins to the tray across workspace switches. Send to Generation / Send Region opens AI Assets with the handoff already staged.',
  },
  'workspace.ai': {
    title: 'AI Assets',
    body: 'Asset Generation workspace: OpenArt images/textures and Meshy Image-to-3D / Auto-rig. Estimate cost, approve spend, then import or save results. Concept browsing lives in the Project Art workspace.',
    tips: 'OpenArt and Meshy both use their official CLIs with browser sign-in. Both require explicit spend approval. After Image-to-3D, Auto-rig creates a skinned mesh for Characters.',
  },
  'workspace.lensflare': {
    title: 'Lensflare',
    body: 'Author named lensflare stacks as Content Browser assets (Lensflares/). Texture Editor–style layout: live preview on the left, Identity / Elements / Apply on the right. Edit shape, color, size, distance, opacity, and falloff per element; Save; Apply to selected lights. Level Details → Lensflare → Load preset… loads a library asset onto the selection.',
    tips: 'Opacity is brightness for that sprite. Falloff controls how hard Distance dims it (0 = flat, default ~0.7 matches the old curve). Library assets bake elements onto the light so Play stays self-contained.',
  },
  'details.light.lensflareLibrary': {
    title: 'Load lensflare preset',
    body: 'Apply a named Lensflares/ Content Browser asset onto this light (bakes elements + enables lensflare). Edit stacks in the Lensflare workspace.',
  },
};
