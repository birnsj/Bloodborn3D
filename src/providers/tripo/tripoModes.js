/**
 * Tripo modes shown in the AI Assets Mode dropdown.
 * Engine-neutral: ids, labels, required inputs, and a list-price credit hint.
 * `credits: null` means the CLI plan is the source of truth and the UI must not invent a zero.
 */

export const TRIPO_MODES = [
  { id: 'text-to-model', label: 'Text to 3D', group: 'generation', result: 'mesh', needsPrompt: true, credits: 40 },
  { id: 'image-to-model', label: 'Image to 3D', group: 'generation', result: 'mesh', needsImage: true, credits: 40 },
  { id: 'multiview-to-model', label: 'Multiview to 3D', group: 'generation', result: 'mesh', needsImage: true, credits: 40 },
  { id: 'text-to-image', label: 'Text to image', group: 'generation', result: 'image', needsPrompt: true, credits: null },
  { id: 'image-to-image', label: 'Image to image', group: 'generation', result: 'image', needsImage: true, credits: null },
  { id: 'image-to-multiview', label: 'Image to multiview', group: 'generation', result: 'image', needsImage: true, credits: null },
  { id: 'edit-multiview', label: 'Edit multiview', group: 'generation', result: 'image', needsImage: true, credits: null },
  { id: 'texture', label: 'Texture model', group: 'processing', result: 'mesh', needsModel: true, credits: 10 },
  { id: 'convert', label: 'Convert format', group: 'processing', result: 'mesh', needsModel: true, credits: 5 },
  { id: 'segment', label: 'Segment mesh', group: 'processing', result: 'mesh', needsModel: true, credits: 40 },
  { id: 'complete', label: 'Complete mesh', group: 'processing', result: 'mesh', needsModel: true, credits: 50 },
  { id: 'decimate', label: 'Retopology', group: 'processing', result: 'mesh', needsModel: true, credits: 10 },
  { id: 'smart-uv', label: 'Smart UV', group: 'processing', result: 'mesh', needsModel: true, credits: 20 },
  { id: 'smart-segment', label: 'Smart segment', group: 'processing', result: 'mesh', needsModel: true, credits: 55 },
  { id: 'rig-check', label: 'Rig check', group: 'animation', result: 'mesh', needsModel: true, credits: 0 },
  { id: 'rig', label: 'Auto rig', group: 'animation', result: 'mesh', needsModel: true, credits: 25 },
  { id: 'retarget', label: 'Retarget animation', group: 'animation', result: 'mesh', needsModel: true, credits: 10 },
];

export const DEFAULT_TRIPO_MODE = 'text-to-model';

export function getTripoMode(id) {
  return TRIPO_MODES.find((mode) => mode.id === id) || TRIPO_MODES[0];
}

export function tripoModeNeedsPrompt(mode) {
  return Boolean(getTripoMode(mode).needsPrompt);
}

export function tripoModeNeedsImage(mode) {
  return Boolean(getTripoMode(mode).needsImage);
}
