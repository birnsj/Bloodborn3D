import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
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
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.18, 0.08),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  );
  const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.12, 0.18, 0.08));
  group.add(body);
  group.add(new THREE.LineSegments(edges, makeLineMaterial(color)));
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

/**
 * Build a Three.js preview of the full PlayerPawn hierarchy (meters).
 * Root sits at capsule center (same as Play); grid floor is at −halfHeight.
 *
 * @returns {{ group: THREE.Group, focusY: number, updateLinks: () => void }}
 */
export function createPawnHierarchyPreview(hierarchy) {
  const h = normalizePlayerPawnHierarchy(hierarchy);
  const primary = primaryCollisionCapsule(h);
  const halfHeight = toMeters(primary.height) * 0.5;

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
  group.updateMatrixWorld(true);
  updateHierarchyLinks(group);

  return {
    group,
    focusY: halfHeight,
    updateLinks: () => updateHierarchyLinks(group),
  };
}

export function disposePawnHierarchyPreview(group) {
  disposeCollisionWireframeGroup(group);
}
