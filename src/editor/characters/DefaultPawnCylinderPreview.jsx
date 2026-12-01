import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createDefaultPlayerPawnHierarchy } from '../../characters/playerPawnHierarchy.js';
import {
  createPawnHierarchyPreview,
  disposePawnHierarchyPreview,
} from '../../runtime/play/pawnHierarchyPreview.js';
import { createScaleMarksGroup, disposeOverlayObject } from '../meshy/modelPreviewOverlays.js';
import { suppressNativeImageMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';

/**
 * Full PlayerPawn hierarchy preview — every node (collision, mesh, boom,
 * camera, attachments, sockets) drawn in the Characters display.
 */
export function DefaultPawnCylinderPreview({
  hierarchy = null,
  showScaleMarks = true,
  light = 1,
  focusNonce = 0,
}) {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);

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

    const hemi = new THREE.HemisphereLight(0xc8d4e8, 0x2a3038, 0.85);
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(2.5, 4, 1.5);
    scene.add(hemi, key);

    const grid = new THREE.GridHelper(6, 12, 0x3a4555, 0x2a3340);
    scene.add(grid);

    let preview = null;
    let focusY = 0.8;

    const syncHierarchy = (pawn) => {
      if (preview?.group) {
        scene.remove(preview.group);
        disposePawnHierarchyPreview(preview.group);
        preview = null;
      }
      const h = pawn || createDefaultPlayerPawnHierarchy();
      preview = createPawnHierarchyPreview(h);
      focusY = preview.focusY;
      scene.add(preview.group);
      controls.target.set(0, focusY, 0);
    };
    syncHierarchy(hierarchy);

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
    syncMarks(showScaleMarks);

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
      setHierarchy(pawn) {
        syncHierarchy(pawn);
      },
      focus() {
        controls.target.set(0, focusY, 0);
        camera.position.set(2.2, 1.4, 2.8);
        controls.update();
      },
    };
    apiRef.current.setLight(light);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      controls.dispose();
      if (scaleMarks) {
        scene.remove(scaleMarks);
        disposeOverlayObject(scaleMarks);
      }
      if (preview?.group) {
        scene.remove(preview.group);
        disposePawnHierarchyPreview(preview.group);
      }
      renderer.dispose();
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    apiRef.current?.setLight(light);
  }, [light]);

  useEffect(() => {
    apiRef.current?.setShowScaleMarks(showScaleMarks);
  }, [showScaleMarks]);

  useEffect(() => {
    apiRef.current?.setHierarchy(hierarchy);
  }, [hierarchy]);

  useEffect(() => {
    if (focusNonce) apiRef.current?.focus();
  }, [focusNonce]);

  return (
    <canvas
      ref={canvasRef}
      className="bb-mesh-preview-canvas"
      onContextMenu={suppressNativeImageMenu}
    />
  );
}
