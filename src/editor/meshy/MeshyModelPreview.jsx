import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cloneLoadedMesh, loadGltfScene } from '../../runtime/meshLoader.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';
import {
  orbitDampingFromFloatiness,
} from '../editorSettingsPrefs.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { createPreviewGridHelper } from '../../runtime/previewGrid.js';
import { createPreviewSkyRig } from '../../runtime/previewSkyRig.js';
import { applyPreviewSky, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import { DEFAULT_PREVIEW_SKY } from '../materials/previewDisplayOptions.js';
import { suppressNativeImageMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import {
  captureBoneBindLocals,
  computePreviewBounds,
  createScaleMarksGroup,
  createSkeletonHelpers,
  disposeOverlayObject,
  groundObjectToFloor,
  meshHasSkeleton,
  restoreBoneBindLocals,
} from './modelPreviewOverlays.js';
import {
  MeshyPreviewScaleLegend,
  MeshyPreviewStats,
  MeshyPreviewToolbar,
} from './meshyPreviewChrome.jsx';
import { createPreviewTestClips } from './previewTestClips.js';
import { createPreviewRagdoll, ragdollSettingsKey } from './previewRagdoll.js';
import { stripRootMotionFromClip } from './stripRootMotion.js';

/**
 * Orbit / pan / zoom mesh preview for Meshy results with material inspection.
 * Optional Characters overlays: Show Rig (SkeletonHelper) and Metrics height marks.
 * Set showChrome={false} and pass controlled props to host toolbar/stats elsewhere.
 */
export function MeshyModelPreview({
  url,
  referenceUrl = null,
  lightIntensity = 1,
  onStats = null,
  onHasSkeleton = null,
  enableRigOverlay = false,
  enableScaleMarks = false,
  /** Clip name to play (GLB, Test/*, or Library/*). Null = bind pose. */
  playClipName = null,
  /** Extra THREE.AnimationClip instances (e.g. Animation library). */
  extraClips = null,
  /** Lock Hips XZ to the first key so locomotion stays in place. */
  disableRootMotion = false,
  /** Characters preview: drive Rapier limp when true (stops clips without bind-reset). */
  ragdollActive = false,
  /** Tunable ragdoll params from character.ragdoll (excluding enabled). */
  ragdollSettings = null,
  /** Bump to rebuild / re-impulse while ragdoll stays on. */
  ragdollRestartNonce = 0,
  /** Session: draw limp capsule helpers while ragdoll is on. */
  ragdollShowCollision = true,
  /** Session: limp clock multiplier (live, no rebuild). */
  ragdollSimulationSpeed = 1,
  /** When false, only the 3D stage renders (controls live in the inspector). */
  showChrome = true,
  /**
   * When false, height marks still draw from enableScaleMarks / showScaleMarks,
   * but the preview toolbar does not repeat the checkbox (shell Measuring rig bar owns it).
   */
  scaleMarksChrome = true,
  /**
   * When false, the skeleton still draws from enableRigOverlay / showRig,
   * but the preview toolbar does not repeat Show Rig (the shell bar owns it).
   */
  rigChrome = true,
  viewMode: viewModeProp,
  onViewModeChange = null,
  light: lightProp,
  onLightChange = null,
  showRef: showRefProp,
  onShowRefChange = null,
  showRig: showRigProp,
  onShowRigChange = null,
  showScaleMarks: showScaleMarksProp,
  onShowScaleMarksChange = null,
  /** From Measuring Rig bar Sky / ground; Light slider becomes sun orbit when on. */
  showSkyRig = false,
  /** Preview-only: mesh casts onto the ground disc. */
  castShadows = false,
  /** Dark-grey ground disc under the model (Characters / Animation). */
  showGround = false,
  /** Show the Sky Box picker + Rotate slider (display only, never saved). */
  enableSkyBox = false,
  /** Host-controlled Sky Box id / rotation (picker lives in the host's inspector). */
  sky: skyProp,
  onSkyChange = null,
  skyRotation: skyRotationProp,
  onSkyRotationChange = null,
  /** Bump to re-frame the camera (Focus). */
  focusNonce = 0,
  /** Editor units; when omitted, follows the shared Level/Characters grid size. */
  gridSize: gridSizeProp,
}) {
  const { gridSize: editorGridSize } = useEditor();
  const gridSize = gridSizeProp ?? editorGridSize ?? 25;
  const { settings: editorSettings } = useEditorSettings();
  const previewOrbitLagRef = useRef(editorSettings.previewOrbitLag ?? 0);
  previewOrbitLagRef.current = editorSettings.previewOrbitLag ?? 0;
  const canvasRef = useRef(null);
  const [viewModeState, setViewModeState] = useState('textured');
  const [lightState, setLightState] = useState(lightIntensity);
  const [showRefState, setShowRefState] = useState(Boolean(referenceUrl));
  const [showRigState, setShowRigState] = useState(Boolean(enableRigOverlay));
  const [showScaleMarksState, setShowScaleMarksState] = useState(Boolean(enableScaleMarks));
  const [hasSkeleton, setHasSkeleton] = useState(false);
  const [stats, setStats] = useState(null);
  const [skyLocal, setSkyLocal] = useState(DEFAULT_PREVIEW_SKY);
  const [skyRotationLocal, setSkyRotationLocal] = useState(0);
  // A host (Characters / Animation) can own the Sky Box choice and show the picker elsewhere.
  const skyControlled = skyProp !== undefined;
  const skyState = skyProp ?? skyLocal;
  const setSkyState = onSkyChange ?? setSkyLocal;
  const skyRotation = skyRotationProp ?? skyRotationLocal;
  const setSkyRotation = onSkyRotationChange ?? setSkyRotationLocal;
  // Without a picker the preview always keeps its original look.
  const sky = enableSkyBox || skyControlled ? skyState : DEFAULT_PREVIEW_SKY;

  const viewMode = viewModeProp ?? viewModeState;
  const setViewMode = onViewModeChange ?? setViewModeState;
  const light = lightProp ?? lightState;
  const setLight = onLightChange ?? setLightState;
  const showRef = showRefProp ?? showRefState;
  const setShowRef = onShowRefChange ?? setShowRefState;
  const showRig = showRigProp ?? showRigState;
  const setShowRig = onShowRigChange ?? setShowRigState;
  const showScaleMarks = showScaleMarksProp ?? showScaleMarksState;
  const setShowScaleMarks = onShowScaleMarksChange ?? setShowScaleMarksState;
  const viewModeRef = useRef(viewMode);
  const lightRef = useRef(light);
  const showRigRef = useRef(Boolean(enableRigOverlay));
  const showScaleMarksRef = useRef(Boolean(enableScaleMarks));
  const showSkyRigRef = useRef(Boolean(showSkyRig));
  const castShadowsRef = useRef(Boolean(castShadows));
  const showGroundRef = useRef(Boolean(showGround));
  const skyRef = useRef(sky);
  const skyRotationRef = useRef(skyRotation);
  const playClipRef = useRef(playClipName);
  const disableRootMotionRef = useRef(Boolean(disableRootMotion));
  const extraClipsRef = useRef(extraClips);
  const onHasSkeletonRef = useRef(onHasSkeleton);
  const ragdollWantedRef = useRef(Boolean(ragdollActive));
  const ragdollSettingsRef = useRef(ragdollSettings);
  const ragdollShowCollisionRef = useRef(Boolean(ragdollShowCollision));
  const ragdollSimSpeedRef = useRef(Number(ragdollSimulationSpeed) || 1);
  const overlaysRef = useRef({ helpers: [], scaleMarks: null, scene: null });

  // Sync during render so applyClip in the same commit does not bind-reset on death.
  ragdollWantedRef.current = Boolean(ragdollActive);
  ragdollSettingsRef.current = ragdollSettings;
  ragdollShowCollisionRef.current = Boolean(ragdollShowCollision);
  ragdollSimSpeedRef.current = Number(ragdollSimulationSpeed) || 1;

  useEffect(() => { viewModeRef.current = viewMode; }, [viewMode]);
  useEffect(() => { lightRef.current = light; }, [light]);
  useEffect(() => { showRigRef.current = showRig; }, [showRig]);
  useEffect(() => { showScaleMarksRef.current = showScaleMarks; }, [showScaleMarks]);
  useEffect(() => { showSkyRigRef.current = showSkyRig; }, [showSkyRig]);
  useEffect(() => { castShadowsRef.current = castShadows; }, [castShadows]);
  useEffect(() => { showGroundRef.current = showGround; }, [showGround]);
  useEffect(() => { skyRef.current = sky; }, [sky]);
  useEffect(() => { skyRotationRef.current = skyRotation; }, [skyRotation]);
  useEffect(() => { onHasSkeletonRef.current = onHasSkeleton; }, [onHasSkeleton]);
  useEffect(() => {
    playClipRef.current = playClipName;
    canvasRef.current?._bbApplyClip?.();
  }, [playClipName]);
  useEffect(() => {
    disableRootMotionRef.current = Boolean(disableRootMotion);
    canvasRef.current?._bbApplyClip?.();
  }, [disableRootMotion]);
  useEffect(() => {
    extraClipsRef.current = extraClips;
    canvasRef.current?._bbRebuildClips?.();
  }, [extraClips]);
  useEffect(() => {
    void canvasRef.current?._bbSetRagdoll?.(Boolean(ragdollActive));
  }, [ragdollActive]);
  useEffect(() => {
    canvasRef.current?._bbSetRagdollHelpersVisible?.(Boolean(ragdollShowCollision));
  }, [ragdollShowCollision]);
  // Sim speed is live session state — do not rebuild / persist on scrub.
  useEffect(() => {
    ragdollSimSpeedRef.current = Number(ragdollSimulationSpeed) || 1;
    canvasRef.current?._bbSetRagdollSimulationSpeed?.(ragdollSimSpeedRef.current);
  }, [ragdollSimulationSpeed]);
  // Rebuild when tuning / restart — not on the enable edge (setRagdoll handles that).
  const ragdollTuneKey = ragdollSettingsKey(ragdollSettings);
  const skipRagdollTuneRef = useRef(true);
  useEffect(() => {
    if (skipRagdollTuneRef.current) {
      skipRagdollTuneRef.current = false;
      return;
    }
    if (!ragdollWantedRef.current) return;
    void canvasRef.current?._bbRebuildRagdoll?.();
  }, [ragdollTuneKey, ragdollRestartNonce]);
  useEffect(() => {
    if (!focusNonce) return;
    canvasRef.current?.dispatchEvent(new Event('bb-focus'));
  }, [focusNonce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !url) return undefined;
    setHasSkeleton(false);
    onHasSkeletonRef.current?.(false);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141820);

    // Far plane must clear character framing; skinned Meshy AABBs used to inflate to ~90 m.
    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 5000);
    camera.position.set(1.8, 1.4, 2.2);

    const controls = new OrbitControls(camera, canvas);
    {
      const damp = orbitDampingFromFloatiness(previewOrbitLagRef.current);
      controls.enableDamping = damp.enableDamping;
      controls.dampingFactor = damp.dampingFactor;
    }
    controls.target.set(0, 0.4, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.45);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 0.95);
    key.position.set(3, 5, 2);
    key.castShadow = false;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 20;
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0005;
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xa8b8d0, 0.35);
    fill.position.set(-2, 2, -3);
    scene.add(fill);

    const skyRig = createPreviewSkyRig(scene, { key, extentMeters: 6 });
    // Sky Box preset (background + reflections); null while the original look is active.
    let skyHandle = null;
    let appliedSky = DEFAULT_PREVIEW_SKY;
    const keyHome = key.position.clone();

    const applyRootShadows = (on) => {
      if (!root) return;
      root.traverse((obj) => {
        if (obj.isMesh || obj.isSkinnedMesh) {
          obj.castShadow = on;
          obj.receiveShadow = on;
        }
      });
    };

    const syncShadows = () => {
      const on = castShadowsRef.current;
      renderer.shadowMap.enabled = on;
      key.castShadow = on;
      skyRig.setGroundReceivesShadow(on);
      applyRootShadows(on);
    };

    let grid = createPreviewGridHelper(25, {
      extentMeters: 4,
      colorCenter: 0x3a4555,
      colorGrid: 0x2a3038,
    });
    scene.add(grid);

    const replaceGrid = (sizeEu) => {
      if (grid) {
        scene.remove(grid);
        grid.geometry?.dispose?.();
        if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose?.());
        else grid.material?.dispose?.();
        grid = null;
      }
      grid = createPreviewGridHelper(sizeEu, {
        extentMeters: 4,
        colorCenter: 0x3a4555,
        colorGrid: 0x2a3038,
      });
      scene.add(grid);
    };

    let root = null;
    let raf = 0;
    let disposed = false;
    let mixer = null;
    /** @type {{ step: (dt: number) => void, dispose: () => void }|null} */
    let ragdoll = null;
    let ragdollToken = 0;
    const clock = new THREE.Clock();
    /** @type {THREE.AnimationClip[]} */
    let glbAnims = [];
    /** @type {THREE.AnimationClip[]} */
    let testAnims = [];
    /** @type {THREE.AnimationClip[]} */
    let clipLibrary = [];
    /** Bone local TRS at load — do not use skeleton.pose() (bakes Armature 0.01 into bones). */
    let bindPoseLocals = [];
    const materialBackup = new Map();
    overlaysRef.current = { helpers: [], scaleMarks: null, scene };

    const resetBindPose = () => {
      restoreBoneBindLocals(root, bindPoseLocals);
    };

    /** Avoid re-stripping the same source clip on every apply. */
    const strippedBySource = new Map();
    let playingKey = null;

    const stopClipsKeepPose = () => {
      if (mixer) mixer.stopAllAction();
      playingKey = null;
    };

    const rebuildClips = () => {
      const extras = Array.isArray(extraClipsRef.current)
        ? extraClipsRef.current.filter(Boolean)
        : [];
      clipLibrary = [...glbAnims, ...testAnims, ...extras];
      strippedBySource.clear();
      playingKey = null;
      applyClip();
    };

    const applyClip = () => {
      // Skip while ragdoll is on or about to start (keeps death pose).
      if (!mixer || !root || ragdoll || ragdollWantedRef.current) return;
      const name = playClipRef.current;
      const strip = Boolean(disableRootMotionRef.current);
      const nextKey = name ? `${name}|${strip ? '1' : '0'}` : null;
      if (nextKey && nextKey === playingKey) return;
      mixer.stopAllAction();
      resetBindPose();
      playingKey = null;
      if (!name) return;
      const source = clipLibrary.find((c) => c.name === name);
      if (!source) return;
      let clip = source;
      if (strip) {
        clip = strippedBySource.get(source);
        if (!clip) {
          clip = stripRootMotionFromClip(source);
          strippedBySource.set(source, clip);
        }
      }
      const action = mixer.clipAction(clip);
      action.reset();
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
      action.play();
      playingKey = nextKey;
    };

    const attachRagdollHelpers = (sim) => {
      if (!sim?.helpers || !scene) return;
      scene.add(sim.helpers);
      sim.setHelpersVisible?.(Boolean(ragdollShowCollisionRef.current));
    };

    const startRagdoll = async () => {
      stopClipsKeepPose();
      const token = ++ragdollToken;
      root.updateMatrixWorld(true);
      const sim = await createPreviewRagdoll(root, {
        settings: ragdollSettingsRef.current,
      });
      if (disposed || token !== ragdollToken || !ragdollWantedRef.current) {
        sim?.dispose();
        return;
      }
      ragdoll = sim;
      attachRagdollHelpers(sim);
      sim.setSimulationSpeed?.(ragdollSimSpeedRef.current);
    };

    const setRagdoll = async (wanted) => {
      if (!root || disposed) return;
      if (wanted) {
        if (ragdoll) return;
        await startRagdoll();
        return;
      }
      ragdollToken += 1;
      if (ragdoll) {
        ragdoll.dispose();
        ragdoll = null;
      }
      resetBindPose();
      applyClip();
    };

    const rebuildRagdoll = async () => {
      if (!root || disposed || !ragdollWantedRef.current) return;
      // Only retune / restart an existing limp (initial enable is setRagdoll).
      if (!ragdoll) return;
      ragdoll.dispose();
      ragdoll = null;
      // The old sim left bones in its collapsed pose; rebuilding from that pose spawns every
      // capsule in a clump (looked like "collapsing into himself" on every restart / tweak).
      resetBindPose();
      await startRagdoll();
    };

    const setRagdollHelpersVisible = (visible) => {
      ragdollShowCollisionRef.current = Boolean(visible);
      ragdoll?.setHelpersVisible?.(Boolean(visible));
    };

    const setRagdollSimulationSpeed = (speed) => {
      ragdoll?.setSimulationSpeed?.(speed);
    };

    const applyOverlays = () => {
      const { helpers, scaleMarks } = overlaysRef.current;
      const rigOn = showRigRef.current;
      for (const h of helpers) h.visible = rigOn;
      if (scaleMarks) scaleMarks.visible = showScaleMarksRef.current;
    };

    const applyViewMode = () => {
      if (!root) return;
      const mode = viewModeRef.current;
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat, i) => {
          if (!mat) return;
          const keyId = `${obj.uuid}:${i}`;
          if (!materialBackup.has(keyId)) {
            materialBackup.set(keyId, {
              map: mat.map || null,
              normalMap: mat.normalMap || null,
              roughnessMap: mat.roughnessMap || null,
              metalnessMap: mat.metalnessMap || null,
              color: mat.color?.clone?.() || null,
              wireframe: Boolean(mat.wireframe),
            });
          }
          const bak = materialBackup.get(keyId);
          if (mode === 'wireframe') {
            mat.wireframe = true;
            mat.map = null;
            mat.normalMap = null;
            mat.roughnessMap = null;
            mat.metalnessMap = null;
            if (mat.color) mat.color.set(0x9ec5ff);
          } else if (mode === 'untextured') {
            mat.wireframe = false;
            mat.map = null;
            mat.normalMap = null;
            mat.roughnessMap = null;
            mat.metalnessMap = null;
            if (mat.color) mat.color.set(0xc8cdd5);
          } else {
            mat.wireframe = bak.wireframe;
            mat.map = bak.map;
            mat.normalMap = bak.normalMap;
            mat.roughnessMap = bak.roughnessMap;
            mat.metalnessMap = bak.metalnessMap;
            if (mat.color && bak.color) mat.color.copy(bak.color);
          }
          mat.needsUpdate = true;
        });
      });
    };

    const fit = (object) => {
      const box = computePreviewBounds(object);
      const size = new THREE.Vector3();
      if (!box.isEmpty()) {
        box.getSize(size);
      } else {
        size.set(1, 1, 1);
      }
      // Always stand on the GridHelper plane (y = 0) — Characters, Animation, Meshy.
      groundObjectToFloor(object, 0);
      object.updateMatrixWorld(true);
      const framed = computePreviewBounds(object);
      const framedSize = new THREE.Vector3();
      if (!framed.isEmpty()) framed.getSize(framedSize);
      else framedSize.copy(size);
      const midY = framed.isEmpty() ? size.y * 0.5 : (framed.min.y + framed.max.y) * 0.5;
      const maxDim = Math.max(framedSize.x, framedSize.y, framedSize.z, 0.001);
      const dist = Math.min(maxDim * 2.2, 40);
      camera.position.set(dist, midY + dist * 0.45, dist);
      camera.near = Math.max(0.01, dist / 200);
      camera.far = Math.max(5000, dist * 20);
      camera.updateProjectionMatrix();
      controls.target.set(0, midY, 0);
      controls.update();
      return {
        size: framedSize,
        maxDim,
        floorY: framed.isEmpty() ? 0 : framed.min.y,
      };
    };

    const resize = () => {
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 200;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const tick = () => {
      const intensity = lightRef.current;
      const skyOn = showSkyRigRef.current;
      if (skyOn !== skyRig.enabled) skyRig.setEnabled(skyOn);
      skyRig.setGroundAlways(showGroundRef.current);
      skyRig.setLight(intensity);
      syncShadows();
      const wantSky = skyRef.current;
      if (wantSky !== appliedSky) {
        skyHandle?.dispose();
        skyHandle = wantSky === DEFAULT_PREVIEW_SKY ? null : applyPreviewSky(renderer, scene, wantSky);
        skyRig.setExternalSky(Boolean(skyHandle));
        appliedSky = wantSky;
      }
      skyRig.setGroundColor(skyHandle?.definition.groundColor);
      if (skyHandle) setPreviewSkyRotation(scene, skyHandle.rotated(skyRotationRef.current));
      if (skyOn) {
        ambient.intensity = 0.4;
        fill.intensity = 0.22;
      } else if (skyHandle) {
        // The sky sets the light colours and puts the key where its sun or moon is.
        applySkyLights({ ambient, key, fill }, skyHandle.lighting, skyHandle.rotated(skyRotationRef.current));
        ambient.intensity *= intensity;
        key.intensity *= intensity;
        fill.intensity *= intensity;
      } else {
        ambient.intensity = 0.35 * intensity;
        key.intensity = 0.95 * intensity;
        key.position.copy(keyHome);
        fill.intensity = 0.35 * intensity;
      }
      const damp = orbitDampingFromFloatiness(previewOrbitLagRef.current);
      controls.enableDamping = damp.enableDamping;
      controls.dampingFactor = damp.dampingFactor;
      const dt = clock.getDelta();
      if (ragdoll) ragdoll.step(dt);
      else if (mixer) mixer.update(dt);
      controls.update();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    (async () => {
      try {
        const loaded = await cloneLoadedMesh(url);
        if (!loaded?.root || disposed) {
          if (loaded?.root) disposeObjectTree(loaded.root);
          return;
        }
        root = loaded.root;
        scene.add(root);
        syncShadows();
        const dims = fit(root);
        applyViewMode();

        if (disposed) return;
        const skinned = meshHasSkeleton(root);
        setHasSkeleton(skinned);
        onHasSkeletonRef.current?.(skinned);
        if (enableRigOverlay && skinned) {
          const helpers = createSkeletonHelpers(root);
          for (const h of helpers) {
            h.visible = showRigRef.current;
            scene.add(h);
          }
          overlaysRef.current.helpers = helpers;
        }

        if (enableScaleMarks) {
          // Marks are absolute meters above the grid floor (y = 0), not AABB mid.
          const marks = createScaleMarksGroup(0);
          marks.visible = showScaleMarksRef.current;
          scene.add(marks);
          overlaysRef.current.scaleMarks = marks;
        }
        applyOverlays();

        const full = await loadGltfScene(url).catch(() => null);
        glbAnims = full?.animations || [];
        // Capture locals before building procedural clips (they read bind quats).
        bindPoseLocals = captureBoneBindLocals(root);
        testAnims = skinned ? createPreviewTestClips(root) : [];
        mixer = new THREE.AnimationMixer(root);
        root.traverse((obj) => {
          if (obj.isSkinnedMesh) obj.frustumCulled = false;
        });
        rebuildClips();

        const inspected = inspectGltf(root, full?.meta, dims);
        setStats(inspected);
        onStats?.(inspected);

        if (ragdollWantedRef.current) {
          void setRagdoll(true);
        }
      } catch (err) {
        setStats({ error: err.message || String(err) });
      }
    })();

    const onMode = () => applyViewMode();
    canvas._bbApplyViewMode = onMode;
    canvas._bbApplyOverlays = applyOverlays;
    canvas._bbApplyClip = applyClip;
    canvas._bbRebuildClips = rebuildClips;
    canvas._bbSetRagdoll = setRagdoll;
    canvas._bbRebuildRagdoll = rebuildRagdoll;
    canvas._bbSetRagdollHelpersVisible = setRagdollHelpersVisible;
    canvas._bbSetRagdollSimulationSpeed = setRagdollSimulationSpeed;
    canvas._bbRagdollDebug = () => ragdoll?.debugSnapshot?.() ?? null;
    canvas._bbSetGrid = replaceGrid;

    return () => {
      disposed = true;
      ragdollToken += 1;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      const { helpers, scaleMarks } = overlaysRef.current;
      for (const h of helpers) {
        scene.remove(h);
        disposeOverlayObject(h);
      }
      if (scaleMarks) {
        scene.remove(scaleMarks);
        disposeOverlayObject(scaleMarks);
      }
      overlaysRef.current = { helpers: [], scaleMarks: null, scene: null };
      canvas._bbApplyClip = null;
      canvas._bbRebuildClips = null;
      canvas._bbSetRagdoll = null;
      canvas._bbRebuildRagdoll = null;
      canvas._bbSetRagdollHelpersVisible = null;
      canvas._bbSetRagdollSimulationSpeed = null;
      canvas._bbRagdollDebug = null;
      canvas._bbSetGrid = null;
      if (ragdoll) {
        ragdoll.dispose();
        ragdoll = null;
      }
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(root);
        mixer = null;
      }
      if (root) {
        scene.remove(root);
        disposeObjectTree(root);
      }
      skyHandle?.dispose();
      skyHandle = null;
      skyRig.dispose();
      if (grid) {
        scene.remove(grid);
        grid.geometry?.dispose?.();
        if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose?.());
        else grid.material?.dispose?.();
      }
      renderer.dispose();
      materialBackup.clear();
    };
  }, [url, onStats, enableRigOverlay, enableScaleMarks]);

  useEffect(() => {
    canvasRef.current?._bbApplyViewMode?.();
  }, [viewMode]);

  useEffect(() => {
    canvasRef.current?._bbApplyOverlays?.();
  }, [showRig, showScaleMarks]);

  useEffect(() => {
    canvasRef.current?._bbSetGrid?.(gridSize);
  }, [gridSize]);

  const bumpFocus = () => {
    canvasRef.current?.dispatchEvent(new Event('bb-focus'));
  };

  return (
    <div className={`bb-meshy-preview${showChrome ? '' : ' bb-meshy-preview--stage-only'}`}>
      {showChrome && (
        <MeshyPreviewToolbar
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          light={light}
          onLightChange={setLight}
          referenceUrl={referenceUrl}
          showRef={showRef}
          onShowRefChange={setShowRef}
          enableRigOverlay={enableRigOverlay && rigChrome}
          showRig={showRig}
          onShowRigChange={setShowRig}
          hasSkeleton={hasSkeleton}
          enableScaleMarks={enableScaleMarks && scaleMarksChrome}
          showScaleMarks={showScaleMarks}
          onShowScaleMarksChange={setShowScaleMarks}
          showSkyRig={showSkyRig}
          enableSkyBox={enableSkyBox}
          sky={sky}
          onSkyChange={setSkyState}
          skyRotation={skyRotation}
          onSkyRotationChange={setSkyRotation}
          onFocus={bumpFocus}
        />
      )}
      {showChrome && enableScaleMarks && scaleMarksChrome && (
        <MeshyPreviewScaleLegend visible={showScaleMarks} />
      )}
      <div className="bb-meshy-preview__stage">
        <canvas ref={canvasRef} className="bb-meshy-preview__canvas" />
        {showRef && referenceUrl && (
          <div className="bb-meshy-preview__ref">
            <img
              src={referenceUrl}
              alt="Source reference"
              draggable={false}
              onContextMenu={suppressNativeImageMenu}
            />
          </div>
        )}
      </div>
      {showChrome && <MeshyPreviewStats stats={stats} />}
    </div>
  );
}

function inspectGltf(root, meta, dims) {
  let triangles = 0;
  let vertices = 0;
  let meshes = 0;
  const materials = new Set();
  const textures = new Set();
  const maps = new Set();

  root.traverse((obj) => {
    if (!obj.isMesh) return;
    meshes += 1;
    const geo = obj.geometry;
    if (geo) {
      const idx = geo.index;
      const pos = geo.attributes?.position;
      if (idx) triangles += idx.count / 3;
      else if (pos) triangles += pos.count / 3;
      if (pos) vertices += pos.count;
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    mats.forEach((mat) => {
      if (!mat) return;
      materials.add(mat.uuid);
      for (const [slot, label] of [
        ['map', 'baseColor'],
        ['normalMap', 'normal'],
        ['roughnessMap', 'roughness'],
        ['metalnessMap', 'metalness'],
        ['emissiveMap', 'emissive'],
        ['aoMap', 'ao'],
      ]) {
        if (mat[slot]) {
          textures.add(mat[slot].uuid || mat[slot].id || label);
          maps.add(label);
        }
      }
    });
  });

  return {
    triangles: Math.round(triangles),
    vertices: Math.round(vertices),
    meshes,
    materials: materials.size,
    textures: textures.size,
    maps: [...maps],
    sizeMeters: dims?.size
      ? { x: dims.size.x, y: dims.size.y, z: dims.size.z }
      : meta?.boundingBoxMeters || null,
    fileBytes: meta?.bytes ?? null,
  };
}

