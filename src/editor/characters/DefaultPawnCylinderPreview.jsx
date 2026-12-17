import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { guardWebGLContext } from '../../runtime/webglContextGuard.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import {
  createDefaultPlayerPawnHierarchy,
  primaryCollisionCapsule,
} from '../../characters/playerPawnHierarchy.js';
import { toMeters } from '../../core/units.js';
import { normalizeWorldPlay } from '../../core/worldPlay.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';
import { cloneLoadedMesh } from '../../runtime/meshLoader.js';
import { orientCharacterMeshForPlay } from '../../runtime/play/attachPlayerMesh.js';
import { seatCharacterMesh } from '../../runtime/play/seatCharacterMesh.js';
import {
  authoredPositionFromPreviewLocal,
  createPawnHierarchyPreview,
  disposePawnHierarchyPreview,
  isPawnPreviewMovable,
  resolvePawnPreviewCameraPose,
} from '../../runtime/play/pawnHierarchyPreview.js';
import { createPreviewGridHelper } from '../../runtime/previewGrid.js';
import { createPreviewSkyRig } from '../../runtime/previewSkyRig.js';
import { applyPreviewSky, applySkyLights, setPreviewSkyRotation } from '../../runtime/previewSky.js';
import { DEFAULT_PREVIEW_SKY, isPreviewSkyNone } from '../materials/previewDisplayOptions.js';
import {
  attachPreviewLevelCamera,
  configurePreviewOrbitClassic,
} from '../preview/previewLevelCamera.js';
import {
  captureBoneBindLocals,
  createScaleMarksGroup,
  createSkeletonHelpers,
  disposeOverlayObject,
  meshHasSkeleton,
  restoreBoneBindLocals,
} from '../meshy/modelPreviewOverlays.js';
import {
  buildStandingRagdollCollisionHelpers,
  createPreviewRagdoll,
  diagnoseRagdollSetup,
  disposeRagdollCollisionHelperGroup,
} from '../meshy/previewRagdoll.js';
import { createPreviewRagdollShotTrace } from './previewRagdollShotTrace.js';
import { attachNavAimPointer } from './previewRagdollAimPick.js';
import { setupRagdollJointEditPreview } from './setupRagdollJointEditPreview.js';
import { usePawnPreviewRagdollEffects } from './usePawnPreviewRagdollEffects.js';
import { suppressNativeImageMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';

/**
 * Full PlayerPawn hierarchy preview — every node (collision, mesh, boom,
 * camera, attachments, sockets) drawn in the Characters display.
 * Pass `play` so boom/camera match the controller mode (eye height, spring arm, iso).
 * Optional `meshUrl` loads the character GLB onto the Mesh node (Play-style feet at floor).
 * Click a node and drag the translate gizmo to author its local position.
 * Ragdoll runs in-place on this canvas so Test / Apply do not remount / jump the camera.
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
  showRig = true,
  showSkyRig = false,
  /** Classic LMB orbit (Measuring Rig bar Orbit). Off = Level-like camera. */
  classicOrbit = false,
  light = 1,
  /** Sky Box preset id + rotation (display only, picked in the Characters inspector). */
  sky = DEFAULT_PREVIEW_SKY,
  skyRotation = 0,
  /** Canvas from CameraViewWindow — Controllers camera live view. */
  cameraViewCanvas = null,
  focusNonce = 0,
  gridSize = 25,
  gridSnap = true,
  rotationSnapDegrees = 5,
  scaleSnapIncrement = 0.1,
  gizmoSpace = 'world',
  /** Characters preview limp (same canvas / camera as the pawn view). */
  ragdollActive = false,
  ragdollSettings = null,
  ragdollRestartNonce = 0,
  ragdollShowCollision = true,
  /** Red aim line from body part along the shove direction (session-only). */
  ragdollShowShotTrace = false,
  /** Aim shove / shot-trace from preview camera look XZ (session-only). */
  ragdollNavAim = false,
  /** Edit ragdoll: pick joints + limit arcs (session-only; no limp on click). */
  ragdollJointEdit = false,
  selectedJointKey = null,
  onSelectJointKey = null,
  ragdollSimulationSpeed = 1,
  ragdollHitNonce = 0,
  ragdollHitSettings = null,
  /** Parent reads `getRagdollNavAimDir` on Apply when Aim mode is on. */
  previewApiRef = null,
  /** Aim mode: left-click (no drag) fires Apply; may pass `{ impulseTarget }`. */
  onRagdollNavAimShoot = null,
  onRagdollFailed = null,
  /** Fired once when limp motion settles after a hit — workspace Reset when Auto reset is on. */
  onRagdollSettled = null,
  /** When false, settle still does not call onRagdollSettled. */
  ragdollAutoReset = true,
}) {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const previewApiPropRef = useRef(previewApiRef);
  const selectedRef = useRef(selectedNodeId);
  const disabledRef = useRef(disabled);
  const onSelectRef = useRef(onSelectNode);
  const onMoveRef = useRef(onMoveNode);
  const playRef = useRef(play);
  const meshUrlRef = useRef(meshUrl);
  const classicOrbitRef = useRef(Boolean(classicOrbit));
  const ragdollWantedRef = useRef(Boolean(ragdollActive));
  const ragdollSettingsRef = useRef(ragdollSettings);
  const ragdollShowCollisionRef = useRef(Boolean(ragdollShowCollision));
  const ragdollShowShotTraceRef = useRef(Boolean(ragdollShowShotTrace));
  const ragdollNavAimRef = useRef(Boolean(ragdollNavAim));
  const ragdollJointEditRef = useRef(Boolean(ragdollJointEdit));
  const selectedJointKeyRef = useRef(selectedJointKey);
  const onSelectJointKeyRef = useRef(onSelectJointKey);
  const ragdollSimSpeedRef = useRef(Number(ragdollSimulationSpeed) || 1);
  const onRagdollFailedRef = useRef(onRagdollFailed);
  const onRagdollSettledRef = useRef(onRagdollSettled);
  const onRagdollNavAimShootRef = useRef(onRagdollNavAimShoot);
  const ragdollAutoResetRef = useRef(ragdollAutoReset !== false);
  /** Latest hit payload — delivered from the preview tick once the limp exists. */
  const pendingHitRef = useRef(null);
  /** Aim-mode hovered part (`impulseTarget` + world pos) for highlight / click. */
  const navAimHoverRef = useRef(null);
  const jointEditHoverRef = useRef(null);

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
    playRef.current = play;
  }, [play]);
  useEffect(() => {
    classicOrbitRef.current = Boolean(classicOrbit);
  }, [classicOrbit]);
  useEffect(() => {
    onRagdollFailedRef.current = onRagdollFailed;
  }, [onRagdollFailed]);
  useEffect(() => {
    onRagdollSettledRef.current = onRagdollSettled;
  }, [onRagdollSettled]);
  useEffect(() => {
    onRagdollNavAimShootRef.current = onRagdollNavAimShoot;
  }, [onRagdollNavAimShoot]);
  useEffect(() => {
    onSelectJointKeyRef.current = onSelectJointKey;
  }, [onSelectJointKey]);
  useEffect(() => {
    selectedJointKeyRef.current = selectedJointKey;
  }, [selectedJointKey]);
  useEffect(() => {
    ragdollAutoResetRef.current = ragdollAutoReset !== false;
  }, [ragdollAutoReset]);
  useEffect(() => {
    ragdollWantedRef.current = Boolean(ragdollActive);
  }, [ragdollActive]);
  useEffect(() => {
    ragdollSettingsRef.current = ragdollSettings;
  }, [ragdollSettings]);
  useEffect(() => {
    ragdollShowCollisionRef.current = Boolean(ragdollShowCollision);
  }, [ragdollShowCollision]);
  useEffect(() => {
    ragdollShowShotTraceRef.current = Boolean(ragdollShowShotTrace);
  }, [ragdollShowShotTrace]);
  useEffect(() => {
    ragdollNavAimRef.current = Boolean(ragdollNavAim);
  }, [ragdollNavAim]);
  useEffect(() => {
    ragdollJointEditRef.current = Boolean(ragdollJointEdit);
  }, [ragdollJointEdit]);
  useEffect(() => {
    previewApiPropRef.current = previewApiRef;
  }, [previewApiRef]);
  useEffect(() => {
    ragdollSimSpeedRef.current = Number(ragdollSimulationSpeed) || 1;
  }, [ragdollSimulationSpeed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    // Capture once — cleanup must not read a later previewApiPropRef.current.
    const parentPreviewApi = previewApiPropRef.current;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    const contextGuard = guardWebGLContext(renderer);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x141820);

    const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 500);
    // Mesh faces −Z (Play forward); start in front so we see the face, not the back.
    camera.position.set(2.2, 1.4, -2.8);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;

    const transform = new TransformControls(camera, canvas);
    transform.setMode('translate');
    // Initial world; live sync via setGizmoSpace / gizmoSpace effect (same shared flag as Level).
    transform.setSpace('world');
    transform.setSize(0.9);
    const transformHelper = transform.getHelper();
    scene.add(transformHelper);

    // Level-like by default; bar Orbit checkbox switches to classic LMB orbit.
    let previewCam = null;
    let classicOrbitOn = null;
    const bindPreviewCam = (classic) => {
      previewCam?.dispose?.();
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
        previewCam = attachPreviewLevelCamera({
          camera,
          canvas,
          controls,
          renderer,
          isBlocked: () => Boolean(transform.dragging),
        });
      }
      classicOrbitOn = classic;
    };
    bindPreviewCam(Boolean(classicOrbitRef.current));

    const hemi = new THREE.HemisphereLight(0xc8d4e8, 0x2a3038, 0.85);
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(2.5, 4, 1.5);
    key.castShadow = false;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 20;
    key.shadow.camera.left = -4;
    key.shadow.camera.right = 4;
    key.shadow.camera.top = 4;
    key.shadow.camera.bottom = -4;
    key.shadow.bias = -0.0005;
    scene.add(hemi, key);

    const skyRig = createPreviewSkyRig(scene, { hemi, key, extentMeters: 8 });
    skyRig.setGroundAlways(true);

    // Ground disc stays up. Sky checkbox off passes None; a picked Sky Box draws when on.
    let skyHandle = null;
    let appliedSky = DEFAULT_PREVIEW_SKY;
    let wantSky = DEFAULT_PREVIEW_SKY;
    let wantSkyRotation = 0;
    let wantLight = 1;
    // Presets are tuned for the Meshy preview's lights; scale to this scene's base levels.
    const HEMI_SCALE = 0.85 / 0.35;
    const KEY_SCALE = 1.1 / 0.95;
    const unusedLight = { intensity: 0 };
    const syncShadows = () => {
      renderer.shadowMap.enabled = true;
      key.castShadow = true;
      skyRig.setGroundReceivesShadow(true);
    };
    // Characters / Animation: shadows stay on (no bar toggle).
    syncShadows();
    const syncSky = () => {
      skyRig.setGroundAlways(true);
      syncShadows();
      if (skyRig.enabled) skyRig.setEnabled(false);
      if (wantSky !== appliedSky) {
        skyHandle?.dispose();
        skyHandle = null;
        if (isPreviewSkyNone(wantSky)) {
          skyRig.setExternalSky(false);
          appliedSky = wantSky;
        } else {
          // Retry later if the Skybox library has not published this id yet.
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
      if (skyHandle) setPreviewSkyRotation(scene, skyHandle.rotated(wantSkyRotation));
      if (skyHandle) {
        applySkyLights(
          { ambient: hemi, key, fill: unusedLight, rim: unusedLight },
          skyHandle.lighting,
          skyHandle.rotated(wantSkyRotation),
        );
        hemi.intensity *= HEMI_SCALE * wantLight;
        key.intensity *= KEY_SCALE * wantLight;
      } else {
        skyRig.setLight(wantLight);
      }
    };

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
    /** @type {Awaited<ReturnType<typeof createPreviewRagdoll>>|null} */
    let ragdoll = null;
    let ragdollToken = 0;
    /** @type {ReturnType<typeof captureBoneBindLocals>|null} */
    let ragdollBindLocals = null;
    /** Parent to restore after limp (mesh sits under the pawn Mesh node). */
    let ragdollMeshHome = null;
    /** Standing-pose wireframes when Show collision is on but the limp is not running. */
    let standingCollisionHelpers = null;

    const disposeStandingCollisionHelpers = () => {
      if (!standingCollisionHelpers) return;
      scene.remove(standingCollisionHelpers);
      disposeRagdollCollisionHelperGroup(standingCollisionHelpers);
      standingCollisionHelpers = null;
    };

    const syncStandingCollisionHelpers = () => {
      const want = ragdollShowCollisionRef.current
        && !ragdoll
        && Boolean(characterMesh)
        && meshHasSkeleton(characterMesh);
      if (!want) {
        disposeStandingCollisionHelpers();
        return;
      }
      disposeStandingCollisionHelpers();
      const helpers = buildStandingRagdollCollisionHelpers(
        characterMesh,
        ragdollSettingsRef.current || {},
      );
      if (!helpers) return;
      standingCollisionHelpers = helpers;
      scene.add(helpers);
      helpers.updateMatrixWorld(true);
    };

    const reportRagdollFailure = (message) => {
      const text = String(message || 'Could not start ragdoll.');
      try {
        onRagdollFailedRef.current?.(text);
      } catch {
        /* host alert must not kill the preview loop */
      }
    };

    /**
     * Lift the skinned mesh to the scene root for the limp. Physics writes world
     * bone poses; under the pawn hierarchy (capsule offset / non-uniform parents)
     * that shredded the neck and left the upright collision capsule looking like
     * "Show collision".
     */
    const parkMeshForRagdoll = () => {
      if (!characterMesh?.parent || characterMesh.parent === scene) return;
      ragdollMeshHome = characterMesh.parent;
      characterMesh.updateMatrixWorld(true);
      scene.attach(characterMesh);
      characterMesh.updateMatrixWorld(true);
    };

    const reseatCharacterMesh = (parent) => {
      if (!characterMesh || !parent) return;
      parent.attach(characterMesh);
      const seated = characterMesh.userData.bbSeatLocal;
      if (seated && Number.isFinite(seated.y)) {
        characterMesh.position.set(seated.x || 0, seated.y, seated.z || 0);
      } else {
        characterMesh.position.set(0, 0, 0);
      }
      characterMesh.visible = true;
      characterMesh.updateMatrixWorld(true);
    };

    const restoreMeshFromRagdoll = () => {
      const home = ragdollMeshHome;
      ragdollMeshHome = null;
      if (!characterMesh) return;
      if (home && (home.parent != null || home === scene)) {
        reseatCharacterMesh(home);
        return;
      }
      // Home lost (hierarchy rebuild mid-limp) or never recorded — still get the
      // mesh off the scene root so Reset does not leave an empty preview.
      if (characterMesh.parent === scene || !characterMesh.parent) {
        const meshNode = findNodeObject('mesh');
        if (meshNode) reseatCharacterMesh(meshNode);
      }
    };

    const setPawnChromeVisible = (on) => {
      if (preview?.group) preview.group.visible = Boolean(on);
    };

    const stopRagdoll = ({ clearPendingHit = false } = {}) => {
      ragdollToken += 1;
      // Keep pending hit across rebuild / startRagdoll (stop is called first).
      if (clearPendingHit) pendingHitRef.current = null;
      if (ragdoll) {
        try {
          ragdoll.dispose();
        } catch {
          /* ignore */
        }
        ragdoll = null;
      }
      if (characterMesh && ragdollBindLocals) {
        restoreBoneBindLocals(characterMesh, ragdollBindLocals);
        ragdollBindLocals = null;
      }
      restoreMeshFromRagdoll();
      setPawnChromeVisible(true);
      // Restore standing collision wireframes if Show collision is still on.
      syncStandingCollisionHelpers();
    };

    const startRagdoll = async () => {
      if (!characterMesh || !ragdollWantedRef.current) return;
      stopRagdoll();
      if (!meshHasSkeleton(characterMesh)) {
        reportRagdollFailure(
          'Ragdoll needs a skeletal mesh. Pick a rigged character (Mixamo/Meshy or Tripo Auto-rig).',
        );
        return;
      }
      detachGizmo();
      clearSkeletonHelpers();
      disposeStandingCollisionHelpers();
      parkMeshForRagdoll();
      setPawnChromeVisible(false);
      characterMesh.updateMatrixWorld(true);
      ragdollBindLocals = captureBoneBindLocals(characterMesh);
      const token = ++ragdollToken;
      let sim = null;
      try {
        sim = await createPreviewRagdoll(characterMesh, {
          settings: ragdollSettingsRef.current,
          onSettled: () => {
            if (!ragdollAutoResetRef.current) return;
            try { onRagdollSettledRef.current?.(); } catch { /* ignore */ }
          },
        });
      } catch (err) {
        // A newer start owns park/binds — do not tear the mesh down underneath it.
        if (token !== ragdollToken) {
          return;
        }
        if (ragdollWantedRef.current) {
          reportRagdollFailure(err?.message || String(err));
        }
        if (characterMesh && ragdollBindLocals) {
          restoreBoneBindLocals(characterMesh, ragdollBindLocals);
          ragdollBindLocals = null;
        }
        restoreMeshFromRagdoll();
        setPawnChromeVisible(true);
        return;
      }
      if (token !== ragdollToken) {
        // Superseded by a newer startRagdoll — leave mesh parked for that start.
        sim?.dispose();
        return;
      }
      if (!ragdollWantedRef.current) {
        sim?.dispose();
        if (characterMesh && ragdollBindLocals) {
          restoreBoneBindLocals(characterMesh, ragdollBindLocals);
          ragdollBindLocals = null;
        }
        restoreMeshFromRagdoll();
        setPawnChromeVisible(true);
        return;
      }
      if (!sim) {
        const diag = diagnoseRagdollSetup(characterMesh);
        if (characterMesh && ragdollBindLocals) {
          restoreBoneBindLocals(characterMesh, ragdollBindLocals);
          ragdollBindLocals = null;
        }
        restoreMeshFromRagdoll();
        setPawnChromeVisible(true);
        reportRagdollFailure(diag.ok ? 'Could not start ragdoll.' : diag.reason);
        return;
      }
      ragdoll = sim;
      disposeStandingCollisionHelpers();
      if (sim.helpers) {
        scene.add(sim.helpers);
        sim.helpers.frustumCulled = false;
        sim.helpers.updateMatrixWorld(true);
        const show = ragdollShowCollisionRef.current !== false;
        sim.setHelpersVisible?.(show);
        sim.helpers.visible = show;
      }
      sim.setSimulationSpeed?.(ragdollSimSpeedRef.current);
      sim.setSettleStillSeconds?.(
        Number(ragdollSettingsRef.current?.settleStillSeconds) || 1,
      );
      // Hit delivery happens in the preview tick via pendingHitRef (avoids races
      // between setRagdoll, remount-after-clip-stop, and async Rapier init).
    };

    const applyRagdollWanted = async (wanted) => {
      if (!wanted) {
        stopRagdoll({ clearPendingHit: true });
        syncSkeletonHelpers();
        if (selectedRef.current) attachGizmo(selectedRef.current);
        return;
      }
      if (ragdoll) return;
      await startRagdoll();
    };

    const rebuildRagdoll = async () => {
      if (!ragdollWantedRef.current || !characterMesh) return;
      if (!ragdoll) {
        await startRagdoll();
        return;
      }
      stopRagdoll();
      await startRagdoll();
    };
    let skeletonHelpers = [];
    let showRigOn = true;
    let attachedMeshUrl = null;
    let meshLoadToken = 0;

    const clearSkeletonHelpers = () => {
      for (const h of skeletonHelpers) {
        scene.remove(h);
        disposeOverlayObject(h);
      }
      skeletonHelpers = [];
    };

    const syncSkeletonHelpers = () => {
      clearSkeletonHelpers();
      if (ragdoll) return;
      if (!showRigOn || !characterMesh || !meshHasSkeleton(characterMesh)) return;
      const helpers = createSkeletonHelpers(characterMesh);
      for (const h of helpers) {
        h.visible = true;
        scene.add(h);
      }
      skeletonHelpers = helpers;
    };

    let focusY = 0.8;
    let viewDistance = 2.8;
    let framedOnce = false;
    let dragging = false;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const framePreview = () => {
      controls.target.set(0, focusY, 0);
      // Front ¾ view (−Z): character faces Play forward after orientCharacterMeshForPlay.
      camera.position.set(viewDistance * 0.75, viewDistance * 0.5, -viewDistance);
      controls.update();
    };

    const findNodeObject = (nodeId) => {
      if (!preview?.group || !nodeId) return null;
      let found = null;
      preview.group.traverse((obj) => {
        // Hierarchy socket group only — not the GLB, not the edit-pivot child.
        if (obj.userData?.bbPawnCharacterMesh) return;
        if (obj.userData?.bbEditPivot) return;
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

    const disposeCharacterMesh = () => {
      if (!characterMesh) return;
      stopRagdoll();
      disposeStandingCollisionHelpers();
      clearSkeletonHelpers();
      if (transform.object === characterMesh || transform.object?.userData?.bbPawnNodeId === 'mesh') {
        transform.detach();
        transform.visible = false;
      }
      characterMesh.parent?.remove(characterMesh);
      disposeObjectTree(characterMesh);
      characterMesh = null;
      attachedMeshUrl = null;
      setMeshMarkerVisible(true);
    };

    /** Detach without dispose — used when rebuilding hierarchy with the same URL. */
    const detachCharacterMeshKeep = () => {
      if (!characterMesh) return null;
      stopRagdoll();
      clearSkeletonHelpers();
      if (transform.object === characterMesh || transform.object?.userData?.bbPawnNodeId === 'mesh') {
        transform.detach();
        transform.visible = false;
      }
      characterMesh.parent?.remove(characterMesh);
      const kept = characterMesh;
      characterMesh = null;
      return kept;
    };

    const mountCharacterMesh = (root, url) => {
      const meshNode = findNodeObject('mesh');
      if (!meshNode) return false;
      const heightEu = primaryCollisionCapsule(
        hierarchyPawn || createDefaultPlayerPawnHierarchy(),
      ).height;
      // Match Play: feet on the capsule bottom. Centered Tripo exports are shifted
      // (and scaled when they are far from the capsule height).
      orientCharacterMeshForPlay(root);
      seatCharacterMesh(root, heightEu);
      root.userData.bbPawnCharacterMesh = true;
      root.userData.bbPawnPickAsNodeId = 'mesh';
      root.traverse((obj) => {
        if (obj.isMesh || obj.isSkinnedMesh) {
          obj.userData.bbPawnPickAsNodeId = 'mesh';
          obj.userData.bbPawnCharacterMesh = true;
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
        if (obj.isSkinnedMesh) obj.frustumCulled = false;
      });
      meshNode.add(root);
      characterMesh = root;
      attachedMeshUrl = url || null;
      setMeshMarkerVisible(false);
      if (ragdollWantedRef.current) {
        void startRagdoll();
      } else {
        syncSkeletonHelpers();
        syncStandingCollisionHelpers();
        if (selectedRef.current === 'mesh') attachGizmo('mesh');
      }
      return true;
    };

    /** Re-parent a kept GLB after hierarchy rebuild without re-fitting bounds. */
    const reparentCharacterMesh = (root, url) => {
      const meshNode = findNodeObject('mesh');
      if (!meshNode || !root) return false;
      meshNode.add(root);
      characterMesh = root;
      attachedMeshUrl = url || null;
      setMeshMarkerVisible(false);
      if (ragdollWantedRef.current) {
        void startRagdoll();
      } else {
        syncSkeletonHelpers();
        syncStandingCollisionHelpers();
        if (selectedRef.current === 'mesh') attachGizmo('mesh');
      }
      return true;
    };

    const attachCharacterMesh = async (url) => {
      const nextUrl = url || null;
      if (!nextUrl) {
        meshLoadToken += 1;
        disposeCharacterMesh();
        return;
      }
      if (nextUrl === attachedMeshUrl && characterMesh && characterMesh.parent) return;
      const token = ++meshLoadToken;
      disposeCharacterMesh();
      if (!preview?.group) return;
      let loaded = null;
      try {
        loaded = await cloneLoadedMesh(nextUrl);
      } catch {
        return;
      }
      if (token !== meshLoadToken || !loaded?.root || !preview?.group) {
        if (loaded?.root) disposeObjectTree(loaded.root);
        return;
      }
      if (!mountCharacterMesh(loaded.root, nextUrl)) {
        disposeObjectTree(loaded.root);
      }
    };

    const meshFeetLocalY = () => {
      const heightEu = primaryCollisionCapsule(
        hierarchyPawn || createDefaultPlayerPawnHierarchy(),
      ).height;
      return -toMeters(heightEu) * 0.5;
    };

    /**
     * Local offset from the hierarchy node origin to the edit pivot.
     * Mesh uses feet (GLB origin). Collision stays at the shape center — that is
     * the authored pivot; a feet offset was writing bogus capsule positions.
     */
    const editPivotLocalOffset = (nodeId) => {
      if (nodeId === 'mesh' && characterMesh?.parent) {
        return new THREE.Vector3(0, meshFeetLocalY(), 0);
      }
      return new THREE.Vector3(0, 0, 0);
    };

    /** Child empty used so TransformControls always sits on the logical pivot. */
    const ensureEditPivot = (nodeObj, nodeId) => {
      let pivot = nodeObj.userData.bbEditPivot;
      if (!pivot || pivot.parent !== nodeObj) {
        pivot = new THREE.Object3D();
        pivot.name = 'EditPivot';
        pivot.userData.bbEditPivot = true;
        pivot.userData.bbPawnNodeId = nodeId;
        pivot.userData.bbPawnKind = nodeObj.userData.bbPawnKind;
        nodeObj.add(pivot);
        nodeObj.userData.bbEditPivot = pivot;
      } else {
        pivot.userData.bbPawnNodeId = nodeId;
        pivot.userData.bbPawnKind = nodeObj.userData.bbPawnKind;
      }
      const offset = editPivotLocalOffset(nodeId);
      pivot.position.copy(offset);
      return pivot;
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
      // Mesh with a loaded GLB: asset origin is the feet — gizmo that object directly.
      if (nodeId === 'mesh' && characterMesh?.parent) {
        characterMesh.updateMatrixWorld(true);
        transform.attach(characterMesh);
        transform.visible = true;
        return;
      }
      const pivot = ensureEditPivot(obj, nodeId);
      obj.updateMatrixWorld(true);
      transform.attach(pivot);
      transform.visible = true;
    };

    /**
     * Fold pivot/feet-gizmo translation into the hierarchy node and restore the
     * local pivot offset so the next drag still starts on the pivot.
     */
    const absorbEditPivotDrag = () => {
      const target = transform.object;
      if (!target) return null;

      if (target === characterMesh) {
        const meshNode = findNodeObject('mesh');
        if (!meshNode) return null;
        const seated = characterMesh.userData.bbSeatLocal || { x: 0, y: meshFeetLocalY(), z: 0 };
        meshNode.position.x += characterMesh.position.x - seated.x;
        meshNode.position.y += characterMesh.position.y - seated.y;
        meshNode.position.z += characterMesh.position.z - seated.z;
        characterMesh.position.set(seated.x, seated.y, seated.z);
        return meshNode;
      }

      if (!target.userData?.bbEditPivot) return target.userData?.bbPawnNodeId ? target : null;
      const nodeObj = target.parent;
      if (!nodeObj?.userData?.bbPawnNodeId) return null;
      const rest = editPivotLocalOffset(nodeObj.userData.bbPawnNodeId);
      nodeObj.position.x += target.position.x - rest.x;
      nodeObj.position.y += target.position.y - rest.y;
      nodeObj.position.z += target.position.z - rest.z;
      target.position.copy(rest);
      return nodeObj;
    };

    const syncHierarchy = (pawn, playSettings = null) => {
      // Rebuilding the pawn tree mid-limp reparents the mesh / shows the upright
      // collision capsule again and tears down the parked ragdoll.
      if (ragdoll || ragdollWantedRef.current) {
        hierarchyPawn = pawn || hierarchyPawn || createDefaultPlayerPawnHierarchy();
        return;
      }
      const keepId = selectedRef.current;
      const keepUrl = meshUrlRef.current;
      const reuseUrl = attachedMeshUrl;
      detachGizmo();
      // Always detach the GLB before disposing the hierarchy — Controllers switch
      // rebuilds the preview, and teardown used to dispose the character with it.
      const savedMesh = detachCharacterMeshKeep();
      const canReuse = Boolean(savedMesh && keepUrl && reuseUrl === keepUrl);
      if (savedMesh && !canReuse) {
        disposeObjectTree(savedMesh);
        attachedMeshUrl = null;
      }
      if (!savedMesh) {
        attachedMeshUrl = null;
      }
      if (preview?.group) {
        scene.remove(preview.group);
        disposePawnHierarchyPreview(preview.group);
        preview = null;
      }
      const h = pawn || createDefaultPlayerPawnHierarchy();
      hierarchyPawn = h;
      preview = createPawnHierarchyPreview(h, { play: playSettings });
      focusY = preview.focusY;
      viewDistance = preview.viewDistance || 2.8;
      scene.add(preview.group);
      // Frame once on first build only — switching controllers must not reset the orbit.
      if (!framedOnce) {
        framePreview();
        framedOnce = true;
      }
      if (canReuse) {
        if (!reparentCharacterMesh(savedMesh, keepUrl)) {
          disposeObjectTree(savedMesh);
          attachedMeshUrl = null;
          void attachCharacterMesh(keepUrl);
        }
      } else {
        void attachCharacterMesh(keepUrl);
      }
      if (keepId) attachGizmo(keepId);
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
      const nodeObj = absorbEditPivotDrag();
      const nodeId = nodeObj?.userData?.bbPawnNodeId
        || (transform.object === characterMesh ? 'mesh' : null);
      if (!nodeId || !onMoveRef.current) return;
      const target = nodeObj || findNodeObject(nodeId);
      if (!target) return;
      onMoveRef.current(nodeId, authoredPositionFromPreviewLocal(target));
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

    const resolvePickNodeId = (start) => {
      let obj = start;
      while (obj && obj !== preview?.group) {
        if (obj.userData?.bbPawnPickAsNodeId) return obj.userData.bbPawnPickAsNodeId;
        if (obj.userData?.bbPawnCharacterMesh) return 'mesh';
        if (obj.userData?.bbPawnNodeId) return obj.userData.bbPawnNodeId;
        obj = obj.parent;
      }
      return null;
    };

    const isHierarchyLink = (obj) => {
      let cur = obj;
      while (cur) {
        if (cur.name === 'HierarchyLinks') return true;
        cur = cur.parent;
      }
      return false;
    };

    const pickNodeId = (clientX, clientY) => {
      if (!preview?.group) return null;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      if (characterMesh) characterMesh.updateMatrixWorld(true);
      const hits = raycaster.intersectObject(preview.group, true);
      // Prefer solid meshes (character body) so wireframe/links do not steal the click.
      for (const hit of hits) {
        if (hit.object.isLine || hit.object.isLineSegments || hit.object.isLineLoop) continue;
        if (isHierarchyLink(hit.object)) continue;
        const id = resolvePickNodeId(hit.object);
        if (id) return id;
      }
      for (const hit of hits) {
        if (isHierarchyLink(hit.object)) continue;
        const id = resolvePickNodeId(hit.object);
        if (id) return id;
      }
      // SkinnedMesh raycasts are unreliable after re-parent; fall back to bounds.
      if (characterMesh) {
        const box = new THREE.Box3().setFromObject(characterMesh);
        if (!box.isEmpty() && raycaster.ray.intersectsBox(box)) return 'mesh';
      }
      return null;
    };

    const navAimPointer = attachNavAimPointer({
      canvas,
      scene,
      camera,
      raycaster,
      pointer,
      navAimRef: ragdollNavAimRef,
      hoverRef: navAimHoverRef,
      getCharacterMesh: () => characterMesh,
      getRagdoll: () => ragdoll,
      getSettings: () => ragdollSettingsRef.current || {},
      onShoot: (payload) => {
        try { onRagdollNavAimShootRef.current?.(payload); } catch { /* ignore */ }
      },
    });
    const {
      jointEditPointer,
      syncJointLimitOverlay,
      dispose: disposeJointEdit,
    } = setupRagdollJointEditPreview({
      canvas,
      scene,
      camera,
      raycaster,
      pointer,
      jointEditRef: ragdollJointEditRef,
      hoverRef: jointEditHoverRef,
      selectedJointKeyRef,
      ragdollSettingsRef,
      getCharacterMesh: () => characterMesh,
      getRagdoll: () => ragdoll,
      onPick: (payload) => {
        try { onSelectJointKeyRef.current?.(payload?.jointKey || null); } catch { /* ignore */ }
      },
    });
    const onPointerDown = (event) => {
      if (event.button !== 0) return;
      // Aim mode: highlight + click-to-Apply — do not pick hierarchy nodes.
      if (navAimPointer.onPointerDown(event)) return;
      // Edit ragdoll: select a joint — do not pick hierarchy nodes.
      if (jointEditPointer.onPointerDown(event)) return;
      if (disabledRef.current) return;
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

    let cameraViewCanvas = null;
    let cameraViewTarget = null;
    let cameraViewPixelBuf = null;
    const viewPersp = new THREE.PerspectiveCamera(60, 16 / 10, 0.05, 200);
    const viewOrtho = new THREE.OrthographicCamera(-2, 2, 1.25, -1.25, 0.05, 200);
    const viewScale = new THREE.Vector3();
    const viewFocus = new THREE.Vector3();

    const disposeCameraViewTarget = () => {
      cameraViewTarget?.dispose?.();
      cameraViewTarget = null;
      cameraViewPixelBuf = null;
    };

    const ensureCameraViewTarget = (w, h) => {
      if (cameraViewTarget && cameraViewTarget.width === w && cameraViewTarget.height === h) {
        return;
      }
      disposeCameraViewTarget();
      cameraViewTarget = new THREE.WebGLRenderTarget(w, h, {
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        colorSpace: THREE.SRGBColorSpace,
        depthBuffer: true,
        stencilBuffer: false,
      });
      cameraViewPixelBuf = new Uint8Array(w * h * 4);
    };

    /** Second WebGLRenderer cannot draw shared GLB materials — blit via the main renderer. */
    const blitCameraViewToCanvas = (canvas, w, h) => {
      if (!cameraViewTarget || !cameraViewPixelBuf) return;
      renderer.readRenderTargetPixels(cameraViewTarget, 0, 0, w, h, cameraViewPixelBuf);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const image = ctx.createImageData(w, h);
      // WebGL is bottom-up; Canvas2D is top-down.
      for (let y = 0; y < h; y += 1) {
        const src = (h - 1 - y) * w * 4;
        const dst = y * w * 4;
        image.data.set(cameraViewPixelBuf.subarray(src, src + w * 4), dst);
      }
      ctx.putImageData(image, 0, 0);
    };

    const bindCameraViewCanvas = (targetCanvas) => {
      cameraViewCanvas = targetCanvas || null;
      if (!cameraViewCanvas) disposeCameraViewTarget();
    };

    const renderCameraView = () => {
      if (!cameraViewCanvas || !preview?.group) return;
      const camNode = findNodeObject('camera');
      if (!camNode) return;
      const playSettings = normalizeWorldPlay(playRef.current);
      const mode = playSettings.controller || 'firstPerson';
      const w = Math.max(1, Math.round(cameraViewCanvas.clientWidth || cameraViewCanvas.width || 320));
      const h = Math.max(1, Math.round(cameraViewCanvas.clientHeight || cameraViewCanvas.height || 200));
      ensureCameraViewTarget(w, h);

      let viewCam = viewPersp;
      if (mode === 'isometric' && playSettings.isometric?.orthographic !== false) {
        const half = Math.max(0.5, toMeters(playSettings.isometric.orthoSize || 800) * 0.5);
        const aspect = w / h;
        viewOrtho.left = -half * aspect;
        viewOrtho.right = half * aspect;
        viewOrtho.top = half;
        viewOrtho.bottom = -half;
        viewOrtho.updateProjectionMatrix();
        viewCam = viewOrtho;
      } else {
        const fov = mode === 'thirdPerson'
          ? (playSettings.thirdPerson?.fov || 60)
          : (playSettings.firstPerson?.fov || 60);
        viewPersp.fov = fov;
        viewPersp.aspect = w / h;
        viewPersp.updateProjectionMatrix();
        viewCam = viewPersp;
      }

      camNode.updateMatrixWorld(true);
      camNode.matrixWorld.decompose(viewCam.position, viewCam.quaternion, viewScale);
      viewCam.scale.set(1, 1, 1);
      // Keep TP/iso aimed at the Play focus even if the frustum helper orientation drifted.
      const pose = resolvePawnPreviewCameraPose(
        hierarchyPawn || createDefaultPlayerPawnHierarchy(),
        playRef.current,
      );
      if (pose?.lookAtLocal) {
        viewFocus.set(pose.lookAtLocal.x, pose.lookAtLocal.y, pose.lookAtLocal.z);
        const root = findNodeObject('root') || preview.group;
        root.localToWorld(viewFocus);
        viewCam.up.set(0, 1, 0);
        viewCam.lookAt(viewFocus);
      }
      viewCam.updateMatrixWorld(true);

      const hidden = [];
      const hide = (obj) => {
        if (!obj) return;
        hidden.push({ obj, visible: obj.visible });
        obj.visible = false;
      };
      hide(transformHelper);
      hide(transform);
      // Frustum / boom chrome sit on the camera node and would fill the POV.
      preview.group.traverse((obj) => {
        if (
          obj.name === 'CameraFrustum'
          || obj.name === 'BoomMarker'
          || obj.name === 'HierarchyLinks'
          || obj.name === 'RootAxes'
        ) {
          hide(obj);
        }
      });

      const prevTarget = renderer.getRenderTarget();
      renderer.setRenderTarget(cameraViewTarget);
      renderer.clear();
      renderer.render(scene, viewCam);
      renderer.setRenderTarget(prevTarget);
      blitCameraViewToCanvas(cameraViewCanvas, w, h);

      for (let i = 0; i < hidden.length; i += 1) {
        hidden[i].obj.visible = hidden[i].visible;
      }
    };

    const shotTraceApi = createPreviewRagdollShotTrace(scene);
    const readNavAimDir = () => shotTraceApi.readNavAimDir(camera);
    const updateShotTrace = () => {
      const hover = ragdollNavAimRef.current ? navAimHoverRef.current : null;
      shotTraceApi.update({
        navAim: ragdollNavAimRef.current,
        showTrace: ragdollShowShotTraceRef.current,
        camera,
        settings: ragdollSettingsRef.current || {},
        characterMesh,
        ragdoll,
        originOverride: hover?.pos || null,
      });
    };

    let raf = 0;
    let lastTick = performance.now();
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTick) / 1000);
      lastTick = now;
      // Re-try Sky Box apply once the project library has published.
      syncSky();
      if (Boolean(classicOrbitRef.current) !== classicOrbitOn) {
        bindPreviewCam(Boolean(classicOrbitRef.current));
      }
      previewCam?.update(dt);
      controls.update();
      if (ragdoll) {
        // Keep pawn chrome (cyan capsule + orange sockets) suppressed every frame.
        setPawnChromeVisible(false);
        transform.visible = false;
        // Deliver any queued hit now that the limp exists.
        const pendingHit = pendingHitRef.current;
        if (pendingHit) {
          pendingHitRef.current = null;
          // Bake Aim mode dir at delivery so Apply works even if the parent apiRef missed.
          const hit = ragdollNavAimRef.current
            ? shotTraceApi.bakeNavAimIntoHit(pendingHit, camera)
            : pendingHit;
          try { ragdoll.applyHit?.(hit); } catch { /* ignore */ }
        }
        ragdoll.step(dt);
        // Keep limp collision wireframes on every frame (rebuild races can hide them).
        if (ragdollShowCollisionRef.current) {
          ragdoll.setHelpersVisible?.(true);
        }
      } else {
        preview?.updateLinks?.();
      }
      updateShotTrace();
      syncJointLimitOverlay();
      renderer.render(scene, camera);
      previewCam?.renderOverlay();
      renderCameraView();
    };
    tick();

    apiRef.current = {
      getRagdollNavAimDir() {
        return readNavAimDir();
      },
      setRagdollNavAim(on) {
        ragdollNavAimRef.current = Boolean(on);
        if (!on) navAimPointer.clearHover();
      },
      setRagdollJointEdit(on) {
        ragdollJointEditRef.current = Boolean(on);
        if (!on) jointEditPointer.clearHover();
      },
      setSelectedJointKey(key) {
        selectedJointKeyRef.current = key || null;
      },
      setLight(v) {
        wantLight = v;
        syncSky();
      },
      setShowSkyRig() {
        skyRig.setEnabled(false);
        skyRig.setGroundAlways(true);
        syncSky();
      },
      setSky(id, rotationDeg) {
        wantSky = id || DEFAULT_PREVIEW_SKY;
        wantSkyRotation = rotationDeg;
        syncSky();
      },
      setShowScaleMarks: syncMarks,
      setShowRig(on) {
        showRigOn = Boolean(on);
        syncSkeletonHelpers();
      },
      setCameraViewCanvas(targetCanvas) {
        bindCameraViewCanvas(targetCanvas || null);
      },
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
        const next = url || null;
        meshUrlRef.current = next;
        void attachCharacterMesh(next);
      },
      focus() {
        framePreview();
      },
      setRagdoll(wanted) {
        void applyRagdollWanted(Boolean(wanted));
      },
      rebuildRagdoll() {
        void rebuildRagdoll();
      },
      setRagdollHelpersVisible(visible) {
        ragdollShowCollisionRef.current = Boolean(visible);
        if (ragdoll) {
          ragdoll.setHelpersVisible?.(Boolean(visible));
          disposeStandingCollisionHelpers();
        } else {
          syncStandingCollisionHelpers();
        }
      },
      refreshStandingCollisionHelpers() {
        if (!ragdoll) syncStandingCollisionHelpers();
      },
      setRagdollShotTraceVisible(visible) {
        ragdollShowShotTraceRef.current = Boolean(visible);
        if (!visible && !ragdollNavAimRef.current) {
          shotTraceApi.update({
            navAim: false,
            showTrace: false,
            camera,
            settings: {},
            characterMesh: null,
            ragdoll: null,
          });
        }
      },
      setRagdollSimulationSpeed(speed) {
        ragdollSimSpeedRef.current = Number(speed) || 1;
        ragdoll?.setSimulationSpeed?.(ragdollSimSpeedRef.current);
      },
      setRagdollSettleStillSeconds(seconds) {
        ragdoll?.setSettleStillSeconds?.(Number(seconds) || 1);
      },
      applyRagdollHit(hitSettings) {
        // Stash only — the preview tick applies once `ragdoll` exists.
        // Inject camera XZ here too so the first frame after arm has the dir.
        if (hitSettings && typeof hitSettings === 'object') {
          pendingHitRef.current = ragdollNavAimRef.current
            ? shotTraceApi.bakeNavAimIntoHit(hitSettings, camera)
            : hitSettings;
        } else {
          pendingHitRef.current = null;
        }
        return true;
      },
      hasRagdoll() {
        return Boolean(ragdoll);
      },
    };
    if (parentPreviewApi) {
      parentPreviewApi.current = apiRef.current;
    }
    return () => {
      meshLoadToken += 1;
      stopRagdoll();
      disposeStandingCollisionHelpers();
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', onPointerDown);
      navAimPointer.dispose();
      disposeJointEdit();
      ro?.disconnect();
      previewCam?.dispose();
      transform.dispose();
      controls.dispose();
      shotTraceApi.dispose();
      disposeCharacterMesh();
      if (parentPreviewApi) {
        parentPreviewApi.current = null;
      }
      clearSkeletonHelpers();
      if (scaleMarks) {
        scene.remove(scaleMarks);
        disposeOverlayObject(scaleMarks);
      }
      if (preview?.group) {
        scene.remove(preview.group);
        disposePawnHierarchyPreview(preview.group);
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
      scene.remove(transformHelper);
      disposeCameraViewTarget();
      contextGuard.dispose();
      renderer.dispose();
      apiRef.current = null;
    };
    // Scene bootstrap only — hierarchy / play / selection / grid sync in the effects below.
  }, []);

  useEffect(() => {
    apiRef.current?.setLight(light);
  }, [light]);

  useEffect(() => {
    apiRef.current?.setShowSkyRig(showSkyRig);
  }, [showSkyRig]);

  useEffect(() => {
    apiRef.current?.setSky(sky, skyRotation);
  }, [sky, skyRotation]);

  useEffect(() => {
    apiRef.current?.setShowScaleMarks(showScaleMarks);
  }, [showScaleMarks]);

  useEffect(() => {
    apiRef.current?.setShowRig(showRig);
  }, [showRig]);

  useEffect(() => {
    apiRef.current?.setCameraViewCanvas(cameraViewCanvas);
  }, [cameraViewCanvas]);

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

  usePawnPreviewRagdollEffects({
    apiRef,
    ragdollWantedRef,
    pendingHitRef,
    ragdollActive,
    ragdollShowCollision,
    ragdollShowShotTrace,
    ragdollNavAim,
    ragdollJointEdit,
    selectedJointKey,
    ragdollSimulationSpeed,
    ragdollSettings,
    ragdollHitNonce,
    ragdollHitSettings,
    ragdollRestartNonce,
  });

  return (
    <canvas
      ref={canvasRef}
      className="bb-mesh-preview-canvas"
      title={ragdollNavAim
        ? 'Aim mode — highlight a bone, left-click to Apply'
        : (ragdollJointEdit
          ? 'Edit ragdoll — click a bone to select its joint'
          : (onMoveNode && !disabled ? 'Click a node, then drag the gizmo to move it' : undefined))}
      onContextMenu={suppressNativeImageMenu}
    />
  );
}
