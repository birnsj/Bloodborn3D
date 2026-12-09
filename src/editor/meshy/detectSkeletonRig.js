/**
 * Classify a skinned mesh by bone naming (Mixamo / Meshy vs Tripo-native vs other).
 * Pure string heuristics — no Three.js import.
 */

/**
 * @param {Iterable<string>|null|undefined} boneNames
 * @returns {{ id: string, label: string, boneCount: number }}
 */
export function classifySkeletonRig(boneNames) {
  const names = [...(boneNames || [])]
    .map((n) => String(n || '').trim())
    .filter(Boolean);
  const boneCount = names.length;
  if (!boneCount) {
    return { id: 'none', label: 'Unrigged', boneCount: 0 };
  }

  const set = new Set(names);
  const lower = new Set(names.map((n) => n.toLowerCase()));
  const has = (...cands) => cands.some((c) => set.has(c) || lower.has(String(c).toLowerCase()));
  const mixamoPrefixed = names.some((n) => /^mixamorig/i.test(n));

  // Mixamo / Meshy Auto-rig (Animation library clips bind by these names).
  const mixamoBody = (has('Hips') || mixamoPrefixed)
    && (has('LeftArm', 'mixamorigLeftArm') || has('LeftUpperArm'))
    && (has('LeftUpLeg', 'mixamorigLeftUpLeg') || has('LeftUpperLeg'));

  // Tripo-native Auto-rig (--spec tripo).
  const tripoBody = (has('BoneRoot') || has('Hip'))
    && has('L_Upperarm')
    && has('L_Thigh')
    && !has('LeftArm', 'mixamorigLeftArm');

  if (mixamoBody) {
    return {
      id: 'mixamo',
      label: mixamoPrefixed ? 'Mixamo (mixamorig*)' : 'Mixamo',
      boneCount,
    };
  }
  if (tripoBody) {
    return { id: 'tripo', label: 'Tripo native', boneCount };
  }
  if (has('pelvis') && has('thigh_l', 'calf_l', 'upperarm_l')) {
    return { id: 'unreal', label: 'Unreal-like', boneCount };
  }
  if (has('Hips') && has('LeftUpperArm') && has('LeftUpperLeg') && !has('LeftArm')) {
    return { id: 'unity', label: 'Unity-like', boneCount };
  }
  return { id: 'other', label: 'Other / custom', boneCount };
}

/**
 * Collect bone names from a Three.js object tree.
 * @param {import('three').Object3D|null|undefined} root
 * @returns {string[]}
 */
export function collectBoneNamesFromRoot(root) {
  const names = [];
  if (!root?.traverse) return names;
  root.traverse((obj) => {
    if (obj?.isBone && obj.name) names.push(obj.name);
  });
  return names;
}

/**
 * @param {import('three').Object3D|null|undefined} root
 * @returns {{ id: string, label: string, boneCount: number }}
 */
export function detectSkeletonRigFromRoot(root) {
  return classifySkeletonRig(collectBoneNamesFromRoot(root));
}

/**
 * Short label for Characters / Animation inspectors and Mesh info.
 * @param {{ rigLabel?: string, boneCount?: number }|null|undefined} stats
 * @returns {string|null}
 */
export function previewRigLabel(stats) {
  if (!stats?.rigLabel) return null;
  const bones = Number(stats.boneCount);
  if (Number.isFinite(bones) && bones > 0) {
    return `${stats.rigLabel} · ${bones} bones`;
  }
  return stats.rigLabel;
}
