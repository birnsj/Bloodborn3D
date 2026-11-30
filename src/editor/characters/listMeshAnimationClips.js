import { loadGltfScene } from '../../runtime/meshLoader.js';

/**
 * List animation clip names/durations from a mesh asset URL (meters GLB).
 * @param {string|null} url
 * @returns {Promise<{ name: string, duration: number|null }[]>}
 */
export async function listMeshAnimationClips(url) {
  if (!url) return [];
  const loaded = await loadGltfScene(url);
  if (!loaded) return [];
  const clips = loaded.animations || [];
  return clips.map((clip, i) => ({
    name: String(clip.name || `clip_${i}`),
    duration: Number.isFinite(clip.duration) ? clip.duration : null,
  }));
}
