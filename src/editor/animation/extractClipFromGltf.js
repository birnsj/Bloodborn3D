/**
 * Load a GLB/glTF URL and extract animation clip track payloads (no mesh).
 */
import { loadGltfScene } from '../../runtime/meshLoader.js';
import { threeClipToTrackPayload } from './clipThreeBridge.js';

/**
 * @param {string} url
 * @param {{ clipName?: string|null }} [opts]
 * @returns {Promise<{ name: string, duration: number, tracks: object[], sourceClipName: string }|null>}
 */
export async function extractClipFromGltf(url, { clipName = null } = {}) {
  if (!url) return null;
  const loaded = await loadGltfScene(url);
  const clips = loaded?.animations || [];
  if (!clips.length) return null;
  let clip = clips[0];
  if (clipName) {
    const hit = clips.find((c) => c.name === clipName);
    if (hit) clip = hit;
  }
  const payload = threeClipToTrackPayload(clip);
  if (!payload) return null;
  return {
    ...payload,
    sourceClipName: String(clip.name || payload.name || 'clip'),
  };
}
