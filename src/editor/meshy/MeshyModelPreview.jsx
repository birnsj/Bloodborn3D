import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { cloneLoadedMesh, loadGltfScene } from '../../runtime/meshLoader.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';
import { characterHeightOverridesFromSettings } from '../../core/characterHeightPresets.js';
import {
  orbitDampingFromFloatiness,
} from '../editorSettingsPrefs.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { createPreviewGridHelper } from '../../runtime/previewGrid.js';
import { createPreviewSkyRig } from '../../runtime/previewSkyRig.js';
import { applyPreviewSky, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import {
  DEFAULT_PREVIEW_SKY,
  isPreviewSkyNone,
} from '../materials/previewDisplayOptions.js';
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
  scaleObjectToStandingHeight,
} from './modelPreviewOverlays.js';
import {
  MeshyPreviewScaleLegend,
  MeshyPreviewStats,
  MeshyPreviewToolbar,
} from './meshyPreviewChrome.jsx';
import {
  extractPreviewMaterialMaps,
  waitForPreviewMaterialMaps,
} from './extractPreviewMaterialMaps.js';
import { PreviewMaterialMapsStrip } from './PreviewMaterialMapsStrip.jsx';
import { buildPreviewScaleMarks } from './previewScaleMarks.js';
import {
  attachPreviewLevelCamera,
  configurePreviewOrbitClassic,
} from '../preview/previewLevelCamera.js';
import { createPreviewMultiViewportHost } from '../preview/attachPreviewMultiViewport.js';
import { usePreviewMultiViewport } from '../preview/usePreviewMultiViewport.js';
import { ViewportLayout } from '../viewport/ViewportLayout.jsx';
import { createPreviewTestClips } from './previewTestClips.js';
import {
  createPreviewRagdoll,
  diagnoseRagdollSetup,
  ragdollSettingsKey,
} from './previewRagdoll.js';
import { stripRootMotionFromClip } from './stripRootMotion.js';
import { adaptClipTracksToSkeleton } from './adaptClipToSkeleton.js';
import { detectSkeletonRigFromRoot } from './detectSkeletonRig.js';
import {
  applySkinWeightVisualization,
  clearSkinWeightVisualization,
  setSkinWeightWireframe,
} from './skinWeightOverlay.js';
import {
  createFootPlantIk,
  findPrimarySkinnedMesh,
} from './footPlantIk.js';

/** Fixed view height for Age-fit characters (just above an Adult, so Age changes don't move the camera). */
const CHARACTER_FRAME_HEIGHT_METERS = 1.9;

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
  /**
   * When true, Animation Editor drives play/pause/seek/loop (no auto-loop on select).
   * Characters / Meshy keep the default false (auto-play looping).
   */
  playbackControlled = false,
  /** Controlled: whether the active clip is advancing. */
  playbackPlaying = false,
  /** Controlled: loop the clip (default true). */
  playbackLoop = true,
  /**
   * Controlled: when set, play only inside [start, end] (seconds).
   * Loop wraps to start; without Loop, playback pauses at end.
   */
  playbackRange = null,
  /** Controlled: bump with a new time to seek (seconds). */
  playbackSeek = null,
  /** Controlled: (timeSeconds, durationSeconds) each frame / after seek. */
  onPlaybackTime = null,
  /** Controlled: preview may request pause (e.g. hit Out with Loop off). */
  onPlaybackPlayingChange = null,
  /** Lock Hips XZ to the first key so locomotion stays in place. */
  disableRootMotion = false,
  /** Plant feet on the preview ground plane via CCD IK (editor preview only). */
  plantFeet = false,
  /** Per-side foot plant (when plantFeet is on). */
  plantLeft = true,
  plantRight = true,
  /** Feet IK strength 0–1 (when plantFeet is on). */
  plantFeetBlend = 1,
  /** Meters added to the ground plane y for foot plant. */
  plantFloorOffset = 0,
  /** Hand reach IK toward a chest-forward target. */
  plantHands = false,
  plantHandLeft = true,
  plantHandRight = true,
  /** Hands IK strength 0–1. */
  plantHandsBlend = 1,
  /** Head look-at toward the preview camera. */
  lookAt = false,
  /** Look-at IK strength 0–1. */
  lookAtBlend = 1,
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
  /** Called when Enable ragdoll cannot build a sim (bone mismatch, etc.). */
  onRagdollFailed = null,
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
  /** Skin-weight vertex colors (Characters / Animation Show Weights). */
  showWeights: showWeightsProp = false,
  showScaleMarks: showScaleMarksProp,
  onShowScaleMarksChange = null,
  /** Unused by the preview; the bar Sky checkbox drives the sky id instead. */
  showSkyRig = false,
  /** Show the Sky Box picker + Rotate slider (display only, never saved). */
  enableSkyBox = false,
  /** Host-controlled Sky Box id / rotation (picker lives in the host's inspector). */
  sky: skyProp,
  onSkyChange = null,
  skyRotation: skyRotationProp,
  onSkyRotationChange = null,
  /** Bump to re-frame the camera (Focus). */
  focusNonce = 0,
  /**
   * Extra +Y yaw (radians) applied after load, before floor fit.
   * Tripo characters bake −90° (face X → face Z) to match Meshy; preview delta
   * is only for older facing versions until recover migrates.
   */
  modelYawRadians = 0,
  /**
   * Character Age standing stature (meters). When set, the preview uniform-scales
   * the mesh so AABB height matches — eyes land on the Age eye mark (same contract
   * as Import / Tripo bake). Null/0 = leave authored scale (props / raw props).
   */
  fitStandingHeightMeters = null,
  /** Editor units; when omitted, follows the shared Level/Characters grid size. */
  gridSize: gridSizeProp,
  /** Floor grid visibility (Animation Show Grid checkbox; default on). */
  showGrid = true,
  /**
   * Classic LMB orbit (Measuring Rig bar Orbit checkbox). Off = Level-like camera.
   */
  classicOrbit = false,
  /**
   * When true, show albedo / normal / roughness / metallic / etc.
   * under the orbit view. Results hosts set this false and use onMaterialMaps
   * to place a collapsible strip above Staging instead.
   */
  showMaterialMaps = true,
  /** Receives the extracted map list (all slots; missing have url null). */
  onMaterialMaps = null,
  /**
   * When set (PREVIEW_VIEWPORT_STORAGE.*), Level-style multi-pane scissor + layout
   * buttons on this preview. Omit for single-camera Meshy results hosts.
   */
  multiViewportStorageKey = null,
}) {
  const multiVp = usePreviewMultiViewport(multiViewportStorageKey);
  const multiVpHost = multiVp.hostAccess;
  const { gridSize: editorGridSize } = useEditor();

  const gridSize = gridSizeProp ?? editorGridSize ?? 25;
  const { settings: editorSettings } = useEditorSettings();
  const previewOrbitLagRef = useRef(editorSettings.previewOrbitLag ?? 0);
  previewOrbitLagRef.current = editorSettings.previewOrbitLag ?? 0;
  const classicOrbitRef = useRef(Boolean(classicOrbit));
  useEffect(() => {
    classicOrbitRef.current = Boolean(classicOrbit);
  }, [classicOrbit]);
  const fitStandingHeightRef = useRef(Number(fitStandingHeightMeters) || 0);
  useEffect(() => {
    fitStandingHeightRef.current = Number(fitStandingHeightMeters) || 0;
  }, [fitStandingHeightMeters]);
  // Yaw and the material-map strip are applied in place (see the effects below the
  // scene effect), so toggling them no longer rebuilds the WebGL context.
  const modelYawRef = useRef(modelYawRadians);
  const showMaterialMapsRef = useRef(showMaterialMaps);
  const scaleMarksSpec = useMemo(
    () => buildPreviewScaleMarks(characterHeightOverridesFromSettings(editorSettings)),
    [editorSettings],
  );
  const scaleMarksSpecRef = useRef(scaleMarksSpec);
  useEffect(() => {
    scaleMarksSpecRef.current = scaleMarksSpec;
  }, [scaleMarksSpec]);
  const canvasRef = useRef(null);
  const [viewModeState, setViewModeState] = useState('textured');
  const [lightState, setLightState] = useState(lightIntensity);
  const [showRefState, setShowRefState] = useState(Boolean(referenceUrl));
  const [showRigState, setShowRigState] = useState(Boolean(enableRigOverlay));
  const [showScaleMarksState, setShowScaleMarksState] = useState(Boolean(enableScaleMarks));
  const [hasSkeleton, setHasSkeleton] = useState(false);
  const [stats, setStats] = useState(null);
  const [materialMaps, setMaterialMaps] = useState([]);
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
  const showWeights = Boolean(showWeightsProp);
  const showScaleMarks = showScaleMarksProp ?? showScaleMarksState;
  const setShowScaleMarks = onShowScaleMarksChange ?? setShowScaleMarksState;
  const viewModeRef = useRef(viewMode);
  const lightRef = useRef(light);
  const showRigRef = useRef(Boolean(enableRigOverlay));
  const showWeightsRef = useRef(false);
  const showScaleMarksRef = useRef(Boolean(enableScaleMarks));
  const skyRef = useRef(sky);
  const skyRotationRef = useRef(skyRotation);
  const playClipRef = useRef(playClipName);
  const disableRootMotionRef = useRef(Boolean(disableRootMotion));
  const previewIkRef = useRef({
    plantFeet: Boolean(plantFeet),
    plantLeft: plantLeft !== false,
    plantRight: plantRight !== false,
    plantFeetBlend: Number.isFinite(Number(plantFeetBlend)) ? Number(plantFeetBlend) : 1,
    plantFloorOffset: Number.isFinite(Number(plantFloorOffset)) ? Number(plantFloorOffset) : 0,
    plantHands: Boolean(plantHands),
    plantHandLeft: plantHandLeft !== false,
    plantHandRight: plantHandRight !== false,
    plantHandsBlend: Number.isFinite(Number(plantHandsBlend)) ? Number(plantHandsBlend) : 1,
    lookAt: Boolean(lookAt),
    lookAtBlend: Number.isFinite(Number(lookAtBlend)) ? Number(lookAtBlend) : 1,
  });
  const extraClipsRef = useRef(extraClips);
  const playbackControlledRef = useRef(Boolean(playbackControlled));
  const playbackPlayingRef = useRef(Boolean(playbackPlaying));
  const playbackLoopRef = useRef(playbackLoop !== false);
  const playbackRangeRef = useRef(null);
  const onPlaybackTimeRef = useRef(onPlaybackTime);
  const onPlaybackPlayingChangeRef = useRef(onPlaybackPlayingChange);
  const onHasSkeletonRef = useRef(onHasSkeleton);
  const onMaterialMapsRef = useRef(onMaterialMaps);
  const onRagdollFailedRef = useRef(onRagdollFailed);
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
  useEffect(() => { showWeightsRef.current = showWeights; }, [showWeights]);
  useEffect(() => { showScaleMarksRef.current = showScaleMarks; }, [showScaleMarks]);
  useEffect(() => { skyRef.current = sky; }, [sky]);
  useEffect(() => { skyRotationRef.current = skyRotation; }, [skyRotation]);
  useEffect(() => { onHasSkeletonRef.current = onHasSkeleton; }, [onHasSkeleton]);
  useEffect(() => { onMaterialMapsRef.current = onMaterialMaps; }, [onMaterialMaps]);
  useEffect(() => { onRagdollFailedRef.current = onRagdollFailed; }, [onRagdollFailed]);
  useEffect(() => {
    playClipRef.current = playClipName;
    canvasRef.current?._bbApplyClip?.();
  }, [playClipName]);
  useEffect(() => {
    disableRootMotionRef.current = Boolean(disableRootMotion);
    canvasRef.current?._bbApplyClip?.();
  }, [disableRootMotion]);
  useEffect(() => {
    previewIkRef.current = {
      plantFeet: Boolean(plantFeet),
      plantLeft: plantLeft !== false,
      plantRight: plantRight !== false,
      plantFeetBlend: Number.isFinite(Number(plantFeetBlend)) ? Number(plantFeetBlend) : 1,
      plantFloorOffset: Number.isFinite(Number(plantFloorOffset)) ? Number(plantFloorOffset) : 0,
      plantHands: Boolean(plantHands),
      plantHandLeft: plantHandLeft !== false,
      plantHandRight: plantHandRight !== false,
      plantHandsBlend: Number.isFinite(Number(plantHandsBlend)) ? Number(plantHandsBlend) : 1,
      lookAt: Boolean(lookAt),
      lookAtBlend: Number.isFinite(Number(lookAtBlend)) ? Number(lookAtBlend) : 1,
    };
  }, [
    plantFeet,
    plantLeft,
    plantRight,
    plantFeetBlend,
    plantFloorOffset,
    plantHands,
    plantHandLeft,
    plantHandRight,
    plantHandsBlend,
    lookAt,
    lookAtBlend,
  ]);
  useEffect(() => {
    extraClipsRef.current = extraClips;
    canvasRef.current?._bbRebuildClips?.();
  }, [extraClips]);
  useEffect(() => {
    playbackControlledRef.current = Boolean(playbackControlled);
    canvasRef.current?._bbApplyClip?.();
  }, [playbackControlled]);
  useEffect(() => {
    playbackPlayingRef.current = Boolean(playbackPlaying);
    canvasRef.current?._bbSetPlaybackPlaying?.(Boolean(playbackPlaying));
  }, [playbackPlaying]);
  useEffect(() => {
    playbackLoopRef.current = playbackLoop !== false;
    canvasRef.current?._bbSetPlaybackLoop?.(playbackLoop !== false);
  }, [playbackLoop]);
  useEffect(() => {
    const start = Number(playbackRange?.start);
    const end = Number(playbackRange?.end);
    playbackRangeRef.current = Number.isFinite(start) && Number.isFinite(end) && end > start + 1e-4
      ? { start, end }
      : null;
    canvasRef.current?._bbSetPlaybackRange?.(playbackRangeRef.current);
  }, [playbackRange]);
  useEffect(() => {
    onPlaybackTimeRef.current = onPlaybackTime;
  }, [onPlaybackTime]);
  useEffect(() => {
    onPlaybackPlayingChangeRef.current = onPlaybackPlayingChange;
  }, [onPlaybackPlayingChange]);
  useEffect(() => {
    if (playbackSeek == null) return;
    const t = Number(playbackSeek.time);
    if (!Number.isFinite(t)) return;
    canvasRef.current?._bbSeekPlayback?.(t);
  }, [playbackSeek]);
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
    setMaterialMaps([]);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141820);

    // Far plane must clear character framing; skinned Meshy AABBs used to inflate to ~90 m.
    let camera = new THREE.PerspectiveCamera(45, 1, 0.01, 5000);
    camera.position.set(1.8, 1.4, 2.2);

    const controls = new OrbitControls(camera, canvas);
    {
      const damp = orbitDampingFromFloatiness(previewOrbitLagRef.current);
      controls.enableDamping = damp.enableDamping;
      controls.dampingFactor = damp.dampingFactor;
    }
    controls.target.set(0, 0.4, 0);
    // Level-like by default; bar Orbit checkbox switches to classic LMB orbit.
    let previewCam = null;
    let classicOrbitOn = null;
    const bindPreviewCam = (classic) => {
      previewCam?.dispose?.();
      // Multi-pane rebind swaps controls.object to the active pane camera — follow that,
      // not the scene-setup camera, or Level-like freelook/WASD drive the wrong lens.
      const cam = controls.object?.isPerspectiveCamera ? controls.object : camera;
      if (cam?.isPerspectiveCamera) camera = cam;
      if (classic) {
        configurePreviewOrbitClassic(controls, {
          keepDamping: Boolean(controls.enableDamping),
        });
        previewCam = {
          update: () => { controls.update(); },
          renderOverlay: () => {},
          dispose: () => {},
        };
      } else {
        previewCam = attachPreviewLevelCamera({ camera: cam, canvas, controls, renderer });
      }
      classicOrbitOn = classic;
    };
    bindPreviewCam(Boolean(classicOrbitRef.current));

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
    // applySkyLights always writes rim; this preview has no rim lamp (Characters uses the same stub).
    const unusedRim = { intensity: 0 };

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
      renderer.shadowMap.enabled = true;
      key.castShadow = true;
      skyRig.setGroundReceivesShadow(true);
      applyRootShadows(true);
    };

    let gridWanted = true;
    let grid = createPreviewGridHelper(25, {
      extentMeters: 4,
      colorCenter: 0x3a4555,
      colorGrid: 0x2a3038,
    });
    grid.visible = gridWanted;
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
      grid.visible = gridWanted;
      scene.add(grid);
    };

    let root = null;
    let raf = 0;
    let disposed = false;
    let mixer = null;
    /** @type {{ step: (dt: number) => void, dispose: () => void }|null} */
    let ragdoll = null;
    let ragdollToken = 0;
    /** @type {{ update: () => void, dispose: () => void }|null} */
    let footPlant = null;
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
    overlaysRef.current = { helpers: [], scaleMarks: null, scene, weightHandle: null };

    const resetBindPose = () => {
      restoreBoneBindLocals(root, bindPoseLocals);
    };

    /** Avoid re-stripping the same source clip on every apply. */
    const strippedBySource = new Map();
    let playingKey = null;
    /** @type {THREE.AnimationAction|null} */
    let activeAction = null;
    let activeDuration = 0;

    const reportPlaybackTime = () => {
      const cb = onPlaybackTimeRef.current;
      if (!cb || !activeAction) return;
      try {
        cb(activeAction.time, activeDuration);
      } catch { /* ignore */ }
    };

    const activePlaybackRange = () => {
      if (!playbackControlledRef.current) return null;
      const range = playbackRangeRef.current;
      if (!range || !(range.end > range.start + 1e-4)) return null;
      return range;
    };

    const configureActionLoop = (action) => {
      if (!action) return;
      // In–Out range is wrapped manually in the render tick.
      if (activePlaybackRange()) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        return;
      }
      const loop = playbackControlledRef.current
        ? playbackLoopRef.current !== false
        : true;
      if (loop) {
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = false;
      } else {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
    };

    const enforcePlaybackRange = () => {
      if (!activeAction || !mixer) return;
      const range = activePlaybackRange();
      if (!range) return;
      const { start, end } = range;
      if (activeAction.time < start - 1e-4) {
        activeAction.time = start;
        mixer.update(0);
        return;
      }
      if (activeAction.time < end - 1e-4) return;
      if (playbackLoopRef.current !== false) {
        const span = end - start;
        let t = start + ((activeAction.time - start) % span);
        if (t >= end - 1e-4) t = start;
        activeAction.time = t;
        activeAction.paused = !playbackPlayingRef.current;
        mixer.update(0);
        return;
      }
      activeAction.time = end;
      activeAction.paused = true;
      mixer.update(0);
      if (playbackPlayingRef.current) {
        playbackPlayingRef.current = false;
        try {
          onPlaybackPlayingChangeRef.current?.(false);
        } catch { /* ignore */ }
      }
    };

    const stopClipsKeepPose = () => {
      if (mixer) mixer.stopAllAction();
      playingKey = null;
      activeAction = null;
      activeDuration = 0;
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
      const controlled = Boolean(playbackControlledRef.current);
      const nextKey = name
        ? `${name}|${strip ? '1' : '0'}|${controlled ? 'c' : 'a'}`
        : null;
      if (nextKey && nextKey === playingKey) return;
      mixer.stopAllAction();
      resetBindPose();
      playingKey = null;
      activeAction = null;
      activeDuration = 0;
      if (!name) {
        reportPlaybackTime();
        return;
      }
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
      // Meshy cm position tracks on Tripo meter bones (shared names) smear the skin.
      clip = adaptClipTracksToSkeleton(clip, root);
      const action = mixer.clipAction(clip);
      action.reset();
      configureActionLoop(action);
      action.play();
      if (controlled && !playbackPlayingRef.current) {
        action.paused = true;
        action.time = 0;
        mixer.update(0);
      }
      activeAction = action;
      activeDuration = Number(clip.duration) || 0;
      playingKey = nextKey;
      reportPlaybackTime();
    };

    const setPlaybackPlaying = (playing) => {
      playbackPlayingRef.current = Boolean(playing);
      if (!activeAction) return;
      const range = activePlaybackRange();
      if (playbackPlayingRef.current && range) {
        if (activeAction.time < range.start - 1e-4
          || activeAction.time >= range.end - 1e-4) {
          activeAction.time = range.start;
          mixer.update(0);
        }
      } else if (playbackPlayingRef.current && activeAction.time >= activeDuration - 1e-4
        && !playbackLoopRef.current) {
        activeAction.reset();
        activeAction.play();
      }
      activeAction.paused = !playbackPlayingRef.current;
      if (playbackPlayingRef.current) reportPlaybackTime();
    };

    const setPlaybackLoop = (loop) => {
      playbackLoopRef.current = Boolean(loop);
      configureActionLoop(activeAction);
    };

    const setPlaybackRange = (range) => {
      const start = Number(range?.start);
      const end = Number(range?.end);
      playbackRangeRef.current = Number.isFinite(start) && Number.isFinite(end) && end > start + 1e-4
        ? { start, end }
        : null;
      configureActionLoop(activeAction);
      if (playbackPlayingRef.current) enforcePlaybackRange();
      reportPlaybackTime();
    };

    const seekPlayback = (timeSeconds) => {
      if (!activeAction || !mixer) return;
      const dur = activeDuration > 0 ? activeDuration : 0;
      let t = Math.max(0, Number(timeSeconds) || 0);
      if (dur > 0) t = Math.min(t, dur);
      activeAction.time = t;
      activeAction.paused = !playbackPlayingRef.current;
      mixer.update(0);
      if (playbackPlayingRef.current) enforcePlaybackRange();
      reportPlaybackTime();
    };

    const attachRagdollHelpers = (sim) => {
      if (!sim?.helpers || !scene) return;
      scene.add(sim.helpers);
      sim.setHelpersVisible?.(Boolean(ragdollShowCollisionRef.current));
    };

    const reportRagdollFailure = (message) => {
      const text = String(message || 'Could not start ragdoll.');
      try {
        onRagdollFailedRef.current?.(text);
      } catch {
        /* host alert must not kill the preview loop */
      }
    };

    const startRagdoll = async () => {
      stopClipsKeepPose();
      const token = ++ragdollToken;
      root.updateMatrixWorld(true);
      let sim = null;
      try {
        sim = await createPreviewRagdoll(root, {
          settings: ragdollSettingsRef.current,
        });
      } catch (err) {
        if (!disposed && token === ragdollToken && ragdollWantedRef.current) {
          reportRagdollFailure(err?.message || String(err));
        }
        return;
      }
      if (disposed || token !== ragdollToken || !ragdollWantedRef.current) {
        sim?.dispose();
        return;
      }
      if (!sim) {
        const diag = diagnoseRagdollSetup(root);
        reportRagdollFailure(
          diag.ok
            ? 'Could not start ragdoll.'
            : diag.reason,
        );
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
      // Weight viz owns materials — only toggle its wireframe flag.
      if (showWeightsRef.current) {
        setSkinWeightWireframe(
          overlaysRef.current.weightHandle,
          mode === 'wireframe',
        );
        return;
      }
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((mat, i) => {
          if (!mat) return;
          if (mat.userData?.bbSkinWeightViz) return;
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

    const applyWeights = () => {
      if (!root) return;
      clearSkinWeightVisualization(overlaysRef.current.weightHandle);
      overlaysRef.current.weightHandle = null;
      if (!showWeightsRef.current) {
        applyViewMode();
        return;
      }
      overlaysRef.current.weightHandle = applySkinWeightVisualization(root, {
        wireframe: viewModeRef.current === 'wireframe',
      });
    };

    /** @type {THREE.Vector3|null} */
    let characterBaseScale = null;

    const fit = (object, { frameCamera = true } = {}) => {
      // Reset to post-yaw authored scale before Age fit so Height changes are not cumulative.
      if (characterBaseScale) object.scale.copy(characterBaseScale);
      // Always stand on the GridHelper plane (y = 0) — Characters, Animation, Meshy.
      groundObjectToFloor(object, 0);
      // Age / Height (m): match Import stature so eyes sit on the measuring mark.
      const stature = fitStandingHeightRef.current;
      if (stature > 0.1) {
        scaleObjectToStandingHeight(object, stature);
        groundObjectToFloor(object, 0);
      }
      object.updateMatrixWorld(true);
      const framed = computePreviewBounds(object);
      const framedSize = new THREE.Vector3();
      if (!framed.isEmpty()) framed.getSize(framedSize);
      else framedSize.set(1, 1, 1);
      let midY = framed.isEmpty() ? framedSize.y * 0.5 : (framed.min.y + framed.max.y) * 0.5;
      if (frameCamera) {
        let maxDim = Math.max(framedSize.x, framedSize.y, framedSize.z, 0.001);
        if (stature > 0.1) {
          // Age-fit characters: frame a fixed human-sized view so the grid and
          // measuring marks keep their on-screen size and the character scales
          // against them. Only a character taller than the view widens it.
          const viewHeight = Math.max(CHARACTER_FRAME_HEIGHT_METERS, framedSize.y);
          maxDim = viewHeight;
          midY = viewHeight * 0.5;
        }
        const dist = Math.min(maxDim * 2.2, 40);
        camera.position.set(dist, midY + dist * 0.45, dist);
        camera.near = Math.max(0.01, dist / 200);
        camera.far = Math.max(5000, dist * 20);
        camera.updateProjectionMatrix();
        controls.target.set(0, midY, 0);
        controls.update();
      }
      return {
        size: framedSize,
        maxDim: Math.max(framedSize.x, framedSize.y, framedSize.z, 0.001),
        floorY: framed.isEmpty() ? 0 : framed.min.y,
      };
    };

    const multiHost = createPreviewMultiViewportHost({
      getPrefs: multiVpHost.getPrefs,
      setLivePrefs: multiVpHost.setLivePrefs,
      persistPrefs: multiVpHost.persistPrefs,
      controls,
      getPreviewCam: () => previewCam,
      setPreviewCam: (v) => { previewCam = v; },
      bindPerspectiveCam: bindPreviewCam,
      getClassicOrbitOn: () => classicOrbitOn,
      setClassicOrbitOn: (v) => { classicOrbitOn = v; },
      getClassicOrbitWanted: () => Boolean(classicOrbitRef.current),
    });

    const resize = () => {
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 200;
      multiHost.setSize(w, h);
      renderer.setSize(w, h, false);
      if (multiVpHost.getPrefs()) {
        const next = multiHost.rebind();
        if (next) camera = next;
      } else {
        camera.aspect = w / Math.max(h, 1);
        camera.updateProjectionMatrix();
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onPanePointerDown = (e) => multiHost.onPointerDown(e, canvas);
    canvas.addEventListener('pointerdown', onPanePointerDown);

    const tick = () => {
      const intensity = lightRef.current;
      const wantSky = skyRef.current;
      // Ground stays on. The Sky checkbox only changes `wantSky` (None when off).
      skyRig.setGroundAlways(true);
      if (skyRig.enabled) skyRig.setEnabled(false);
      syncShadows();
      if (wantSky !== appliedSky) {
        skyHandle?.dispose();
        skyHandle = null;
        if (isPreviewSkyNone(wantSky)) {
          skyRig.setExternalSky(false);
          appliedSky = wantSky;
        } else {
          // Retry next frames if the project sky library has not published this id yet.
          const next = applyPreviewSky(renderer, scene, wantSky);
          if (next) {
            skyHandle = next;
            skyRig.setExternalSky(true);
            appliedSky = wantSky;
          } else {
            skyRig.setExternalSky(false);
          }
        }
      } else if (skyHandle) {
        skyRig.setExternalSky(true);
      }
      skyRig.setGroundColor(skyHandle?.definition.groundColor);
      if (skyHandle) setPreviewSkyRotation(scene, skyHandle.rotated(skyRotationRef.current));
      if (skyHandle) {
        applySkyLights(
          { ambient, key, fill, rim: unusedRim },
          skyHandle.lighting,
          skyHandle.rotated(skyRotationRef.current),
        );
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
      if (ragdoll) {
        if (footPlant) {
          footPlant.dispose();
          footPlant = null;
        }
        ragdoll.step(dt);
      } else if (mixer) {
        mixer.update(dt);
        if (playbackControlledRef.current && activeAction && !activeAction.paused) {
          enforcePlaybackRange();
          reportPlaybackTime();
        }
        {
          const ikOpts = previewIkRef.current;
          const ikWanted = Boolean(
            ikOpts.plantFeet || ikOpts.plantHands || ikOpts.lookAt,
          );
          if (ikWanted && root) {
            if (!footPlant) {
              try {
                const skinned = findPrimarySkinnedMesh(root);
                footPlant = skinned
                  ? createFootPlantIk(skinned, { getCamera: () => camera })
                  : null;
              } catch {
                footPlant = null;
              }
            }
            try {
              footPlant?.update(ikOpts);
            } catch {
              /* keep the preview loop alive if a chain fails */
            }
          } else if (footPlant) {
            try {
              footPlant.dispose();
            } catch { /* ignore */ }
            footPlant = null;
          }
        }
      }
      if (multiVpHost.getPrefs()) {
        const next = multiHost.tickPerspectiveOrbit();
        if (multiHost.camera) camera = multiHost.camera;
        void next;
      } else if (Boolean(classicOrbitRef.current) !== classicOrbitOn) {
        bindPreviewCam(Boolean(classicOrbitRef.current));
      }
      previewCam?.update(dt);
      controls.update();
      if (!multiHost.render(renderer, scene)) {
        renderer.render(scene, camera);
      }
      previewCam?.renderOverlay();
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
        if (Number.isFinite(modelYawRef.current) && Math.abs(modelYawRef.current) > 1e-8) {
          root.rotation.y = modelYawRef.current;
        }
        characterBaseScale = root.scale.clone();
        scene.add(root);
        syncShadows();
        const dims = fit(root);
        canvas._bbRefitCharacterHeight = () => {
          if (!root || disposed) return;
          // Keep the camera put: reframing on every Age/Height change made the
          // character look unchanged while the grid and marks appeared to scale.
          const next = fit(root, { frameCamera: false });
          const inspected = inspectGltf(root, null, next);
          setStats(inspected);
          onStats?.(inspected);
        };
        canvas._bbSetModelYaw = (yaw) => {
          if (!root || disposed) return;
          root.rotation.y = Number.isFinite(yaw) ? yaw : 0;
          canvas._bbRefitCharacterHeight?.();
        };
        canvas._bbExtractMaterialMaps = async () => {
          if (!root || disposed) return;
          await waitForPreviewMaterialMaps(root);
          if (!disposed) setMaterialMaps(extractPreviewMaterialMaps(root));
        };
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
          const marks = createScaleMarksGroup(0, scaleMarksSpecRef.current);
          marks.visible = showScaleMarksRef.current;
          scene.add(marks);
          overlaysRef.current.scaleMarks = marks;
        }
        applyOverlays();
        applyWeights();

        canvas._bbRebuildScaleMarks = () => {
          if (!enableScaleMarks || !overlaysRef.current.scene) return;
          const prev = overlaysRef.current.scaleMarks;
          const wasVisible = prev ? prev.visible : showScaleMarksRef.current;
          if (prev) {
            overlaysRef.current.scene.remove(prev);
            disposeOverlayObject(prev);
          }
          const marks = createScaleMarksGroup(0, scaleMarksSpecRef.current);
          marks.visible = wasVisible;
          overlaysRef.current.scene.add(marks);
          overlaysRef.current.scaleMarks = marks;
        };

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
        if (showMaterialMapsRef.current || onMaterialMapsRef.current) {
          await waitForPreviewMaterialMaps(root);
          if (!disposed) {
            const maps = extractPreviewMaterialMaps(root);
            if (showMaterialMapsRef.current) setMaterialMaps(maps);
            onMaterialMapsRef.current?.(maps);
          }
        }

        if (ragdollWantedRef.current) {
          void setRagdoll(true);
        }
      } catch (err) {
        setStats({ error: err.message || String(err) });
        setMaterialMaps([]);
        onMaterialMapsRef.current?.([]);
      }
    })();

    const onMode = () => applyViewMode();
    canvas._bbApplyViewMode = onMode;
    canvas._bbApplyOverlays = applyOverlays;
    canvas._bbApplyWeights = applyWeights;
    canvas._bbApplyClip = applyClip;
    canvas._bbRebuildClips = rebuildClips;
    canvas._bbSetPlaybackPlaying = setPlaybackPlaying;
    canvas._bbSetPlaybackLoop = setPlaybackLoop;
    canvas._bbSetPlaybackRange = setPlaybackRange;
    canvas._bbSeekPlayback = seekPlayback;
    canvas._bbPlayback = {
      play: () => setPlaybackPlaying(true),
      pause: () => setPlaybackPlaying(false),
      stop: () => {
        setPlaybackPlaying(false);
        seekPlayback(0);
      },
      seek: seekPlayback,
      getTime: () => activeAction?.time ?? 0,
      getDuration: () => activeDuration,
      setLoop: setPlaybackLoop,
    };
    canvas._bbSetRagdoll = setRagdoll;
    canvas._bbRebuildRagdoll = rebuildRagdoll;
    canvas._bbSetRagdollHelpersVisible = setRagdollHelpersVisible;
    canvas._bbSetRagdollSimulationSpeed = setRagdollSimulationSpeed;
    canvas._bbRagdollDebug = () => ragdoll?.debugSnapshot?.() ?? null;
    canvas._bbSetGrid = replaceGrid;
    canvas._bbSetGridVisible = (on) => {
      gridWanted = Boolean(on);
      if (grid) grid.visible = gridWanted;
    };

    return () => {
      disposed = true;
      ragdollToken += 1;
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPanePointerDown);
      previewCam?.dispose();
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
      clearSkinWeightVisualization(overlaysRef.current.weightHandle);
      overlaysRef.current = { helpers: [], scaleMarks: null, scene: null, weightHandle: null };
      canvas._bbApplyClip = null;
      canvas._bbApplyWeights = null;
      canvas._bbRebuildClips = null;
      canvas._bbSetPlaybackPlaying = null;
      canvas._bbSetPlaybackLoop = null;
      canvas._bbSetPlaybackRange = null;
      canvas._bbSeekPlayback = null;
      canvas._bbPlayback = null;
      canvas._bbSetRagdoll = null;
      canvas._bbRebuildRagdoll = null;
      canvas._bbSetRagdollHelpersVisible = null;
      canvas._bbSetRagdollSimulationSpeed = null;
      canvas._bbRagdollDebug = null;
      canvas._bbSetGrid = null;
      canvas._bbSetGridVisible = null;
      canvas._bbRefitCharacterHeight = null;
      canvas._bbSetModelYaw = null;
      canvas._bbExtractMaterialMaps = null;
      if (footPlant) {
        footPlant.dispose();
        footPlant = null;
      }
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
      contextGuard.dispose();
      renderer.dispose();
      materialBackup.clear();
      setMaterialMaps([]);
      onMaterialMapsRef.current?.([]);
    };
  }, [url, onStats, enableRigOverlay, enableScaleMarks, multiVpHost]);

  useEffect(() => {
    canvasRef.current?._bbRefitCharacterHeight?.();
  }, [fitStandingHeightMeters]);

  useEffect(() => {
    modelYawRef.current = modelYawRadians;
    canvasRef.current?._bbSetModelYaw?.(modelYawRadians);
  }, [modelYawRadians]);

  useEffect(() => {
    showMaterialMapsRef.current = showMaterialMaps;
    if (showMaterialMaps) void canvasRef.current?._bbExtractMaterialMaps?.();
  }, [showMaterialMaps]);

  useEffect(() => {
    canvasRef.current?._bbApplyViewMode?.();
  }, [viewMode]);

  useEffect(() => {
    canvasRef.current?._bbApplyOverlays?.();
  }, [showRig, showScaleMarks]);

  useEffect(() => {
    canvasRef.current?._bbApplyWeights?.();
  }, [showWeights]);

  useEffect(() => {
    canvasRef.current?._bbSetGrid?.(gridSize);
  }, [gridSize]);

  useEffect(() => {
    canvasRef.current?._bbSetGridVisible?.(showGrid);
  }, [showGrid]);

  useEffect(() => {
    canvasRef.current?._bbRebuildScaleMarks?.();
  }, [scaleMarksSpec]);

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
        <MeshyPreviewScaleLegend visible={showScaleMarks} marks={scaleMarksSpec} />
      )}
      <div
        className="bb-meshy-preview__stage"
        ref={multiVp.enabled ? multiVp.shellRef : undefined}
      >
        {multiVp.enabled && multiVp.prefs ? (
          <ViewportLayout
            prefs={multiVp.prefs}
            shellWidth={multiVp.shellWidth}
            shellHeight={multiVp.shellHeight}
            layoutOnly
            onChangePrefs={multiVp.onChangePrefs}
            onActivatePane={multiVp.onActivatePane}
            onResetCamera={multiVp.onResetCamera}
          />
        ) : null}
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
      {showMaterialMaps && (
        <PreviewMaterialMapsStrip
          maps={materialMaps}
          collapsible
          defaultOpen={false}
          summary="Material maps"
        />
      )}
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

  const rig = detectSkeletonRigFromRoot(root);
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
    rigId: rig.id,
    rigLabel: rig.label,
    boneCount: rig.boneCount,
  };
}

