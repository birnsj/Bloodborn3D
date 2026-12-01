import * as THREE from 'three';
import { toEditorUnits, toMeters } from '../../core/units.js';
import { normalizeWorldPlay } from '../../core/worldPlay.js';
import {
  normalizePlayerPawnHierarchy,
  primaryCollisionCapsule,
} from '../../characters/playerPawnHierarchy.js';
import {
  createCollisionWireframeMesh,
  disposeCollisionWireframeGroup,
} from './collisionShapeVisuals.js';

const KIND_COLORS = Object.freeze({
  root: 0xe8eef6,
  collisionFolder: 0x5cb8ff,
  collision: 0x5cb8ff,
  mesh: 0x4a9cff,
  boom: 0xff9a4a,
  camera: 0xffe066,
  attachments: 0x6bcf7a,
  socket: 0xc878ff,
});

function kindColor(kind) {
  if (kind === 'collision') return KIND_COLORS.collision;
  return KIND_COLORS[kind] || KIND_COLORS.socket;
}

function makeMarkerMaterial(color) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    depthTest: true,
  });
}

function makeLineMaterial(color) {
  return new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
}

function makeSocketDiamond(color, size = 0.06) {
  const geo = new THREE.OctahedronGeometry(size, 0);
  return new THREE.Mesh(geo, makeMarkerMaterial(color));
}

function makeFolderBox(color, size = 0.05) {
  const geo = new THREE.BoxGeometry(size, size, size);
  const edges = new THREE.EdgesGeometry(geo);
  geo.dispose();
  return new THREE.LineSegments(edges, makeLineMaterial(color));
}

function makeCameraFrustum(color) {
  const group = new THREE.Group();
  group.name = 'CameraFrustum';
  // Small pyramid pointing −Z (camera look).
  const len = 0.22;
  const half = 0.08;
  const positions = new Float32Array([
    0, 0, 0, half, half, -len,
    0, 0, 0, -half, half, -len,
    0, 0, 0, -half, -half, -len,
    0, 0, 0, half, -half, -len,
    half, half, -len, -half, half, -len,
    -half, half, -len, -half, -half, -len,
    -half, -half, -len, half, -half, -len,
    half, -half, -len, half, half, -len,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  group.add(new THREE.LineSegments(geo, makeLineMaterial(color)));
  group.add(makeSocketDiamond(color, 0.04));
  return group;
}

function makeBoomArm(color) {
  const group = new THREE.Group();
  group.name = 'BoomMarker';
  group.add(makeSocketDiamond(color, 0.07));
  // Unit stub along −Z so empty boom pose still reads as an arm tip.
  const stub = new Float32Array([0, 0, 0, 0, 0, -0.15]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(stub, 3));
  group.add(new THREE.LineSegments(geo, makeLineMaterial(color)));
  return group;
}

function makeMeshMarker(color) {
  const group = new THREE.Group();
  // Pivot at the feet (bottom of the marker), matching the character GLB origin.
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.18, 0.08),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  );
  body.position.y = 0.09;
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.12, 0.18, 0.08));
  const edgeLines = new THREE.LineSegments(edges, makeLineMaterial(color));
  edgeLines.position.y = 0.09;
  group.add(body);
  group.add(edgeLines);
  return group;
}

function makeRootAxes() {
  const group = new THREE.Group();
  group.name = 'RootAxes';
  const axes = new THREE.AxesHelper(0.25);
  group.add(axes);
  group.add(makeSocketDiamond(KIND_COLORS.root, 0.05));
  return group;
}

function linkLine(parentObj, childObj, color) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const line = new THREE.Line(geo, makeLineMaterial(color));
  line.frustumCulled = false;
  line.userData.bbHierarchyLink = { parentObj, childObj };
  return line;
}

function updateHierarchyLinks(root) {
  root.traverse((obj) => {
    const link = obj.userData?.bbHierarchyLink;
    if (!link || !obj.geometry) return;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    link.parentObj.getWorldPosition(a);
    link.childObj.getWorldPosition(b);
    root.worldToLocal(a);
    root.worldToLocal(b);
    const pos = obj.geometry.attributes.position;
    pos.setXYZ(0, a.x, a.y, a.z);
    pos.setXYZ(1, b.x, b.y, b.z);
    pos.needsUpdate = true;
  });
}

function nodeLocalMeters(hierarchy, id) {
  const node = (hierarchy?.nodes || []).find((n) => n.id === id);
  return {
    x: toMeters(node?.position?.x || 0),
    y: toMeters(node?.position?.y || 0),
    z: toMeters(node?.position?.z || 0),
  };
}

/**
 * Resting Play camera/boom pose for the Controllers preview (meters, local to root/boom).
 * Mirrors FirstPerson / ThirdPerson / IsometricController at their default look
 * (FP: eye from feet; TP: yaw/pitch 0; Iso: authored pitch/yaw degrees).
 * Authored boom/camera node positions are additives, same as PlayerPawn.authoredOffsets.
 *
 * @returns {{
 *   mode: string,
 *   boom: { x: number, y: number, z: number },
 *   camera: { x: number, y: number, z: number },
 *   lookAtLocal: { x: number, y: number, z: number }|null,
 * }|null} null when play is omitted (authored node positions only).
 */
export function resolvePawnPreviewCameraPose(hierarchy, play) {
  if (play == null) return null;
  const h = normalizePlayerPawnHierarchy(hierarchy);
  const settings = normalizeWorldPlay(play);
  const boomOff = nodeLocalMeters(h, 'boom');
  const camOff = nodeLocalMeters(h, 'camera');
  const mode = settings.controller;
  const primary = primaryCollisionCapsule(h);
  const capsuleHeight = Number(primary.height) || settings.firstPerson.eyeHeight;

  if (mode === 'firstPerson') {
    const eye = settings.firstPerson.eyeHeight;
    const eyeAbove = toMeters(eye - capsuleHeight * 0.5);
    const boomBase = { x: 0, y: 0, z: 0 };
    const cameraBase = { x: 0, y: eyeAbove, z: 0 };
    return {
      mode,
      boomBase,
      cameraBase,
      boom: {
        x: boomBase.x + boomOff.x,
        y: boomBase.y + boomOff.y,
        z: boomBase.z + boomOff.z,
      },
      camera: {
        x: cameraBase.x + camOff.x,
        y: cameraBase.y + camOff.y,
        z: cameraBase.z + camOff.z,
      },
      lookAtLocal: null,
    };
  }

  if (mode === 'isometric') {
    const dist = toMeters(settings.isometric.distance);
    const pitch = THREE.MathUtils.degToRad(settings.isometric.pitchDegrees);
    const yaw = THREE.MathUtils.degToRad(settings.isometric.yawDegrees);
    const offset = new THREE.Vector3(0, 0, dist);
    offset.applyAxisAngle(new THREE.Vector3(1, 0, 0), -pitch);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    const boomBase = { x: offset.x, y: offset.y, z: offset.z };
    const cameraBase = { x: 0, y: 0, z: 0 };
    return {
      mode,
      boomBase,
      cameraBase,
      boom: {
        x: boomBase.x + boomOff.x,
        y: boomBase.y + boomOff.y,
        z: boomBase.z + boomOff.z,
      },
      camera: {
        x: cameraBase.x + camOff.x,
        y: cameraBase.y + camOff.y,
        z: cameraBase.z + camOff.z,
      },
      lookAtLocal: { x: 0, y: 0, z: 0 },
    };
  }

  // thirdPerson (default)
  const tp = settings.thirdPerson;
  const boomBase = {
    x: toMeters(tp.shoulderOffset),
    y: toMeters(tp.boomHeight),
    z: toMeters(tp.boomLength),
  };
  const cameraBase = { x: 0, y: 0, z: 0 };
  return {
    mode: 'thirdPerson',
    boomBase,
    cameraBase,
    boom: {
      x: boomBase.x + boomOff.x,
      y: boomBase.y + boomOff.y,
      z: boomBase.z + boomOff.z,
    },
    camera: {
      x: cameraBase.x + camOff.x,
      y: cameraBase.y + camOff.y,
      z: cameraBase.z + camOff.z,
    },
    lookAtLocal: { x: 0, y: toMeters(tp.boomHeight) * 0.45, z: 0 },
  };
}

function applyPlayCameraPose(objects, group, pose) {
  if (!pose) return;
  const boom = objects.get('boom');
  const camera = objects.get('camera');
  if (boom) {
    boom.position.set(pose.boom.x, pose.boom.y, pose.boom.z);
    boom.userData.bbPlayBase = { ...pose.boomBase };
  }
  if (camera) {
    camera.position.set(pose.camera.x, pose.camera.y, pose.camera.z);
    camera.rotation.set(0, 0, 0);
    camera.userData.bbPlayBase = { ...pose.cameraBase };
  }
  if (!pose.lookAtLocal || !camera) return;
  group.updateMatrixWorld(true);
  const focus = new THREE.Vector3(
    pose.lookAtLocal.x,
    pose.lookAtLocal.y,
    pose.lookAtLocal.z,
  );
  const root = objects.get('root') || group;
  root.localToWorld(focus);
  camera.up.set(0, 1, 0);
  camera.lookAt(focus);
}

/**
 * Convert a preview object's local meters position back to authored editor-unit offset.
 * Boom/camera subtract the Play-driven base so only the authored offset is stored.
 */
export function authoredPositionFromPreviewLocal(obj) {
  if (!obj?.position) return { x: 0, y: 0, z: 0 };
  const base = obj.userData?.bbPlayBase || { x: 0, y: 0, z: 0 };
  return {
    x: Math.round(toEditorUnits(obj.position.x - (base.x || 0))),
    y: Math.round(toEditorUnits(obj.position.y - (base.y || 0))),
    z: Math.round(toEditorUnits(obj.position.z - (base.z || 0))),
  };
}

/** Nodes that can be translated in the Controllers / Hierarchy preview. */
export function isPawnPreviewMovable(nodeId, kind) {
  if (!nodeId || nodeId === 'root') return false;
  if (kind === 'root') return false;
  return true;
}

/**
 * Build a Three.js preview of the full PlayerPawn hierarchy (meters).
 * Root sits at capsule center (same as Play); grid floor is at −halfHeight.
 * When `play` is provided, boom/camera use that controller's resting Play pose
 * (plus authored node offsets) so Controllers look like the mode they are.
 *
 * @returns {{ group: THREE.Group, focusY: number, updateLinks: () => void }}
 */
export function createPawnHierarchyPreview(hierarchy, { play = null } = {}) {
  const h = normalizePlayerPawnHierarchy(hierarchy);
  const primary = primaryCollisionCapsule(h);
  const halfHeight = toMeters(primary.height) * 0.5;
  const pose = resolvePawnPreviewCameraPose(h, play);

  const group = new THREE.Group();
  group.name = 'PawnHierarchyPreview';

  const objects = new Map();
  const linksGroup = new THREE.Group();
  linksGroup.name = 'HierarchyLinks';
  group.add(linksGroup);

  for (const node of h.nodes) {
    const local = new THREE.Group();
    local.name = `Pawn.${node.id}`;
    local.userData.bbPawnNodeId = node.id;
    local.userData.bbPawnKind = node.kind;
    local.position.set(
      toMeters(node.position?.x || 0),
      toMeters(node.position?.y || 0),
      toMeters(node.position?.z || 0),
    );

    const color = kindColor(node.kind);
    if (node.kind === 'root') {
      local.add(makeRootAxes());
    } else if (node.kind === 'collisionFolder') {
      local.add(makeFolderBox(color, 0.06));
    } else if (node.kind === 'collision') {
      const wire = createCollisionWireframeMesh({
        ...node,
        position: { x: 0, y: 0, z: 0 },
      });
      if (wire) local.add(wire);
    } else if (node.kind === 'mesh') {
      local.add(makeMeshMarker(color));
    } else if (node.kind === 'boom') {
      local.add(makeBoomArm(color));
    } else if (node.kind === 'camera') {
      local.add(makeCameraFrustum(color));
    } else if (node.kind === 'attachments') {
      local.add(makeFolderBox(color, 0.07));
    } else {
      local.add(makeSocketDiamond(color, 0.055));
    }

    objects.set(node.id, local);
  }

  for (const node of h.nodes) {
    const obj = objects.get(node.id);
    if (!obj) continue;
    if (!node.parentId) {
      group.add(obj);
      continue;
    }
    const parent = objects.get(node.parentId);
    if (parent) {
      parent.add(obj);
      const line = linkLine(parent, obj, kindColor(node.kind));
      linksGroup.add(line);
    } else {
      group.add(obj);
    }
  }

  // Match Play: hierarchy root at capsule center above the floor grid.
  group.position.y = halfHeight;
  applyPlayCameraPose(objects, group, pose);
  group.updateMatrixWorld(true);
  updateHierarchyLinks(group);

  const boomReach = pose
    ? Math.hypot(pose.boom.x, pose.boom.y, pose.boom.z)
    : 0;
  // Pull the orbit camera back far enough that third-person / iso booms stay in frame.
  const viewDistance = Math.max(2.8, boomReach * 1.35 + 1.8);

  return {
    group,
    focusY: halfHeight,
    viewDistance,
    updateLinks: () => updateHierarchyLinks(group),
  };
}

export function disposePawnHierarchyPreview(group) {
  disposeCollisionWireframeGroup(group);
}
