/**
 * Human-readable joint list for the Ragdoll Editor (runtime-safe catalog).
 */

import {
  RAGDOLL_LINK_TEMPLATES,
  ragdollLinkTemplateKey,
} from './ragdollHumanTemplate.js';

const LABEL_BY_CHILD = Object.freeze({
  spine: 'Lower spine',
  spine1: 'Mid spine',
  spine2: 'Upper spine',
  neck: 'Neck',
  head: 'Head',
  leftShoulder: 'Left shoulder',
  rightShoulder: 'Right shoulder',
  leftUpperArm: 'Left upper arm',
  rightUpperArm: 'Right upper arm',
  leftLowerArm: 'Left elbow',
  rightLowerArm: 'Right elbow',
  leftHand: 'Left wrist',
  rightHand: 'Right wrist',
  leftUpperLeg: 'Left hip',
  rightUpperLeg: 'Right hip',
  leftLowerLeg: 'Left knee',
  rightLowerLeg: 'Right knee',
  leftFoot: 'Left ankle',
  rightFoot: 'Right ankle',
});

const PRIORITY = [
  'leftLowerLeg', 'rightLowerLeg',
  'leftLowerArm', 'rightLowerArm',
  'leftUpperLeg', 'rightUpperLeg',
  'leftUpperArm', 'rightUpperArm',
  'leftShoulder', 'rightShoulder',
  'leftFoot', 'rightFoot',
  'leftHand', 'rightHand',
  'neck', 'head',
  'spine2', 'spine1', 'spine',
];

export function ragdollJointLabel(parentKey, childKey) {
  return LABEL_BY_CHILD[childKey] || `${parentKey} → ${childKey}`;
}

/**
 * @returns {Array<{ key: string, parentKey: string, childKey: string, label: string, limitMin: number, limitMax: number, role: string|null }>}
 */
export function listEditableRagdollJoints() {
  const rows = [];
  for (const [key, template] of Object.entries(RAGDOLL_LINK_TEMPLATES)) {
    if (!template || template.kind !== 'revolute') continue;
    if (!Number.isFinite(template.limitMin) || !Number.isFinite(template.limitMax)) continue;
    const [parentKey, childKey] = key.split('>');
    if (!parentKey || !childKey) continue;
    rows.push({
      key: ragdollLinkTemplateKey(parentKey, childKey),
      parentKey,
      childKey,
      label: ragdollJointLabel(parentKey, childKey),
      limitMin: template.limitMin,
      limitMax: template.limitMax,
      role: template.role || null,
    });
  }
  rows.sort((a, b) => {
    const ia = PRIORITY.indexOf(a.childKey);
    const ib = PRIORITY.indexOf(b.childKey);
    const pa = ia < 0 ? 999 : ia;
    const pb = ib < 0 ? 999 : ib;
    if (pa !== pb) return pa - pb;
    return a.label.localeCompare(b.label);
  });
  const seen = new Set();
  const unique = [];
  for (const row of rows) {
    if (seen.has(row.childKey)) continue;
    seen.add(row.childKey);
    unique.push(row);
  }
  return unique;
}

/** Map a ragdoll part key (child) to the preferred template link key. */
export function jointKeyForChildPart(childKey) {
  const list = listEditableRagdollJoints();
  return list.find((j) => j.childKey === childKey)?.key || null;
}
