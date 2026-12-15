/**
 * Phase 2H.1C — AI Assets provider catalog.
 * OpenArt (image), Meshy (Image-to-3D), ElevenLabs (sound). ComfyUI remains stubbed.
 * Wizards are guided multi-step flows that seed providers without spending.
 */

/** Virtual wizard ids — keep in sync with assetWizards.js. */
export const ENVIRONMENT_WIZARD_ID = 'wizard-environment';
export const PROP_WIZARD_ID = 'wizard-prop';
export const CHARACTER_WIZARD_ID = 'wizard-character';

export const AI_PROVIDER_CATEGORIES = [
  {
    id: 'wizards',
    label: 'Wizards',
    providers: [
      {
        id: ENVIRONMENT_WIZARD_ID,
        name: 'Room / Location',
        category: 'wizards',
        status: 'available',
        blurb: 'Full-environment concept → 3D → Level assemble (step spend; no auto-pay)',
      },
      {
        id: PROP_WIZARD_ID,
        name: 'Prop',
        category: 'wizards',
        status: 'available',
        blurb: 'Prop concept → 3D mesh (step spend; no auto-pay)',
      },
      {
        id: CHARACTER_WIZARD_ID,
        name: 'Character',
        category: 'wizards',
        status: 'available',
        blurb: 'Character concept → 3D mesh (step spend; no auto-pay)',
      },
    ],
  },
  {
    id: 'image',
    label: 'Image Generation',
    providers: [
      {
        id: 'openart',
        name: 'OpenArt',
        category: 'image',
        status: 'available',
        blurb: 'Texture and image generation via the OpenArt CLI',
      },
      {
        id: 'comfyui',
        name: 'ComfyUI',
        category: 'image',
        status: 'coming_soon',
        blurb: 'Local ComfyUI workflows — coming soon',
      },
    ],
  },
  {
    id: 'mesh',
    label: '3D Generation',
    providers: [
      {
        id: 'meshy',
        name: 'Meshy',
        category: 'mesh',
        status: 'available',
        blurb: 'Image-to-3D via the Meshy CLI (Smart Topology + PBR)',
      },
      {
        id: 'tripo',
        name: 'Tripo',
        category: 'mesh',
        status: 'available',
        blurb: 'Text, image, and mesh tools via the Tripo CLI (API credits)',
      },
      {
        id: 'tripo-studio',
        name: 'Tripo Studio',
        category: 'mesh',
        status: 'available',
        blurb: 'Image/text to 3D via Tripo Studio MCP (Studio subscription credits)',
      },
    ],
  },
  {
    id: 'sound',
    label: 'Sound Generation',
    providers: [
      {
        id: 'elevenlabs',
        name: 'ElevenLabs',
        category: 'sound',
        status: 'available',
        blurb: 'Speech, music, and sound effects via the ElevenLabs CLI',
      },
    ],
  },
];

export const AI_PROVIDERS = AI_PROVIDER_CATEGORIES.flatMap((c) => c.providers);

export function getAiProvider(id) {
  return AI_PROVIDERS.find((p) => p.id === id) || null;
}

export const DEFAULT_AI_PROVIDER_ID = 'openart';
