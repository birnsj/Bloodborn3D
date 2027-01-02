import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { assertWorldGeometry } from '../serialization/levelGeometryValidation.js';
import { ensureWorldSolidContainsSubtracts } from './worldSolidFit.js';
import { SceneView } from './SceneView.js';
import { PhysicsWorld } from './PhysicsWorld.js';
import { createPlayController } from './play/createPlayController.js';
import { attachPlayerMesh } from './play/attachPlayerMesh.js';
import { attachCharacterPrefabVisuals } from './play/characterPrefabVisuals.js';
import { hideCharacterPrefabMeshes } from './play/characterPrefabHierarchy.js';
import { createNpcPlaySystem, pickNpcAlongRay } from './play/npcPlaySystem.js';
import { playShotRay, updatePlayFacing } from './play/playAim.js';
import { createEnemyPlaySystem } from './play/enemyPlaySystem.js';
import { resolvePlayShot, weaponRangeMeters } from './play/playShot.js';
import { createPlayerCharacterAnimator, samplePlayerMotion } from './play/playerCharacterAnimator.js';
import { createPlayCombatHud } from './play/playCombatHud.js';
import {
  disposePlayDeathOverlay,
  enterPlayerDeath,
  handleDeathRestartKey,
  isPlayGameplayFrozen,
  restartPlayEncounter,
  updateFrozenPlayFrame,
} from './play/playEncounterRestart.js';
import { createPlayAudio, playWorldSong } from './play/playAudio.js';
import { createMaterialGameplaySounds } from './play/materialGameplaySounds.js';
import { createPlayHitDecals } from './play/playHitDecals.js';
import { createPlayHitParticles } from './play/playHitParticles.js';
import {
  defaultPlayWeapon,
  loadEquippedPlayWeapon,
  loadResolvedPlayWeaponPrefab,
  PISTOL_PREFAB_ID,
} from './play/playWeapon.js';
import { attachEquippedWeaponVisuals } from './play/equippedWeaponVisuals.js';
import { createEquippedWeaponAnimator } from './play/equippedWeaponAnimator.js';
import { createEquippedWeaponPlay } from './play/equippedWeaponPlay.js';
import { createEquippedWeaponAim } from './play/equippedWeaponAim.js';
import { createEquippedWeaponMuzzleFlash } from './play/equippedWeaponMuzzleFlash.js';
import { createFirstPersonMotion } from './play/firstPersonMotion.js';
import { createPlayHealth, resolvePlayHealthConfig } from './play/playHealth.js';
import {
  PLAYER_HEALTH_INSTANCE_ID,
  resolvePlayPlayerPossession,
} from './play/playPlayerPossession.js';
import { resolvePlayNpcHit } from './play/playNpcHit.js';
import { getDescendants, getWorldMatrix, getWorldTransform } from '../core/hierarchy.js';
import {
  collectPrefabInstanceIds,
  rebuildWorldPrefabSockets,
  rebuildWorldPrefabSocketsSync,
} from '../prefabs/prefabSocketParenting.js';
import { spawnYawDegreesFromMatrix } from '../core/spawnFacing.js';
import { createFpsOverlay } from './fpsOverlay.js';
import { createPlayConsole, parsePlayConsoleLine } from './playConsole.js';

/** Camera framing used only when no editor camera was captured before Play. */
const DEFAULT_EDITOR_CAMERA_POSITION = [6, 5, 8];
const DEFAULT_EDITOR_CAMERA_TARGET = [0, 1.5, 0];

function isDocumentHidden() {
  return typeof document !== 'undefined' && document.hidden === true;
}

/**
 * World-space player start pose (respects parent cells / prefab instances).
 */
export function resolvePlayerSpawnPose(world) {
  const spawn = world?.actors?.find((a) => a.getComponent('PlayerSpawn'));
  if (!spawn) {
    return {
      position: { x: 0, y: 20, z: 0 },
      yawDegrees: 0,
      spawn: null,
      spawnComp: null,
    };
  }
  const worldXform = getWorldTransform(spawn, world);
  return {
    position: { ...worldXform.position },
    // Facing follows the spawn's local -Z, not decomposed Euler Y.
    yawDegrees: spawnYawDegreesFromMatrix(getWorldMatrix(spawn, world)),
    spawn,
    spawnComp: spawn.getComponent('PlayerSpawn'),
  };
}

/**
 * Shared runtime for standalone game and Play-in-Editor.
 * Play snapshots authored state; Stop restores it without retaining runtime mods.
 */
export class GameRuntime {
  constructor({ canvas, onModeChange } = {}) {
    this.canvas = canvas;
    this.onModeChange = onModeChange || (() => {});

    this.world = null;
    this.authoredSnapshot = null;
    this.mode = 'edit'; // 'edit' | 'play'

    this.sceneView = new SceneView({ canvas, editMode: true });
    this.physics = new PhysicsWorld();
    this.player = null;
    /** @type {import('./play/PlayerPawn.js').PlayerPawn|null} */
    this.playerPawn = null;
    /** Play-mode look prefs (editor overlay; world.play is source of truth at Play start). */
    this.playLook = {
      sensitivityMul: 1,
      invertY: false,
      baseSensitivity: 0.002,
    };

    this._raf = 0;
    this._lastTime = 0;
    this._running = false;
    /** True while the document is hidden: loop is "running" but not rendering. */
    this._suspended = false;
    /** Last frame error logged, so a persistent fault does not spam every frame. */
    this._frameErrorMessage = null;
    this._disposed = false;

    /** play() is async (Rapier init); these keep overlapping/cancelled calls safe. */
    this._playPending = false;
    this._playToken = 0;
    this._playerDead = false;
    this._restartPending = false;
    this._startHold = false;
    /** @type {ReturnType<typeof import('./play/playDeathOverlay.js').createPlayDeathOverlay>|null} */
    this._deathOverlay = null;
    this._onDeathRestartKey = (e) => handleDeathRestartKey(this, e);
    /** Editor camera pose captured on Play and restored on Stop. */
    this._editorCamera = null;

    /**
     * Multi-viewport edit panes for scissor rendering, or null for single-camera.
     * Set by the Viewport UI each frame / on layout change.
     * @type {Array<{ paneId: string, rect: object, cameraMode: string, displayMode: string, paneState?: object }>|null}
     */
    this.viewportPanes = null;
    /**
     * Optional edit-mode pre-render tick (WASD fly, pane scissor sync).
     * Must run in the same rAF as render so camera move is not one frame late.
     * @type {((dt: number) => void)|null}
     */
    this._beforeFrame = null;
    /**
     * Optional async (id) => CharacterDoc | null for PlayerSpawn.characterId binding.
     * Editor and standalone player inject this; Play falls back to world.play when null.
     * @type {((id: string) => Promise<object|null>|object|null)|null}
     */
    this.resolveCharacter = null;
    /**
     * Optional async (prefabId) => PrefabDefinition | null for a Character's owned Prefab.
     * @type {((id: string) => Promise<object|null>|object|null)|null}
     */
    this.resolveCharacterPrefab = null;
    /**
     * Optional async (controllerMode) => ControllerDoc | null for default pawn when no character.
     * @type {((id: string) => Promise<object|null>|object|null)|null}
     */
    this.resolveController = null;
    /**
     * Optional async (id) => AnimationClipDoc | null for NpcCharacter.animationId.
     * @type {((id: string) => Promise<object|null>|object|null)|null}
     */
    this.resolveAnimation = null;

    /** @type {Awaited<ReturnType<typeof createNpcPlaySystem>>|null} */
    this._npcPlay = null;
    /** @type {Awaited<ReturnType<typeof createEnemyPlaySystem>>|null} */
    this._enemyPlay = null;
    /** @type {ReturnType<typeof createPlayAudio>|null} */
    this._playAudio = null;
    /** @type {ReturnType<typeof createMaterialGameplaySounds>|null} */
    this._materialSounds = null;
    /** @type {ReturnType<typeof createPlayHitDecals>|null} */
    this._hitDecals = null;
    /** @type {ReturnType<typeof createPlayHitParticles>|null} */
    this._hitParticles = null;
    /** @type {ReturnType<typeof createPlayHealth>|null} */
    this._playHealth = null;
    /** @type {ReturnType<typeof createPlayHealth>|null} */
    this._playerPlayHealth = null;
    /** @type {Awaited<ReturnType<typeof resolvePlayPlayerPossession>>|null} */
    this._playerPossession = null;
    /** @type {Promise<unknown>|null} */
    this._equippedWeaponLoad = null;
    /** @type {{ hold: object, dispose: Function }|null} */
    this._equippedWeaponVisuals = null;
    /** @type {{ playFire: Function, update: Function, dispose: Function }|null} */
    this._equippedWeaponAnim = null;
    /** @type {ReturnType<typeof createEquippedWeaponPlay>|null} */
    this._equippedWeaponPlay = null;
    /** @type {ReturnType<typeof createFirstPersonMotion>|null} */
    this._firstPersonMotion = null;
    /** Fire that arrived before the weapon mixer finished attaching. */
    this._pendingWeaponFire = false;
    /** @type {{ update: Function, dispose: Function, getDebug: Function }|null} Player movement clips. */
    this._playerAnim = null;
    /** @type {ReturnType<typeof createPlayCombatHud>|null} */
    this._combatHud = null;
    this._equippedWeaponAim = null;
    this._equippedWeaponFlash = null;
    this._onPlayFirePointerDown = (e) => this._handlePlayFirePointerDown(e);

    this._frameCb = (now) => this._onFrame(now);
    this._visibilityCb = () => this._handleVisibilityChange();
    /** Capture-phase so ` opens the console before Play / editor handlers. */
    this._onPlayConsoleKeyDown = (e) => this._handlePlayConsoleKeyDown(e);
    /** @type {ReturnType<typeof createFpsOverlay>|null} */
    this._fpsOverlay = typeof document !== 'undefined'
      ? createFpsOverlay({
        canvas,
        // Hidden until `fps` in the Play console (~).
        visible: false,
        getGpuInfo: () => {
          try {
            const gl = this.sceneView?.renderer?.getContext?.();
            if (!gl) return null;
            const dbg = gl.getExtension?.('WEBGL_debug_renderer_info');
            return dbg
              ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
              : gl.getParameter(gl.RENDERER);
          } catch {
            return null;
          }
        },
      })
      : null;
    /** @type {ReturnType<typeof createPlayConsole>|null} */
    this._playConsole = typeof document !== 'undefined'
      ? createPlayConsole({ canvas })
      : null;
    this._playConsole?.setCommandHandler((line) => this._runPlayConsoleCommand(line));
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._visibilityCb);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onPlayConsoleKeyDown, true);
    }
  }

  /** Play-only: show / hide the FPS overlay (default off). */
  toggleFpsOverlay() {
    if (!this._fpsOverlay) return false;
    const next = !this._fpsOverlay.isVisible();
    this._fpsOverlay.setVisible(next);
    return next;
  }

  isPlayConsoleOpen() {
    return Boolean(this._playConsole?.isOpen());
  }

  _typingTarget(el) {
    if (!el || typeof el !== 'object') return false;
    const tag = String(el.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
    return Boolean(el.isContentEditable);
  }

  _handlePlayConsoleKeyDown(e) {
    if (this._disposed || this.mode !== 'play') return;
    if (e.code !== 'Backquote') return;
    // Ignore when typing in other fields; the console input handles its own ` close.
    if (this._typingTarget(e.target) && !this._playConsole?.isOpen()) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    this._playConsole?.toggle();
  }

  _runPlayConsoleCommand(line) {
    const { verb } = parsePlayConsoleLine(line);
    if (!verb) return '';
    if (verb === 'fps') {
      const on = this.toggleFpsOverlay();
      return on ? 'fps on' : 'fps off';
    }
    if (verb === 'help' || verb === '?') {
      return 'commands: fps';
    }
    return `unknown: ${verb}`;
  }

  get camera() {
    return this.mode === 'play' && this.player?.camera
      ? this.player.camera
      : this.sceneView.camera;
  }

  _rebuildPrefabSockets(world) {
    if (!world) return;
    const resolver = this.sceneView?.assetResolver;
    const getSync = (id) => resolver?.getPrefabDefinitionSync?.(id) || null;
    rebuildWorldPrefabSocketsSync(world, getSync);
    const instances = collectPrefabInstanceIds(world);
    if (!instances.size || typeof resolver?.getPrefabDefinition !== 'function') return;
    if ([...instances.values()].every((id) => getSync(id))) return;
    void rebuildWorldPrefabSockets(world, (id) => resolver.getPrefabDefinition(id)).then(() => {
      if (this.world === world) this.sceneView.syncFromWorld(world);
    });
  }

  setWorld(world) {
    // A Play that is still initializing must not start against the old world.
    if (this._playPending || this._restartPending) this._playToken += 1;
    // Keep SceneView character lookup current for NpcCharacter edit previews.
    this.sceneView.resolveCharacter = this.resolveCharacter;
    this.world = world;
    this._rebuildPrefabSockets(world);
    this.sceneView.syncFromWorld(world);
    this.sceneView.applyPostProcessing?.(world?.postProcessing);
  }

  setAssetResolver(resolver) {
    this.sceneView.resolveCharacter = this.resolveCharacter;
    this.sceneView.setAssetResolver(resolver);
    this.physics.setAssetResolver(resolver);
    if (this.world) {
      this._rebuildPrefabSockets(this.world);
      this.sceneView.syncFromWorld(this.world);
    }
  }

  /** Render quality preset id (low, medium, high, ultra) or null for the default. */
  setRenderQuality(id) {
    this.sceneView.setRenderQuality(id);
  }

  setSize(width, height, options = {}) {
    this.sceneView.setSize(width, height, options);
    const aspect = width / Math.max(height, 1);
    if (this.playerPawn) {
      this.playerPawn.setAspect(aspect);
      this.player?.setAspect?.(aspect);
    } else if (this.player?.camera?.isPerspectiveCamera) {
      this.player.camera.aspect = aspect;
      this.player.camera.updateProjectionMatrix();
    }
  }

  setSelection(actorIds) {
    this.sceneView.setSelection(actorIds, this.world);
  }

  refreshActor(actor) {
    this.sceneView.updateActorTransform(actor);
    // A moved parent changes the world pose of every descendant brush, and a
    // brush's carve depends on its world pose relative to the cutters.
    this._refreshCarvedDescendants(actor);
  }

  /**
   * Re-carve brushes under `actor` after its pose changed (Phase 2G D1).
   * No-op unless the world has a cutter and the actor has brush descendants.
   */
  _refreshCarvedDescendants(actor) {
    const world = this.world;
    if (!world || !actor) return;
    const descendants = getDescendants(actor.id, world);
    if (!descendants.length) return;

    const brushes = descendants.filter((d) => d.getComponent?.('Brush'));
    if (!brushes.length) return;
    const movedCutter = brushes.find((d) => d.getComponent('Brush').operation === 'subtract');
    if (movedCutter) {
      // A cutter changed pose: World Solid refit + every additive re-carves.
      this.refreshBrushCarveDependents(movedCutter);
      return;
    }
    if (!world.actors.some((a) => a.getComponent?.('Brush')?.operation === 'subtract')) return;
    for (const brush of brushes) this.refreshBrush(brush);
  }

  refreshBrush(actor) {
    this.sceneView.updateBrushGeometry(actor);
  }

  /**
   * After a brush moves/resizes/operation-flips: rebuild carved solids for dependents.
   * Subtractive maps also keep World Solid shelled around cutters.
   * Pass `{ forceCarve: true }` when the brush left the subtract role (delete / flip to add).
   */
  refreshBrushCarveDependents(actor, { forceCarve = false } = {}) {
    if (!actor) return;
    const brush = actor.getComponent?.('Brush');
    if (!brush) {
      this.refreshActor(actor);
      return;
    }
    this.refreshBrush(actor);
    if (!this.world) return;
    const isSubtract = brush.operation === 'subtract';
    if (!isSubtract && !forceCarve) {
      // Additive brush moved: its own carve was rebuilt above; brushes parented
      // under it moved with it and need the same.
      this._refreshCarvedDescendants(actor);
      return;
    }
    if (this.world.mapMode === 'subtractive') {
      ensureWorldSolidContainsSubtracts(this.world, {
        gridSize: this.sceneView?.gridSize || 25,
      });
    }
    for (const other of this.world.actors) {
      if (other.id === actor.id) continue;
      const otherBrush = other.getComponent?.('Brush');
      if (otherBrush && otherBrush.operation !== 'subtract') {
        this.refreshBrush(other);
      }
    }
  }

  resyncWorld() {
    if (this.world) {
      this._rebuildPrefabSockets(this.world);
      this.sceneView.syncFromWorld(this.world);
      this.sceneView.setSelection(this.sceneView.selectedActorIds, this.world);
    }
  }

  /**
   * Incremental scene sync for ordinary editor mutations (Phase 2F.7C).
   * Use resyncWorld() for load / Play restore / explicit recovery.
   */
  syncIncremental() {
    if (!this.world) return;
    this._rebuildPrefabSockets(this.world);
    this.sceneView.syncIncremental(this.world);
  }

  resetSyncStats() {
    this.sceneView.resetSyncStats?.();
  }

  getSyncStats() {
    return this.sceneView.getSyncStats?.() || null;
  }

  setGridSize(gridSize) {
    this.sceneView.setGridSize(gridSize);
  }

  setGridExtent(extentEditorUnits) {
    this.sceneView.setGridExtent?.(extentEditorUnits);
  }

  setViewportColors(colors) {
    this.sceneView.setViewportColors(colors, this.world);
  }

  setSubtractDisplay(options) {
    this.sceneView.setSubtractDisplay?.(options);
  }

  setSelectionHighlightOpacity(opacity) {
    this.sceneView.setSelectionHighlightOpacity?.(opacity);
  }

  setLightHelpersVisible(visible) {
    this.sceneView.setLightHelpersVisible?.(visible);
  }

  setLightIconSize(px) {
    this.sceneView.setLightIconSize?.(px);
  }

  setSelectionBoundsVisible(visible) {
    this.sceneView.setSelectionBoundsVisible?.(visible);
  }

  setGridVisible(visible) {
    this.sceneView.setGridVisible?.(visible);
  }

  setGameViewHide(hide) {
    this.sceneView.setGameViewHide?.(hide);
  }

  setPlayLookOptions({ sensitivityMul, invertY } = {}) {
    if (sensitivityMul != null && Number.isFinite(sensitivityMul)) {
      this.playLook.sensitivityMul = sensitivityMul;
    }
    if (invertY != null) this.playLook.invertY = Boolean(invertY);
    this.player?.setLookOptions?.(this._playLookOptions());
  }

  _playLookOptions() {
    return {
      mouseSensitivity: this.playLook.baseSensitivity * this.playLook.sensitivityMul,
      invertY: this.playLook.invertY,
    };
  }

  /** True while Play is starting or running (blocks a second session). */
  get isPlayActive() {
    return this.mode === 'play' || this._playPending || this._restartPending;
  }

  async play() {
    if (this.isPlayActive || !this.world || this._disposed) return;

    this._playPending = true;
    const token = ++this._playToken;
    try {
      // Refuse to build colliders from malformed or over-cap geometry (Phase 2G D2/D3);
      // otherwise carving would silently omit cutters and sizes could be NaN.
      assertWorldGeometry(this.world, { context: 'Play' });

      // Snapshot authored level JSON before any runtime mutation
      const snapshot = serializeLevel(this.world);

      await this.physics.init();
      // Stop(), dispose() or a world swap may have happened during init.
      if (token !== this._playToken || this._disposed) {
        this.physics.dispose();
        return;
      }
      // Ensure convex/trimesh StaticMesh geometry is cached before sync build.
      await this.physics.preloadStaticMeshColliders?.(this.world);
      if (token !== this._playToken || this._disposed) {
        this.physics.dispose();
        return;
      }
      this.authoredSnapshot = snapshot;
      this._captureEditorCamera();

      const { spawnComp } = resolvePlayerSpawnPose(this.world);
      const possession = await resolvePlayPlayerPossession({
        spawnComp,
        world: this.world,
        getPrefabDefinition: (id) => this.sceneView?.assetResolver?.getPrefabDefinition?.(id) || null,
        resolveCharacter: this.resolveCharacter,
        resolveController: this.resolveController,
      });
      for (const message of possession.diagnostics) {
        console.warn(`[player possession] ${message}`);
      }
      if (token !== this._playToken || this._disposed) {
        this.physics.dispose();
        return;
      }

      this._beginPlaySession(possession.characterDoc, possession.controllerDoc, possession);
    } catch (err) {
      this._abortPlaySession();
      throw err;
    } finally {
      this._playPending = false;
    }
  }

  /** Start a blocked looping song after a click or key. Play already tries this at start. */
  resumePlayAudio() {
    return Boolean(this._playAudio?.resume?.());
  }

  _beginPlaySession(characterDoc = null, controllerDoc = null, possession = null) {
    this._playerDead = false;
    this._deathOverlay?.hide?.();
    this._playerPossession = possession;
    this.physics.resetAccumulator();
    this.physics.buildFromWorld(this.world);

    const {
      position: spawnPos,
      yawDegrees: yaw,
      spawnComp,
    } = resolvePlayerSpawnPose(this.world);

    const w = this.sceneView._size?.width || 1;
    const h = this.sceneView._size?.height || 1;
    const aspect = w / Math.max(h, 1);

    const {
      pawn, player, settings, playerCollision, characterMeshAssetId,
    } = createPlayController({
      scene: this.sceneView.scene,
      physics: this.physics,
      canvas: this.canvas,
      world: this.world,
      spawnComp,
      characterDoc,
      controllerDoc,
      controllerOwnsPlay: possession?.controllerOwnsPlay === true,
      aspect,
    });

    this.physics.spawnPlayer({
      position: spawnPos,
      eyeHeight: playerCollision?.height ?? settings.firstPerson.eyeHeight,
      radius: playerCollision?.radius ?? 30,
      shapes: playerCollision?.shapes || null,
    });

    this.playerPawn = pawn;
    this.player = player;
    this._playerPrefabVisuals = null;
    // Prefer level-authored play look; allow live editor overlay via setPlayLookOptions.
    this.player.setLookOptions?.({
      mouseSensitivity: settings.lookSensitivity * 0.002,
      invertY: settings.invertY,
    });
    this.player.start({ position: spawnPos, yawDegrees: yaw });
    try { this._firstPersonMotion?.dispose?.(); } catch { /* ignore */ }
    this._firstPersonMotion = settings.controller === 'firstPerson'
      ? createFirstPersonMotion({
        camera: pawn.camera,
        physics: this.physics,
        getLookDelta: () => (typeof player.getLookDelta === 'function' ? player.getLookDelta() : null),
        getMotionSettings: () => settings.firstPerson.motion,
        moveSpeedEditorUnits: settings.moveSpeed,
      })
      : null;

    // Third-person / isometric show the Character's mesh (first person would put it in the
    // camera). Loads async; Stop or a new Play discards a late result.
    const playToken = this._playToken;
    const isCurrent = () => this.playerPawn === pawn && playToken === this._playToken;
    if (characterMeshAssetId && settings.controller !== 'firstPerson') {
      void attachPlayerMesh(pawn, characterMeshAssetId, this.sceneView.assetResolver, {
        capsuleHeight: playerCollision?.height,
        isCurrent,
      }).then((attached) => {
        if (attached) this._startPlayerAnimation(pawn, characterDoc, isCurrent);
        this._playerPrefabVisuals?.bindToCharacterMesh?.(pawn.getCharacterMesh?.() || null);
      });
    }
    if (characterDoc?.prefabId && typeof this.resolveCharacterPrefab === 'function') {
      void this.resolveCharacterPrefab(characterDoc.prefabId).then(async (definition) => {
        if (!definition || !isCurrent()) return;
        const attached = await attachCharacterPrefabVisuals({
          parent: pawn.getSlot?.('attachments') || pawn.root,
          definition,
          assetResolver: this.sceneView.assetResolver,
          characterMesh: pawn.getCharacterMesh?.() || null,
          isCurrent,
        });
        if (attached) {
          if (settings.controller === 'firstPerson') hideCharacterPrefabMeshes(attached.root);
          this._playerPrefabVisuals = attached;
          attached.bindToCharacterMesh?.(pawn.getCharacterMesh?.() || null);
        }
      }).catch(() => {
        /* Prefab attach failures must not abort Play */
      });
    }

    this.mode = 'play';
    this.world.mode = 'play';
    this.sceneView.setEditMode(false);
    this.sceneView.setSelection([], this.world);
    if (this.sceneView.gizmo) this.sceneView.gizmo.setVisible(false);
    // Sync play camera aspect to the current full-bleed shell (edit multi-pane
    // aspect must not stick). Re-apply size with current UI scale compensation.
    this.setSize(w, h, { uiScale: this.sceneView._uiScale });
    this.onModeChange(this.mode);

    this._equippedWeapon = defaultPlayWeapon();
    this._disposeEquippedWeaponVisuals();
    this._pendingWeaponFire = false;
    this._equippedWeaponPlay = createEquippedWeaponPlay();
    const weaponPrefabId = possession?.mode === 'playerPrefab'
      ? possession.startingWeaponPrefabId
      : undefined;
    this._equippedWeaponLoad = (
      possession?.mode === 'playerPrefab' && !weaponPrefabId
        ? Promise.resolve(defaultPlayWeapon())
        : loadEquippedPlayWeapon(this.sceneView?.assetResolver, weaponPrefabId)
    ).then((weapon) => {
      if (this.mode === 'play' && playToken === this._playToken) this._equippedWeapon = weapon;
      return weapon;
    });
    const visualWeaponId = possession?.mode === 'playerPrefab'
      ? weaponPrefabId
      : PISTOL_PREFAB_ID;
    if (settings.controller === 'firstPerson' && visualWeaponId) {
      void loadResolvedPlayWeaponPrefab(this.sceneView?.assetResolver, visualWeaponId)
        .then((definition) => attachEquippedWeaponVisuals({
          camera: pawn.camera,
          definition,
          weaponAttach: possession?.playerDef?.player?.weaponAttach || null,
          assetResolver: this.sceneView?.assetResolver,
          isCurrent,
        }).then((attached) => ({ attached, definition })))
        .then(async ({ attached, definition }) => {
          if (!attached || !isCurrent()) {
            attached?.dispose?.();
            return;
          }
          this._equippedWeaponVisuals = attached;
          this._equippedWeaponAim = createEquippedWeaponAim({ camera: pawn.camera, visuals: attached, definition });
          void createEquippedWeaponMuzzleFlash({
            camera: pawn.camera,
            visuals: attached,
            definition,
            assetResolver: this.sceneView?.assetResolver,
            qualityId: this.sceneView?.getRenderQualityId?.() || undefined,
          }).then((flash) => {
            if (this._equippedWeaponVisuals === attached) this._equippedWeaponFlash = flash;
            else flash?.dispose();
          }).catch(() => {});
          const animator = await createEquippedWeaponAnimator({
            hold: attached.hold,
            fireAnimationId: definition?.weapon?.fireAnimationId,
            equipAnimationId: definition?.weapon?.equipAnimationId,
            reloadAnimationId: definition?.weapon?.reloadAnimationId,
            holsterAnimationId: definition?.weapon?.holsterAnimationId,
            idleAnimationId: definition?.weapon?.idleAnimationId,
            walkAnimationId: definition?.weapon?.walkAnimationId,
            resolveAnimation: this.resolveAnimation,
            isCurrent,
          });
          if (!isCurrent()) {
            animator?.dispose?.();
            return;
          }
          this._equippedWeaponAnim = animator;
          if (this._pendingWeaponFire) {
            this._pendingWeaponFire = false;
            animator?.playFire?.();
          } else {
            animator?.playEquip?.();
          }
        })
        .catch(() => {
          /* Weapon visual attach failures must not abort Play */
        });
    }
    this._startMaterialSounds();
    playWorldSong(this._playAudio, this.world?.play);
    this._startHitDecals();
    this._startHitParticles();
    this._startPlayHealth();
    this._startPlayerPrefabHealth();
    this._startNpcAndCombatHud();
    this._startLoop();
  }

  _startPlayHealth() {
    try { this._playHealth?.dispose?.(); } catch { /* ignore */ }
    this._playHealth = null;
    const playToken = this._playToken;
    const health = createPlayHealth();
    this._playHealth = health;
    const resolver = this.sceneView?.assetResolver || null;
    void health.start(this.world, (id) => resolver?.getPrefabDefinition?.(id) || null).then(() => {
      if (this._playHealth !== health || playToken !== this._playToken || this.mode !== 'play') {
        health.dispose();
        return;
      }
      this._ragdollDeadHealthNpcs();
    }).catch(() => {
      /* A missing prefab must not abort Play. Actors without Health stay unchanged. */
      if (this._playHealth === health) this._ragdollDeadHealthNpcs();
    });
  }

  _startPlayerPrefabHealth() {
    this._disposePlayerPrefabHealth();
    const prefabId = this._playerPossession?.healthPrefabId;
    if (!prefabId) return;
    const playToken = this._playToken;
    const health = createPlayHealth();
    this._playerPlayHealth = health;
    const resolver = this.sceneView?.assetResolver || null;
    void resolvePlayHealthConfig(prefabId, (id) => resolver?.getPrefabDefinition?.(id) || null).then((config) => {
      if (this._playerPlayHealth !== health || playToken !== this._playToken || this.mode !== 'play') {
        health.dispose();
        return;
      }
      if (!config) return;
      return health.start({
        actors: [{
          id: PLAYER_HEALTH_INSTANCE_ID,
          prefab: { instanceId: PLAYER_HEALTH_INSTANCE_ID, prefabId, isRoot: true },
        }],
      }, (id) => resolver?.getPrefabDefinition?.(id) || null).then(() => {
        if (this._playerPlayHealth !== health || playToken !== this._playToken || this.mode !== 'play') {
          health.dispose();
          return;
        }
        health.subscribe((event) => {
          if (event?.type !== 'death' || event.instanceId !== PLAYER_HEALTH_INSTANCE_ID) return;
          if (this._playerPlayHealth !== health || playToken !== this._playToken || this.mode !== 'play') return;
          enterPlayerDeath(this);
        });
      });
    }).catch(() => {
      /* A missing Player Health block must not abort Play. */
    });
  }

  _disposePlayHealth() {
    try { this._playHealth?.dispose?.(); } catch { /* ignore */ }
    this._playHealth = null;
    this._disposePlayerPrefabHealth();
  }

  _disposePlayerPrefabHealth() {
    try { this._playerPlayHealth?.dispose?.(); } catch { /* ignore */ }
    this._playerPlayHealth = null;
  }

  getPlayHealth(id) {
    return this._playerPlayHealth?.get?.(id) || this._playHealth?.get?.(id) || null;
  }

  damagePlayHealth(id, amount) {
    return this._playerPlayHealth?.damage?.(id, amount)
      || this._playHealth?.damage?.(id, amount)
      || null;
  }

  healPlayHealth(id, amount) {
    return this._playerPlayHealth?.heal?.(id, amount)
      || this._playHealth?.heal?.(id, amount)
      || null;
  }

  subscribePlayHealth(listener) {
    const offPlayer = this._playerPlayHealth?.subscribe?.(listener) || (() => {});
    const offNpc = this._playHealth?.subscribe?.(listener) || (() => {});
    return () => {
      offPlayer();
      offNpc();
    };
  }

  getPossessedPlayerDebug() {
    const possession = this._playerPossession;
    if (!possession) return null;
    return {
      mode: possession.mode,
      playerPrefabId: possession.playerPrefabId,
      controller: this.player ? undefined : null,
      controllerId: possession.controllerDoc?.controllerId || possession.controllerDoc?.play?.controller || null,
      characterId: possession.characterDoc?.id || possession.playerDef?.player?.characterId || null,
      startingWeaponPrefabId: possession.startingWeaponPrefabId,
      health: this.getPlayHealth(PLAYER_HEALTH_INSTANCE_ID),
      weaponDamage: this._equippedWeapon?.damage ?? null,
      diagnostics: possession.diagnostics,
    };
  }

  _playNpcForce() {
    return this._combatHud?.getForce?.() ?? (this._equippedWeapon?.npcForce ?? 0.68);
  }

  _ragdollDeadHealthNpcs() {
    if (this.mode !== 'play' || this._playHealth?.isReady?.() !== true) return;
    if (!this._npcPlay && !this._enemyPlay) return;
    const camera = this.player?.camera || this.playerPawn?.camera;
    if (!camera) return;
    const force = this._playNpcForce();
    for (const npc of this._npcPlay?.list?.() || []) {
      const health = this._playHealth.get?.(npc.actorId);
      if (health?.dead && !npc.ragdolled) {
        void this._npcPlay.fire?.(camera, { force, actorId: npc.actorId });
      }
    }
    for (const enemy of this._enemyPlay?.list?.() || []) {
      const health = this._playHealth.get?.(enemy.actorId);
      if (health?.dead && !enemy.ragdolled) {
        void this._enemyPlay.fire?.(camera, { force, actorId: enemy.actorId });
      }
    }
  }

  async _applyPlayNpcHit(pick, camera, force, direction) {
    const actorId = pick?.actorId;
    if (!actorId || !camera) return;
    const playToken = this._playToken;
    const result = await resolvePlayNpcHit({
      actorId,
      actor: this.world?.getActor?.(actorId) || null,
      playHealth: this._playHealth,
      getWeaponDamage: () => this._equippedWeapon?.damage,
      waitForWeapon: () => this._equippedWeaponLoad,
      isCurrent: () => this.mode === 'play' && playToken === this._playToken,
    });
    if (!result.ragdoll) return;
    if (this.mode !== 'play' || playToken !== this._playToken) return;
    if (this._enemyPlay?.has?.(actorId)) {
      void this._enemyPlay.fire?.(camera, { force, actorId, direction });
      return;
    }
    void this._npcPlay?.fire?.(camera, { force, actorId, direction });
  }

  _combatTargets() {
    return [
      ...(this._npcPlay?.list?.() || []),
      ...(this._enemyPlay?.list?.() || []),
    ];
  }

  _startMaterialSounds() {
    this._disposeMaterialSounds();
    const resolver = this.sceneView?.assetResolver || null;
    this._playAudio = createPlayAudio({
      getAudioUrl: (id) => resolver?.getAudioUrl?.(id) || null,
    });
    this._materialSounds = createMaterialGameplaySounds({
      world: this.world,
      physics: this.physics,
      audio: this._playAudio,
      getMaterialDefinition: (id) => resolver?.getMaterialDefinition?.(id) || null,
    });
  }

  _startHitDecals() {
    this._disposeHitDecals();
    const resolver = this.sceneView?.assetResolver || null;
    this._hitDecals = createPlayHitDecals({
      world: this.world,
      sceneView: this.sceneView,
      getMaterialDefinition: (id) => resolver?.getMaterialDefinition?.(id) || null,
      getTextureUrl: (id) => resolver?.getTextureUrl?.(id) || null,
    });
  }

  _disposeMaterialSounds() {
    try { this._materialSounds?.dispose?.(); } catch { /* ignore */ }
    this._materialSounds = null;
    try { this._playAudio?.dispose?.(); } catch { /* ignore */ }
    this._playAudio = null;
  }

  _disposeHitDecals() {
    try { this._hitDecals?.dispose?.(); } catch { /* ignore */ }
    this._hitDecals = null;
  }

  _startHitParticles() {
    this._disposeHitParticles();
    const resolver = this.sceneView?.assetResolver || null;
    this._hitParticles = createPlayHitParticles({
      world: this.world,
      sceneView: this.sceneView,
      getMaterialDefinition: (id) => resolver?.getMaterialDefinition?.(id) || null,
      getParticleDefinition: (id) => resolver?.getParticleDefinition?.(id) || null,
      getTextureUrl: (id) => resolver?.getTextureUrl?.(id) || null,
    });
  }

  _disposeHitParticles() {
    try { this._hitParticles?.dispose?.(); } catch { /* ignore */ }
    this._hitParticles = null;
  }

  /**
   * Movement clips for the Character on the pawn (third-person / isometric). Optional: a Character
   * without `settings.locomotion`, a missing clip or a mismatched rig leaves the static pose.
   */
  _startPlayerAnimation(pawn, characterDoc, isCurrent) {
    const mesh = pawn?.getCharacterMesh?.() || pawn?._characterMesh || null;
    if (!mesh || !characterDoc?.settings?.locomotion) return;
    void createPlayerCharacterAnimator({
      mesh,
      characterDoc,
      resolveAnimation: this.resolveAnimation,
      isCurrent,
    }).then((result) => {
      if (!result) return;
      for (const message of result.diagnostics) console.warn(`[player animation] ${message}`);
      if (!result.animator) return;
      if (!isCurrent()) { result.animator.dispose(); return; }
      this._playerAnim = result.animator;
    }).catch((err) => {
      console.warn('[player animation] could not start', err);
    });
  }

  /** Current player animation state for diagnostics and acceptance checks (null without an animator). */
  getPlayerAnimationDebug() {
    return this._playerAnim?.getDebug?.() ?? null;
  }

  _startNpcAndCombatHud() {
    this._disposeNpcAndCombatHud();
    const token = this._playToken;
    this._combatHud = createPlayCombatHud({
      canvas: this.canvas,
      force: this._equippedWeapon?.npcForce ?? 0.68,
      onReset: () => {
        if (this.mode !== 'play' || token !== this._playToken) return;
        if (isPlayGameplayFrozen(this)) return;
        this._playHealth?.reset?.();
        void Promise.all([
          this._npcPlay?.resetAll?.(),
          this._enemyPlay?.resetAll?.(),
        ]).then(() => {
          if (this.mode !== 'play' || token !== this._playToken) return;
          this._ragdollDeadHealthNpcs();
        });
      },
    });
    // A cursor-aimed controller shows the mouse cursor in place of the centre crosshair.
    if (this.player?.aimMode === 'cursor') this._combatHud.setCrosshairVisible(false);
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', this._onPlayFirePointerDown, true);
      // A left press while the right (aim) button is held arrives as a pointermove.
      document.addEventListener('pointermove', this._onPlayFirePointerDown, true);
    }
    const enemyAspect = (this.sceneView._size?.width || 1) / Math.max(this.sceneView._size?.height || 1, 1);
    void createEnemyPlaySystem({
      scene: this.sceneView.scene,
      world: this.world,
      physics: this.physics,
      canvas: this.canvas,
      assetResolver: this.sceneView.assetResolver,
      resolveCharacter: this.resolveCharacter,
      resolveCharacterPrefab: this.resolveCharacterPrefab,
      resolveController: this.resolveController,
      resolveAnimation: this.resolveAnimation,
      isCurrent: () => token === this._playToken && this.mode === 'play',
      aspect: enemyAspect,
      getPlayerPositionMeters: () => this.physics?.getPlayerPositionMeters?.() || null,
      combat: {
        isEnemyDead: (actorId) => this._playHealth?.get?.(actorId)?.dead === true,
        damagePlayer: (amount) => this.damagePlayHealth(PLAYER_HEALTH_INSTANCE_ID, amount),
        playFireSound: (id) => { if (id) this._playAudio?.play?.(id); },
        castPlayRay: (origin, dir, range) => this.physics?.castPlayRay?.(origin, dir, range) || null,
        onWorldHit: (hit, weapon) => {
          this._materialSounds?.playBulletHit?.(hit);
          void this._hitDecals?.spawn?.(hit, weapon);
          void this._hitParticles?.spawn?.(hit);
        },
      },
    }).then((sys) => {
      if (this.mode !== 'play' || token !== this._playToken) {
        sys?.dispose?.();
        return;
      }
      this._enemyPlay = sys;
      this._ragdollDeadHealthNpcs();
    }).catch(() => {
      /* Enemy spawn failures must not abort Play */
    });
    void createNpcPlaySystem({
      scene: this.sceneView.scene,
      world: this.world,
      assetResolver: this.sceneView.assetResolver,
      resolveCharacter: this.resolveCharacter,
      resolveCharacterPrefab: this.resolveCharacterPrefab,
      resolveAnimation: this.resolveAnimation,
      isCurrent: () => token === this._playToken && this.mode === 'play',
      physics: this.physics,
      onBodyHit: (hit) => this._materialSounds?.playBodyHit?.(hit),
    }).then((sys) => {
      if (this.mode !== 'play' || token !== this._playToken) {
        sys?.dispose?.();
        return;
      }
      this._npcPlay = sys;
      this._ragdollDeadHealthNpcs();
    }).catch(() => {
      /* NPC spawn failures must not abort Play */
    });
  }

  _handlePlayFirePointerDown(e) {
    if (this.mode !== 'play' || isPlayGameplayFrozen(this)) return;
    if (e.button !== 0) return;
    if (e.type === 'pointermove' && (e.buttons & 3) !== 3) return;
    // Cursor aim never captures the mouse, so the press itself has to be on the Play canvas.
    const cursorAim = this.player?.aimMode === 'cursor';
    if (cursorAim && (e.target !== this.canvas || this.isPlayConsoleOpen())) return;
    if (!cursorAim && typeof document !== 'undefined' && document.pointerLockElement !== this.canvas) {
      return;
    }
    // Force / Reset chrome is pointer-events:auto — ignore clicks that hit it.
    if (e.target?.closest?.('.bb-play-combat-hud__bar')) return;
    e.preventDefault?.();
    const cam = this.player?.camera || this.playerPawn?.camera;
    const force = this._combatHud?.getForce?.() ?? (this._equippedWeapon?.npcForce ?? 0.68);
    this._firePlayShot(cam, force);
  }

  /** Hitscan along the controller's aim: fire sound, then nearer NPC Health hit or world hit. */
  _firePlayShot(camera, force) {
    if (!camera || isPlayGameplayFrozen(this)) return;
    if (this._equippedWeaponPlay && !this._equippedWeaponPlay.canFire(this._equippedWeaponAnim)) {
      return;
    }
    this._equippedWeaponPlay?.noteFired?.(this._equippedWeapon?.fireRate);
    this._playEquippedWeaponFire();
    const combatTargets = this._combatTargets();
    const ray = playShotRay({ player: this.player, camera, physics: this.physics, targets: combatTargets });
    const range = weaponRangeMeters(this._equippedWeapon?.range);
    const worldHit = this.physics?.castPlayRay?.(ray.origin, ray.dir, range) || null;
    const npcPick = pickNpcAlongRay(combatTargets, ray.origin, ray.dir, range);
    const shot = resolvePlayShot({ npcPick, worldHit });
    const fireSoundId = this._equippedWeapon?.fireSoundId;
    if (fireSoundId) this._playAudio?.play?.(fireSoundId);
    if (shot.kind === 'npc') {
      const pending = this._applyPlayNpcHit(shot.npcPick, camera, force, ray.dir);
      const pick = shot.npcPick;
      const actor = pick?.actorId ? this.world?.getActor?.(pick.actorId) : null;
      if (actor && pick?.point) {
        void this._hitParticles?.spawn?.({
          actor,
          point: pick.point,
          normal: pick.normal,
        });
      }
      return pending;
    }
    if (shot.kind === 'world') {
      this._materialSounds?.playBulletHit?.(shot.worldHit);
      void this._hitDecals?.spawn?.(shot.worldHit, this._equippedWeapon);
      void this._hitParticles?.spawn?.(shot.worldHit);
    }
  }

  _playEquippedWeaponFire() {
    this._equippedWeaponFlash?.fire();
    if (this._equippedWeaponAnim) {
      this._equippedWeaponAnim.playFire();
      this._pendingWeaponFire = false;
      return;
    }
    this._pendingWeaponFire = true;
  }

  _consumeEquippedWeaponKeys() {
    if (isPlayGameplayFrozen(this)) return;
    const input = this.player?.input;
    const reload = input?.consumeReload?.() === true;
    const holster = input?.consumeHolsterToggle?.() === true;
    if (this.isPlayConsoleOpen()) return;
    const play = this._equippedWeaponPlay;
    const hold = this._equippedWeaponVisuals?.hold || null;
    if (!play || !hold) return;
    if (reload) play.reload(this._equippedWeaponAnim);
    if (holster) play.toggleHolster({ anim: this._equippedWeaponAnim, hold });
  }

  _updateEquippedWeaponAim(dt) {
    const aim = this._equippedWeaponAim;
    if (!aim) return;
    const input = this.player?.input;
    const anim = this._equippedWeaponAnim;
    const wanted = input?.isAimHeld?.() === true
      && !this.isPlayConsoleOpen()
      && this._equippedWeaponPlay?.canAim(anim) === true;
    aim.update(dt, wanted);
    const scale = aim.getMotionScale();
    anim?.setMotionScale?.(scale);
    if (this._firstPersonMotion) this._firstPersonMotion.adsWeight = scale;
    if (input) input.lookScale = aim.getLookScale();
    this._combatHud?.setCrosshairVisible?.(!aim.isAimed());
  }

  _disposeEquippedWeaponVisuals() {
    this._equippedWeaponFlash?.dispose();
    this._equippedWeaponFlash = null;
    if (this._equippedWeaponAim) {
      this._equippedWeaponAim.reset();
      this._equippedWeaponAim = null;
      if (this._firstPersonMotion) this._firstPersonMotion.adsWeight = 1;
      if (this.player?.input) this.player.input.lookScale = 1;
      this._combatHud?.setCrosshairVisible?.(true);
    }
    try { this._equippedWeaponAnim?.dispose?.(); } catch { /* ignore */ }
    this._equippedWeaponAnim = null;
    this._pendingWeaponFire = false;
    this._equippedWeaponPlay?.reset?.();
    this._equippedWeaponPlay = null;
    try { this._equippedWeaponVisuals?.dispose?.(); } catch { /* ignore */ }
    this._equippedWeaponVisuals = null;
  }

  _disposeNpcAndCombatHud() {
    if (typeof document !== 'undefined') {
      document.removeEventListener('pointerdown', this._onPlayFirePointerDown, true);
      document.removeEventListener('pointermove', this._onPlayFirePointerDown, true);
    }
    try { this._npcPlay?.dispose?.(); } catch { /* ignore */ }
    this._npcPlay = null;
    try { this._enemyPlay?.dispose?.(); } catch { /* ignore */ }
    this._enemyPlay = null;
    try { this._combatHud?.dispose?.(); } catch { /* ignore */ }
    this._combatHud = null;
  }

  _disposePlayerSession() {
    // Clear both fields first and nest the calls so a throwing player.stop()
    // still disposes the pawn and cannot leave a half-torn-down session.
    this._disposeHitDecals();
    this._disposeHitParticles();
    this._disposePlayHealth();
    this._disposeMaterialSounds();
    this._disposeNpcAndCombatHud();
    disposePlayDeathOverlay(this);
    try { this._playerAnim?.dispose(); } catch { /* ignore */ }
    this._playerAnim = null;
    try { this._playerPrefabVisuals?.dispose?.(); } catch { /* ignore */ }
    this._playerPrefabVisuals = null;
    this._disposeEquippedWeaponVisuals();
    try { this._firstPersonMotion?.dispose?.(); } catch { /* ignore */ }
    this._firstPersonMotion = null;
    const { player, playerPawn } = this;
    this.player = null;
    this.playerPawn = null;
    try {
      player?.stop();
    } finally {
      playerPawn?.dispose();
    }
  }

  /** Undo a half-started Play so a failed start leaves a clean edit session. */
  _abortPlaySession() {
    this._disposePlayerSession();
    this._playerPossession = null;
    this.physics.dispose();
    this.authoredSnapshot = null;
    this._editorCamera = null;
    this.mode = 'edit';
    if (this.world) this.world.mode = 'edit';
  }

  stop() {
    if (this.mode !== 'play') {
      // Cancel a Play that is still waiting on Rapier, or a restart still initializing.
      if (this._playPending || this._restartPending) this._playToken += 1;
      return;
    }

    this._playToken += 1;
    this._playerDead = false;
    this._playConsole?.close();
    this._stopLoop();
    // Every teardown step must run even if an earlier one throws, otherwise the
    // editor is left stuck in Play with the authored world still damaged.
    // The first error still propagates after the session is back in edit mode.
    try {
      try {
        this._disposePlayerSession();
        this._playerPossession = null;
      } finally {
        try {
          this.physics.dispose();
        } finally {
          // Restore original authored state — discard runtime modifications
          if (this.authoredSnapshot) {
            const snapshot = this.authoredSnapshot;
            this.authoredSnapshot = null;
            this._applyAuthoredSnapshot(snapshot);
          }
        }
      }
    } finally {
      this.mode = 'edit';
      this.world.mode = 'edit';
      this.sceneView.setEditMode(true);
      this.sceneView.syncFromWorld(this.world);

      this._restoreEditorCamera();
      this.onModeChange(this.mode);

      this._startLoop();
    }
  }

  _captureEditorCamera() {
    const cam = this.sceneView.camera;
    this._editorCamera = {
      position: cam.position.clone(),
      quaternion: cam.quaternion.clone(),
      zoom: cam.zoom,
    };
  }

  /** Put the editor camera back exactly where the designer left it. */
  _restoreEditorCamera() {
    const cam = this.sceneView.camera;
    const saved = this._editorCamera;
    this._editorCamera = null;
    if (saved) {
      cam.position.copy(saved.position);
      cam.quaternion.copy(saved.quaternion);
      cam.zoom = saved.zoom;
      cam.updateProjectionMatrix?.();
      return;
    }
    cam.position.set(...DEFAULT_EDITOR_CAMERA_POSITION);
    cam.lookAt(...DEFAULT_EDITOR_CAMERA_TARGET);
  }

  /**
   * Capture current authored world as the restore baseline without entering play.
   * Used by tests / explicit snapshot APIs.
   */
  captureAuthoredSnapshot() {
    if (!this.world) return null;
    this.authoredSnapshot = serializeLevel(this.world);
    return this.authoredSnapshot;
  }

  restoreAuthoredSnapshot() {
    if (!this.authoredSnapshot || !this.world) return false;
    this._applyAuthoredSnapshot(this.authoredSnapshot);
    this.sceneView.syncFromWorld(this.world);
    return true;
  }

  /**
   * Replace the live world's authored fields from a serializeLevel snapshot.
   * Restores mapMode, ambient, scene, renderer, play, and postProcessing as well as actors.
   */
  _applyAuthoredSnapshot(snapshot) {
    // Snapshot came from a world already validated at Play start.
    const restored = deserializeLevel(snapshot, { validateGeometry: false });
    this.world.clear();
    this.world.name = restored.name;
    this.world.schemaVersion = restored.schemaVersion;
    this.world.mapMode = restored.mapMode;
    this.world.ambient = restored.ambient;
    this.world.scene = restored.scene;
    this.world.renderer = restored.renderer;
    this.world.play = restored.play;
    this.world.postProcessing = restored.postProcessing;
    this.world.sockets = Array.isArray(restored.sockets) ? restored.sockets : [];
    for (const actor of restored.actors) {
      this.world.addActor(actor);
    }
  }

  _startLoop() {
    if (this._running) return;
    this._running = true;
    this._suspended = isDocumentHidden();
    this._lastTime = performance.now();
    this._scheduleFrame();
  }

  _scheduleFrame() {
    if (!this._running || this._suspended || this._raf) return;
    this._raf = requestAnimationFrame(this._frameCb);
  }

  _onFrame(now) {
    this._raf = 0;
    if (!this._running || this._suspended) return;
    const dt = Math.min((now - this._lastTime) / 1000, 0.05);
    this._lastTime = now;
    try {
      this._update(dt);
      this._fpsOverlay?.tick(now);
      this._frameErrorMessage = null;
    } catch (err) {
      // One bad frame must not end the loop (the canvas would freeze for good).
      // Log each distinct error once, not every frame.
      const message = err?.message || String(err);
      if (message !== this._frameErrorMessage) {
        this._frameErrorMessage = message;
        console.error(err);
      }
    }
    this._scheduleFrame();
  }

  _stopLoop() {
    this._running = false;
    this._cancelFrame();
  }

  _cancelFrame() {
    if (this._raf) {
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
  }

  /** Stop drawing (and simulating) while hidden; resume without a time jump. */
  _handleVisibilityChange() {
    const hidden = isDocumentHidden();
    if (hidden === this._suspended) return;
    this._suspended = hidden;
    if (hidden) {
      this._cancelFrame();
      return;
    }
    if (!this._running) return;
    // Skip the hidden interval so physics does not see one giant step.
    this._lastTime = performance.now();
    this.physics.resetAccumulator();
    this._scheduleFrame();
  }

  setViewportPanes(panes) {
    this.viewportPanes = Array.isArray(panes) && panes.length > 0 ? panes : null;
  }

  /**
   * Register a callback invoked once per frame before render (edit + play).
   * Viewport uses this for fly-camera step so move matches look responsiveness.
   */
  setBeforeFrame(cb) {
    this._beforeFrame = typeof cb === 'function' ? cb : null;
  }

  _update(dt) {
    // Fly / pane sync must run before draw — a separate Viewport rAF ran after
    // render and made WASD feel a frame behind RMB look.
    if (this._beforeFrame) {
      try {
        this._beforeFrame(dt);
      } catch (err) {
        console.error(err);
      }
    }
    if (this.mode === 'play' && this._startHold) {
      // Behind a Start screen: draw (so shaders compile) without advancing the game.
      this.player?.syncCamera?.(dt);
      this.sceneView.render(this.player?.camera || this.sceneView.camera);
    } else if (this.mode === 'play' && (this._restartPending || this._playerDead)) {
      updateFrozenPlayFrame(this, dt);
    } else if (this.mode === 'play') {
      this.player?.update(dt);
      this._enemyPlay?.update?.(dt);
      this.physics.step(dt);
      this._npcPlay?.update?.(dt);
      this._enemyPlay?.afterStep?.(dt);
      this._playHealth?.update?.(dt);
      this._materialSounds?.update?.(dt);
      if (this._playerAnim) this._playerAnim.update(dt, samplePlayerMotion(this.physics));
      this._playerPrefabVisuals?.updateBoneBinds?.(this.playerPawn?.getCharacterMesh?.() || null);
      this._consumeEquippedWeaponKeys();
      this._updateEquippedWeaponAim(dt);
      this._equippedWeaponAnim?.update?.(dt, samplePlayerMotion(this.physics));
      this._equippedWeaponPlay?.update?.({
        anim: this._equippedWeaponAnim,
        hold: this._equippedWeaponVisuals?.hold || null,
        dt,
      });
      if (this.player?.aimMode === 'cursor') {
        updatePlayFacing({ player: this.player, physics: this.physics, targets: this._combatTargets() });
      }
      this.player?.syncCamera?.(dt);
      this._firstPersonMotion?.update?.(dt);
      this._equippedWeaponFlash?.update(dt);
      this.sceneView.render(this.player.camera);
    } else if (this.viewportPanes?.length) {
      this.sceneView.renderViewports(this.viewportPanes);
    } else {
      this.sceneView.render(this.sceneView.camera);
    }
  }

  startEditLoop() {
    this._startLoop();
  }

  /** Set before play() by a host with a Start screen; release it when the player starts. */
  setStartHold(held) {
    this._startHold = held === true;
    if (!this._startHold) this.player?.input?.clearHeld?.();
  }

  /** True while Player death or a restart freeze blocks gameplay input. */
  isPlayerDead() {
    return this._playerDead === true;
  }

  async restartPlay() {
    return restartPlayEncounter(this);
  }

  dispose() {
    this._disposed = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._visibilityCb);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this._onPlayConsoleKeyDown, true);
    }
    this.stop();
    this._stopLoop();
    this._playConsole?.dispose();
    this._playConsole = null;
    this._fpsOverlay?.dispose();
    this._fpsOverlay = null;
    this.sceneView.dispose();
    this.physics.dispose();
  }
}
