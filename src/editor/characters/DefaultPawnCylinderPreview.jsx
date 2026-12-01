import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import {
  createDefaultPlayerPawnHierarchy,
  primaryCollisionCapsule,
} from '../../characters/playerPawnHierarchy.js';
import { toMeters } from '../../core/units.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';
import { cloneLoadedMesh } from '../../runtime/meshLoader.js';
import { orientCharacterMeshForPlay } from '../../runtime/play/attachPlayerMesh.js';
import {
  authoredPositionFromPreviewLocal,
  createPawnHierarchyPreview,
  disposePawnHierarchyPreview,
  isPawnPreviewMovable,
} from '../../runtime/play/pawnHierarchyPreview.js';
import { createPreviewGridHelper } from '../../runtime/previewGrid.js';
import { createScaleMarksGroup, disposeOverlayObject } from '../meshy/modelPreviewOverlays.js';
import { suppressNativeImageMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';

/**
 * Full PlayerPawn hierarchy preview — every node (collision, mesh, boom,
 * camera, attachments, sockets) drawn in the Characters display.
 * Pass `play` so boom/camera match the controller mode (eye height, spring arm, iso).
 * Optional `meshUrl` loads the character GLB onto the Mesh node (Play-style feet at floor).
 * Click a node and drag the translate gizmo to author its local position.
 */
export function DefaultPawnCylinderPreview({
  hierarchy = null,
  play = null,
  meshUrl = null,
  selectedNodeId = null,
  onSelectNode = null,
  onMoveNode = null,
  disabled = false,
  showScaleMarks = true,
  light = 1,
  focusNonce = 0,
  gridSize = 25,
  gridSnap = true,
  rotationSnapDegrees = 5,
  scaleSnapIncrement = 0.1,
  gizmoSpace = 'world',
}) {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const selectedRef = useRef(selectedNodeId);
  const disabledRef = useRef(disabled);
  const onSelectRef = useRef(onSelectNode);
  const onMoveRef = useRef(onMoveNode);
  const meshUrlRef = useRef(meshUrl);

  useEffect(() => {
    selectedRef.current = selectedNodeId;
  }, [selectedNodeId]);
  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);
  useEffect(() => {
    onSelectRef.current = onSelectNode;
  }, [onSelectNode]);
  useEffect(() => {
    onMoveRef.current = onMoveNode;
  }, [onMoveNode]);
  useEffect(() => {
    meshUrlRef.current = meshUrl;
  }, [meshUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141820);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 500);
    camera.position.set(2.2, 1.4, 2.8);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;

    const transform = new TransformControls(camera, canvas);
    transform.setMode('translate');
    transform.setSpace('world');
    transform.setSize(0.9);
    const transformHelper = transform.getHelper();
    scene.add(transformHelper);

    const hemi = new THREE.HemisphereLight(0xc8d4e8, 0x2a3038, 0.85);
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(2.5, 4, 1.5);
    scene.add(hemi, key);

    let grid = createPreviewGridHelper(25, { extentMeters: 6 });
    scene.add(grid);

    const applyGizmoSnap = (sizeEu, snapOn, rotDeg, scaleStep) => {
      if (snapOn) {
        transform.setTranslationSnap(toMeters(sizeEu));
        transform.setRotationSnap(THREE.MathUtils.degToRad(rotDeg));
        transform.setScaleSnap(Number(scaleStep) || null);
      } else {
        transform.setTranslationSnap(null);
        transform.setRotationSnap(null);
        transform.setScaleSnap(null);
      }
    };

    let preview = null;
    let hierarchyPawn = null;
    let characterMesh = null;
    let meshLoadToken = 0;
    let focusY = 0.8;
    let viewDistance = 2.8;
    let framedOnce = false;
    let dragging = false;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const framePreview = () => {
      controls.target.set(0, focusY, 0);
      camera.position.set(viewDistance * 0.75, viewDistance * 0.5, viewDistance);
      controls.update();
    };

    const findNodeObject = (nodeId) => {
      if (!preview?.group || !nodeId) return null;
      let found = null;
      preview.group.traverse((obj) => {
        if (obj.userData?.bbPawnNodeId === nodeId) found = obj;
      });
      return found;
    };

    const setMeshMarkerVisible = (visible) => {
      const meshNode = findNodeObject('mesh');
      if (!meshNode) return;
      for (const child of meshNode.children) {
        if (child.userData?.bbPawnCharacterMesh) continue;
        child.visible = visible;
      }
    };

    const clearCharacterMesh = () => {
      if (!characterMesh) return;
      characterMesh.parent?.remove(characterMesh);
      disposeObjectTree(characterMesh);
      characterMesh = null;
      setMeshMarkerVisible(true);
    };

    const attachCharacterMesh = async (url) => {
      const token = ++meshLoadToken;
      clearCharacterMesh();
      if (!url || !preview?.group) return;
      let loaded = null;
      try {
        loaded = await cloneLoadedMesh(url);
      } catch {
        return;
      }
      if (token !== meshLoadToken || !loaded?.root || !preview?.group) {
        if (loaded?.root) disposeObjectTree(loaded.root);
        return;
      }
      const meshNode = findNodeObject('mesh');
      if (!meshNode) {
        disposeObjectTree(loaded.root);
        return;
      }
      const heightEu = primaryCollisionCapsule(hierarchyPawn || createDefaultPlayerPawnHierarchy()).height;
      // Match Play: feet on the floor while the hierarchy root sits at capsule center.
      loaded.root.position.y = -toMeters(heightEu) * 0.5;
      orientCharacterMeshForPlay(loaded.root);
      loaded.root.userData.bbPawnCharacterMesh = true;
      meshNode.add(loaded.root);
      characterMesh = loaded.root;
      setMeshMarkerVisible(false);
    };

    const detachGizmo = () => {
      transform.detach();
      transform.visible = false;
    };

    const attachGizmo = (nodeId) => {
      if (disabledRef.current || !onMoveRef.current) {
        detachGizmo();
        return;
      }
      const obj = findNodeObject(nodeId);
      if (!obj || !isPawnPreviewMovable(nodeId, obj.userData?.bbPawnKind)) {
        detachGizmo();
        return;
      }
      transform.attach(obj);
      transform.visible = true;
    };

    const syncHierarchy = (pawn, playSettings = null) => {
      const keepId = selectedRef.current;
      clearCharacterMesh();
      if (preview?.group) {
        detachGizmo();
        scene.remove(preview.group);
        disposePawnHierarchyPreview(preview.group);
        preview = null;
      }
      const h = pawn || createDefaultPlayerPawnHierarchy();
      hierarchyPawn = h;
      preview = createPawnHierarchyPreview(h, { play: playSettings });
      focusY = preview.focusY;
      const nextDistance = preview.viewDistance || 2.8;
      const distanceChanged = Math.abs(nextDistance - viewDistance) > 0.5;
      viewDistance = nextDistance;
      scene.add(preview.group);
      // Reframe on first build or when switching FP ↔ TP/Iso — not after every gizmo edit.
      if (!framedOnce || distanceChanged) {
        framePreview();
        framedOnce = true;
      }
      if (keepId) attachGizmo(keepId);
      void attachCharacterMesh(meshUrlRef.current);
    };

    let scaleMarks = null;
    const syncMarks = (on) => {
      if (scaleMarks) {
        scene.remove(scaleMarks);
        disposeOverlayObject(scaleMarks);
        scaleMarks = null;
      }
      if (!on) return;
      scaleMarks = createScaleMarksGroup(0);
      if (scaleMarks) scene.add(scaleMarks);
    };
    const resize = () => {
      const parent = canvas.parentElement;
      const w = Math.max(1, parent?.clientWidth || canvas.clientWidth || 1);
      const h = Math.max(1, parent?.clientHeight || canvas.clientHeight || 1);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(resize)
      : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    const commitMove = () => {
      const obj = transform.object;
      const nodeId = obj?.userData?.bbPawnNodeId;
      if (!nodeId || !onMoveRef.current) return;
      onMoveRef.current(nodeId, authoredPositionFromPreviewLocal(obj));
      preview?.updateLinks?.();
    };

    transform.addEventListener('dragging-changed', (event) => {
      dragging = Boolean(event.value);
      controls.enabled = !dragging;
      if (!dragging) commitMove();
    });
    transform.addEventListener('objectChange', () => {
      preview?.updateLinks?.();
    });

    const pickNodeId = (clientX, clientY) => {
      if (!preview?.group) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObject(preview.group, true);
      for (const hit of hits) {
        let obj = hit.object;
        while (obj && obj !== preview.group) {
          if (obj.userData?.bbPawnNodeId) return obj.userData.bbPawnNodeId;
          obj = obj.parent;
        }
      }
      return null;
    };

    const onPointerDown = (event) => {
      if (event.button !== 0 || disabledRef.current) return;
      // Let TransformControls keep the event when the pointer is on a gizmo axis.
      if (transform.axis) return;
      const nodeId = pickNodeId(event.clientX, event.clientY);
      if (nodeId) {
        onSelectRef.current?.(nodeId);
        selectedRef.current = nodeId;
        attachGizmo(nodeId);
      } else if (!transform.dragging) {
        onSelectRef.current?.(null);
        selectedRef.current = null;
        detachGizmo();
      }
    };
    canvas.addEventListener('pointerdown', onPointerDown);

    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      controls.update();
      preview?.updateLinks?.();
      renderer.render(scene, camera);
    };
    tick();

    apiRef.current = {
      setLight(v) {
        const n = Number(v);
        if (!Number.isFinite(n)) return;
        hemi.intensity = 0.85 * n;
        key.intensity = 1.1 * n;
      },
      setShowScaleMarks: syncMarks,
      setHierarchy(pawn, playSettings = null) {
        if (dragging) return;
        syncHierarchy(pawn, playSettings);
      },
      setSelectedNodeId(nodeId) {
        selectedRef.current = nodeId;
        if (nodeId) attachGizmo(nodeId);
        else detachGizmo();
      },
      setMoveEnabled(on) {
        if (!on) detachGizmo();
        else if (selectedRef.current) attachGizmo(selectedRef.current);
      },
      setGrid(sizeEu, snapOn, rotDeg, scaleStep) {
        if (grid) {
          scene.remove(grid);
          grid.geometry?.dispose?.();
          grid.material?.dispose?.();
          if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose?.());
          grid = null;
        }
        grid = createPreviewGridHelper(sizeEu, { extentMeters: 6 });
        scene.add(grid);
        applyGizmoSnap(sizeEu, snapOn, rotDeg, scaleStep);
      },
      setGizmoSpace(space) {
        transform.setSpace(space === 'local' ? 'local' : 'world');
      },
      setMeshUrl(url) {
        meshUrlRef.current = url || null;
        void attachCharacterMesh(meshUrlRef.current);
      },
      focus() {
        framePreview();
      },
    };
    return () => {
      meshLoadToken += 1;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onPointerDown);
      ro?.disconnect();
      transform.dispose();
      controls.dispose();
      clearCharacterMesh();
      if (scaleMarks) {
        scene.remove(scaleMarks);
        disposeOverlayObject(scaleMarks);
      }
      if (preview?.group) {
        scene.remove(preview.group);
        disposePawnHierarchyPreview(preview.group);
      }
      if (grid) {
        scene.remove(grid);
        grid.geometry?.dispose?.();
        if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose?.());
        else grid.material?.dispose?.();
      }
      scene.remove(transformHelper);
      renderer.dispose();
      apiRef.current = null;
    };
    // Scene bootstrap only — hierarchy / play / selection / grid sync in the effects below.
  }, []);

  useEffect(() => {
    apiRef.current?.setLight(light);
  }, [light]);

  useEffect(() => {
    apiRef.current?.setShowScaleMarks(showScaleMarks);
  }, [showScaleMarks]);

  useEffect(() => {
    apiRef.current?.setHierarchy(hierarchy, play);
  }, [hierarchy, play]);

  useEffect(() => {
    apiRef.current?.setMeshUrl(meshUrl);
  }, [meshUrl]);

  useEffect(() => {
    apiRef.current?.setSelectedNodeId(selectedNodeId);
  }, [selectedNodeId]);

  useEffect(() => {
    apiRef.current?.setMoveEnabled(!disabled && Boolean(onMoveNode));
  }, [disabled, onMoveNode]);

  useEffect(() => {
    apiRef.current?.setGrid(gridSize, gridSnap, rotationSnapDegrees, scaleSnapIncrement);
  }, [gridSize, gridSnap, rotationSnapDegrees, scaleSnapIncrement]);

  useEffect(() => {
    apiRef.current?.setGizmoSpace(gizmoSpace);
  }, [gizmoSpace]);

  useEffect(() => {
    if (focusNonce) apiRef.current?.focus();
  }, [focusNonce]);

  return (
    <canvas
      ref={canvasRef}
      className="bb-mesh-preview-canvas"
      title={onMoveNode && !disabled ? 'Click a node, then drag the gizmo to move it' : undefined}
      onContextMenu={suppressNativeImageMenu}
    />
  );
}
