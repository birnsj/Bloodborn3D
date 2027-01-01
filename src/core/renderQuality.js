/**
 * Render quality presets (engine-neutral data, no Three.js).
 *
 * A preset is a set of runtime budgets that clamp how much the renderer may spend. Presets never
 * change authored data: a level keeps its shadow map sizes, SSR settings and multisampling, and the
 * runtime takes the lower of the authored value and the preset's cap.
 *
 * The numbers are fixed engine presets (designer decision, 2026-12-13), not per-project data.
 * `high` equals the budget Play used before presets existed and `ultra` equals the editor's, so
 * nothing changes visually until someone picks a different preset. The Low and Medium numbers are
 * first estimates: set them from measurements on the reference hardware (open decision) using
 * `docs/perf/`.
 */

/** @typedef {'low'|'medium'|'high'|'ultra'} RenderQualityId */

export const RENDER_QUALITY_IDS = Object.freeze(['low', 'medium', 'high', 'ultra']);

/** Quality used by Play, Launch Game and the standalone player when nothing else is chosen. */
export const DEFAULT_PLAY_QUALITY = 'high';
/** Quality the editor viewport uses while editing when nothing else is chosen. */
export const DEFAULT_EDIT_QUALITY = 'ultra';

/**
 * @typedef {object} RenderQualityBudget
 * @property {RenderQualityId} id
 * @property {string} label
 * @property {number} pixelRatioCap     Highest drawing-buffer pixel ratio.
 * @property {number} shadowMapMax      Largest shadow map edge in px (authored sizes above it are clamped).
 * @property {number} planarMax         Planar Reflector actors rendered per frame (0 = none).
 * @property {number} planarRtMax       Largest planar reflection texture edge in px.
 * @property {number} planarScale       Planar reflection texture size as a fraction of the screen's long edge.
 * @property {number} planarMinInterval Fewest frames between planar reflection redraws (1 = every frame; an actor's own interval can only raise it).
 * @property {number} ssrScale          Screen-space reflection resolution scale (0 = SSR off).
 * @property {number} realtimeProbeCaptures Realtime probe captures per tick (0 = realtime probes capture once, like Once).
 * @property {number} multisamplingMax  Highest post-processing multisampling (0, 2, 4 or 8).
 * @property {number} particleMax       Highest total live particles across one effect visual.
 * @property {number} particleEmitterMax Highest enabled emitters drawn per Particle Emitter actor.
 * @property {number} volumetricStepsMax Highest volumetric / light-shaft march steps when shafts are on.
 */

/** @type {Readonly<Record<RenderQualityId, Readonly<RenderQualityBudget>>>} */
export const RENDER_QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'Low',
    pixelRatioCap: 1,
    shadowMapMax: 512,
    planarMax: 0,
    planarRtMax: 256,
    planarScale: 0.2,
    planarMinInterval: 4,
    ssrScale: 0,
    realtimeProbeCaptures: 0,
    multisamplingMax: 0,
    particleMax: 256,
    particleEmitterMax: 2,
    volumetricStepsMax: 8,
  }),
  medium: Object.freeze({
    id: 'medium',
    label: 'Medium',
    pixelRatioCap: 1.5,
    shadowMapMax: 1024,
    planarMax: 2,
    planarRtMax: 512,
    planarScale: 0.2,
    planarMinInterval: 2,
    ssrScale: 0.5,
    realtimeProbeCaptures: 1,
    multisamplingMax: 2,
    particleMax: 768,
    particleEmitterMax: 4,
    volumetricStepsMax: 12,
  }),
  high: Object.freeze({
    id: 'high',
    label: 'High',
    pixelRatioCap: 2,
    shadowMapMax: 4096,
    planarMax: 3,
    planarRtMax: 512,
    planarScale: 0.25,
    planarMinInterval: 1,
    ssrScale: 1,
    realtimeProbeCaptures: 1,
    multisamplingMax: 8,
    particleMax: 2048,
    particleEmitterMax: 8,
    volumetricStepsMax: 16,
  }),
  ultra: Object.freeze({
    id: 'ultra',
    label: 'Ultra',
    pixelRatioCap: 3,
    shadowMapMax: 8192,
    planarMax: 6,
    planarRtMax: 1024,
    planarScale: 0.5,
    planarMinInterval: 1,
    ssrScale: 1,
    realtimeProbeCaptures: 1,
    multisamplingMax: 8,
    particleMax: 4096,
    particleEmitterMax: 16,
    volumetricStepsMax: 16,
  }),
});

/** Parse a quality id (any case). Unknown or empty values give null. */
export function normalizeRenderQualityId(value) {
  const id = String(value ?? '').trim().toLowerCase();
  return RENDER_QUALITY_IDS.includes(id) ? /** @type {RenderQualityId} */ (id) : null;
}

/**
 * Budget for a quality id. A missing or unknown id falls back to the default for the mode:
 * Ultra while editing, High while playing.
 * @param {unknown} id
 * @param {{ editMode?: boolean }} [options]
 * @returns {Readonly<RenderQualityBudget>}
 */
export function resolveRenderQuality(id, { editMode = false } = {}) {
  const key = normalizeRenderQualityId(id)
    || (editMode ? DEFAULT_EDIT_QUALITY : DEFAULT_PLAY_QUALITY);
  return RENDER_QUALITY_PRESETS[key];
}

const MULTISAMPLING_STEPS = [0, 2, 4, 8];

/**
 * Effective post-processing settings under a quality budget. Returns the same object when the
 * budget does not change anything, otherwise a copy: SSR off when the budget has no SSR, and
 * multisampling lowered to the highest step at or below the cap. The authored settings object is
 * never modified.
 * @template {{ multisampling?: number, effects?: Record<string, any> }} S
 * @param {S} settings normalized post-processing settings
 * @param {{ ssrScale: number, multisamplingMax: number }} budget
 * @returns {S}
 */
export function applyQualityToPostProcessing(settings, budget) {
  if (!settings || !budget) return settings;
  const ssr = settings.effects?.ssr;
  const ssrOff = Boolean(ssr?.enabled) && !(budget.ssrScale > 0);
  const wanted = Math.min(Number(settings.multisampling) || 0, budget.multisamplingMax);
  let ms = 0;
  for (const step of MULTISAMPLING_STEPS) if (step <= wanted) ms = step;
  if (!ssrOff && ms === (Number(settings.multisampling) || 0)) return settings;
  return {
    ...settings,
    multisampling: ms,
    effects: ssrOff ? { ...settings.effects, ssr: { ...ssr, enabled: false } } : settings.effects,
  };
}
