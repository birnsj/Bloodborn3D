import { useEffect, useRef, useState } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { DEFAULT_EDITOR_SETTINGS, LIGHT_ICON_SIZE_RANGE } from '../editorSettingsPrefs.js';
import {
  IconAlign,
  IconSnap,
  IconList,
  IconPlay,
  IconRecord,
  IconRedo,
  IconSave,
  IconSaveAs,
  IconSelect,
  IconSurface,
  IconStop,
  IconUndo,
} from '../../ui/icons.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { SAVE_AS_LABEL } from '../saveAs.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { GizmoSpaceButtons } from '../GizmoSpaceButtons.jsx';
import { useLayout } from './LayoutContext.jsx';
import {
  GridExtentField,
  GridSizeField,
  RotationSnapField,
  ScaleSnapField,
  SnapToggleField,
} from './GridSnapControls.jsx';
import { UvEditControls } from './UvEditControls.jsx';
import { useSessionRecorder } from '../sessionRecorder/useSessionRecorder.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { PlayWindowMenu } from '../play/PlayWindowMenu.jsx';
import { RenderQualityMenu } from '../play/RenderQualityMenu.jsx';
import { launchGameFromEditor } from '../play/launchGameAction.js';
import {
  fetchStickyNotesDoc,
  getStickyNotesVisibleSync,
  persistStickyNotesDoc,
  requestAddStickyNote,
  STICKY_NOTES_CHANGED_EVENT,
} from '../stickyNotes/stickyNotesApi.js';
import { setStickyNotesVisible } from '../stickyNotes/stickyNotesModel.js';
import {
  CHECKLISTS_CHANGED_EVENT,
  fetchChecklistsDoc,
  getChecklistsDocSync,
  getChecklistsVisibleSync,
  persistChecklistsDoc,
} from '../checklists/checklistsApi.js';
import { setChecklistsVisible } from '../checklists/checklistsModel.js';

export function LevelToolBar() {
  const { alert } = useEditorDialogs();
  const {
    mode,
    tool,
    setTool,
    setSelectedSurface,
    setAlignReferenceSurface,
    geometryMode,
    setGeometryMode,
    setGeometrySelection,
    setStatus,
    canUndo,
    canRedo,
    saveLevel,
    saveLevelAs,
    undo,
    redo,
    play,
    stop,
    status,
    levels,
    pivotEditMode,
    setPivotEditMode,
    runtimeRef,
    snapTwoD,
    setSnapTwoD,
    setSnapSource,
  } = useEditor();
  const { settings, patchSettings } = useEditorSettings();
  const { layout, togglePanel } = useLayout();

  const recorder = useSessionRecorder();
  const lastRecorderError = useRef(null);
  const [notesVisible, setNotesVisible] = useState(() => getStickyNotesVisibleSync());
  const [checklistVisible, setChecklistVisible] = useState(() => getChecklistsVisibleSync());

  useEffect(() => {
    if (!recorder.error || recorder.error === lastRecorderError.current) return;
    lastRecorderError.current = recorder.error;
    void alert(recorder.error, { title: 'Recording' });
  }, [recorder.error, alert]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const doc = await fetchStickyNotesDoc();
      if (!cancelled) setNotesVisible(doc.visible !== false);
    })();
    const onChanged = (e) => {
      if (e?.detail) setNotesVisible(e.detail.visible !== false);
    };
    window.addEventListener(STICKY_NOTES_CHANGED_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(STICKY_NOTES_CHANGED_EVENT, onChanged);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const doc = await fetchChecklistsDoc();
      if (!cancelled) setChecklistVisible(doc.visible === true);
    })();
    const onChanged = (e) => {
      if (e?.detail) setChecklistVisible(e.detail.visible === true);
    };
    window.addEventListener(CHECKLISTS_CHANGED_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(CHECKLISTS_CHANGED_EVENT, onChanged);
    };
  }, []);

  const onToggleNotesVisible = async (checked) => {
    setNotesVisible(checked);
    const doc = await fetchStickyNotesDoc();
    await persistStickyNotesDoc(setStickyNotesVisible(doc, checked));
  };

  const onToggleChecklist = async () => {
    const next = !checklistVisible;
    setChecklistVisible(next);
    // Use session/local cache — never re-GET the API here (that raced with typed edits).
    const doc = getChecklistsDocSync();
    await persistChecklistsDoc(setChecklistsVisible(doc, next));
  };

  const isPlay = mode === 'play';
  const playReason = isPlay ? 'Unavailable during Play mode.' : null;
  const undoReason = isPlay
    ? 'Unavailable during Play mode.'
    : (!canUndo ? 'Nothing to undo.' : null);
  const redoReason = isPlay
    ? 'Unavailable during Play mode.'
    : (!canRedo ? 'Nothing to redo.' : null);
  const recordReason = !recorder.supported
    ? 'Screen recording is not supported in this browser.'
    : (recorder.error || null);

  return (
    <div className="bb-level-toolbar">
      <div className="bb-seg">
        <button
          type="button"
          className="bb-btn bb-btn--icon"
          disabled={isPlay}
          title="Save"
          onClick={() => saveLevel()}
          {...helpProps('toolbar.save', playReason)}
        >
          <IconSave />
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--icon"
          disabled={isPlay}
          title={SAVE_AS_LABEL}
          aria-label="Save Level As"
          onClick={() => saveLevelAs()}
          {...helpProps('toolbar.saveAs', playReason)}
        >
          <IconSaveAs />
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--icon"
          disabled={isPlay || !canUndo}
          title="Undo"
          onClick={() => undo()}
          {...helpProps('toolbar.undo', undoReason)}
        >
          <IconUndo />
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--icon"
          disabled={isPlay || !canRedo}
          title="Redo"
          onClick={() => redo()}
          {...helpProps('toolbar.redo', redoReason)}
        >
          <IconRedo />
        </button>
      </div>

      <div className="bb-toolbar-divider" />

      <div className="bb-seg">
        <button
          type="button"
          className={`bb-btn${tool === 'select' && !isPlay ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="Select / gizmo · W move · E rotate · R scale (R again = Unreal gizmo) · Tab next mode"
          onClick={() => {
            setTool('select');
            setSelectedSurface(null);
            setAlignReferenceSurface(null);
            setGeometrySelection(null);
          }}
          {...helpProps('toolbar.select', playReason)}
        >
          <IconSelect /> Select
        </button>
        <button
          type="button"
          className={`bb-btn${tool === 'surface' && !isPlay ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="Surface Selection — click a face; Shift+click adds faces"
          onClick={() => {
            setAlignReferenceSurface(null);
            setTool('surface');
          }}
          {...helpProps('toolbar.surface', playReason)}
        >
          <IconSurface /> Surface
        </button>
        <button
          type="button"
          className={`bb-btn${tool === 'align' && !isPlay ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="Align to Neighbor — click reference face, then target face"
          onClick={() => {
            setSelectedSurface(null);
            setAlignReferenceSurface(null);
            setTool('align');
            setStatus?.('Align: click reference surface.');
          }}
          {...helpProps('toolbar.align', playReason)}
        >
          <IconAlign /> Align
        </button>
        <button
          type="button"
          className={`bb-btn${tool === 'snap' && !isPlay ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="Snap — click a vertex on the selection, then a target vertex"
          onClick={() => {
            setSelectedSurface(null);
            setAlignReferenceSurface(null);
            setGeometrySelection(null);
            setSnapSource?.(null);
            const next = tool === 'snap' ? 'select' : 'snap';
            setTool(next);
            setStatus?.(next === 'snap'
              ? 'Snap: click a vertex on the selection to set a temporary pivot.'
              : 'Snap off');
          }}
          {...helpProps('toolbar.snap', playReason)}
        >
          <IconSnap /> Snap
        </button>
        {tool === 'snap' && !isPlay ? (
          <button
            type="button"
            className={`bb-btn${snapTwoD ? ' bb-btn--active' : ''}`}
            disabled={isPlay}
            title="2D snap — ignore the axis perpendicular to the active view"
            onClick={() => {
              const next = !snapTwoD;
              setSnapTwoD?.(next);
              setStatus?.(next ? 'Snap 2D on' : 'Snap 2D off');
            }}
            {...helpProps('toolbar.snapTwoD', playReason)}
          >
            2D
          </button>
        ) : null}
        <button
          type="button"
          className={`bb-btn${tool === 'uv' && !isPlay ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="UV edit (U) — click a face for the widget; drag the face or a handle; T scroll · E rotate · R scale · Tab next; arrow keys for precise steps"
          onClick={() => {
            const next = tool === 'uv' ? 'select' : 'uv';
            setPivotEditMode(false);
            setSelectedSurface(null);
            setAlignReferenceSurface(null);
            setTool(next);
            setStatus?.(next === 'uv' ? 'UV edit on — click a face for the widget, drag the face, or use the arrow keys' : 'UV edit off');
          }}
          {...helpProps('toolbar.uvEdit', playReason)}
        >
          UV
        </button>
      </div>
      {tool === 'uv' && !isPlay ? <UvEditControls /> : null}

      <div className="bb-toolbar-divider" />

      <div className="bb-seg">
        <button
          type="button"
          className={`bb-btn${tool === 'geometry' && geometryMode === 'face' && !isPlay ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="Geometry Face — select and move ConvexBrush faces"
          onClick={() => {
            setSelectedSurface(null);
            setAlignReferenceSurface(null);
            setGeometryMode('face');
            setTool('geometry');
            setStatus?.('Face mode — click a ConvexBrush face.');
          }}
          {...helpProps('toolbar.geometryFace', playReason)}
        >
          Face
        </button>
        <button
          type="button"
          className={`bb-btn${tool === 'geometry' && geometryMode === 'edge' && !isPlay ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="Geometry Edge — select and move ConvexBrush edges"
          onClick={() => {
            setSelectedSurface(null);
            setAlignReferenceSurface(null);
            setGeometryMode('edge');
            setTool('geometry');
            setStatus?.('Edge mode — click near a ConvexBrush edge (Alt = x-ray).');
          }}
          {...helpProps('toolbar.geometryEdge', playReason)}
        >
          Edge
        </button>
        <button
          type="button"
          className={`bb-btn${tool === 'geometry' && geometryMode === 'vertex' && !isPlay ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="Geometry Vertex — select and move ConvexBrush vertices"
          onClick={() => {
            setSelectedSurface(null);
            setAlignReferenceSurface(null);
            setGeometryMode('vertex');
            setTool('geometry');
            setStatus?.('Vertex mode — click near a ConvexBrush vertex (Alt = x-ray). Move only.');
          }}
          {...helpProps('toolbar.geometryVertex', playReason)}
        >
          Vertex
        </button>
      </div>

      <div className="bb-toolbar-divider" />

      <GridSizeField disabled={isPlay} disabledReason={playReason} />
      <GridExtentField disabled={isPlay} disabledReason={playReason} />
      <RotationSnapField disabled={isPlay} disabledReason={playReason} />
      <ScaleSnapField disabled={isPlay} disabledReason={playReason} />
      <button
        type="button"
        className={`bb-btn${pivotEditMode ? ' bb-btn--active' : ''}`}
        disabled={isPlay}
        title="Pivot Edit (P) — move the actor origin without moving geometry"
        onClick={() => {
          const next = !pivotEditMode;
          setPivotEditMode(next);
          setStatus(next ? 'Pivot edit on — drag the gizmo' : 'Pivot edit off');
        }}
        {...helpProps('toolbar.pivotEdit', playReason)}
      >
        Pivot
      </button>
      <div className="bb-toolbar-divider" />
      <SnapToggleField disabled={isPlay} disabledReason={playReason} />
      <GizmoSpaceButtons disabled={isPlay} disabledReason={playReason} />
      <label
        className="bb-toolbar-field"
        {...helpProps(
          'toolbar.showLights',
          playReason,
          settings.showLightHelpers !== false
            ? 'Light gizmos shown'
            : 'Light gizmos hidden (lights still illuminate)',
        )}
      >
        <input
          type="checkbox"
          checked={settings.showLightHelpers !== false}
          disabled={isPlay}
          onChange={(e) => patchSettings({ showLightHelpers: e.target.checked })}
        />
        <span>Lights</span>
      </label>
      <label
        className="bb-toolbar-field"
        {...helpProps(
          'toolbar.lightIconSize',
          playReason || (settings.showLightHelpers === false
            ? 'Turn Lights on to adjust icon size.'
            : null),
          `Light icons ${settings.lightIconSize ?? DEFAULT_EDITOR_SETTINGS.lightIconSize} px`,
        )}
      >
        <span>Icons</span>
        <ScrubNumberInput
          className="bb-input bb-input--narrow"
          min={LIGHT_ICON_SIZE_RANGE.min}
          max={LIGHT_ICON_SIZE_RANGE.max}
          step={1}
          value={settings.lightIconSize ?? DEFAULT_EDITOR_SETTINGS.lightIconSize}
          disabled={isPlay || settings.showLightHelpers === false}
          onChange={(v) => patchSettings({ lightIconSize: Math.round(v) })}
          aria-label="Light icon size"
        />
      </label>
      <label
        className="bb-toolbar-field"
        {...helpProps(
          'toolbar.showSelectionBounds',
          playReason,
          settings.showSelectionBounds !== false ? 'Selection boxes shown' : 'Selection boxes hidden (tint stays)',
        )}
      >
        <input
          type="checkbox"
          checked={settings.showSelectionBounds !== false}
          disabled={isPlay}
          onChange={(e) => patchSettings({ showSelectionBounds: e.target.checked })}
        />
        <span>Bounds</span>
      </label>
      <label
        className="bb-toolbar-field"
        {...helpProps(
          'toolbar.showSubtract',
          playReason,
          settings.showSubtractVolumes ? 'Fill volumes shown' : 'Fill volumes hidden',
        )}
      >
        <input
          type="checkbox"
          checked={settings.showSubtractVolumes !== false}
          disabled={isPlay}
          onChange={(e) => patchSettings({ showSubtractVolumes: e.target.checked })}
        />
        <span>Subtract</span>
      </label>
      <label
        className="bb-toolbar-field"
        {...helpProps(
          'toolbar.showSubtractEdges',
          playReason,
          settings.showSubtractEdges !== false ? 'Cutter edge lines shown' : 'Cutter edge lines hidden',
        )}
      >
        <input
          type="checkbox"
          checked={settings.showSubtractEdges !== false}
          disabled={isPlay}
          onChange={(e) => patchSettings({ showSubtractEdges: e.target.checked })}
        />
        <span>Edges</span>
      </label>
      <label
        className="bb-toolbar-field"
        {...helpProps(
          'toolbar.subtractOpacity',
          playReason || (settings.showSubtractVolumes === false
            ? 'Turn Subtract on to adjust fill opacity.'
            : null),
          `Fill opacity ${Math.round((settings.subtractVolumeOpacity ?? 0.14) * 100)}%`,
        )}
      >
        <span>Opacity</span>
        <ScrubNumberInput
          className="bb-input bb-input--narrow"
          min={0}
          max={100}
          step={1}
          value={Math.round((settings.subtractVolumeOpacity ?? 0.14) * 100)}
          disabled={isPlay || settings.showSubtractVolumes === false}
          onChange={(v) => patchSettings({
            subtractVolumeOpacity: Math.min(1, Math.max(0, Math.round(v) / 100)),
          })}
          aria-label="Subtract fill opacity"
        />
      </label>
      <button
        type="button"
        className="bb-btn"
        disabled={isPlay}
        title="Reset all viewport cameras to home"
        onClick={() => {
          window.dispatchEvent(new CustomEvent('bb:reset-all-views'));
        }}
        {...helpProps('toolbar.resetAllViews', playReason)}
      >
        Reset Views
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={isPlay}
        title="Add sticky note"
        onClick={() => requestAddStickyNote()}
        {...helpProps('stickyNotes.add', playReason)}
      >
        Note
      </button>
      <label
        className="bb-toolbar-field"
        title={notesVisible ? 'Hide sticky notes' : 'Show sticky notes'}
        {...helpProps('stickyNotes.visible', playReason)}
      >
        <input
          type="checkbox"
          checked={notesVisible}
          disabled={isPlay}
          onChange={(e) => {
            void onToggleNotesVisible(e.target.checked);
          }}
          aria-label="Show sticky notes"
        />
        <span>Show</span>
      </label>
      <button
        type="button"
        className={`bb-btn${checklistVisible ? ' is-active' : ''}`}
        disabled={isPlay}
        title={checklistVisible ? 'Hide checklist' : 'Show checklist'}
        onClick={() => { void onToggleChecklist(); }}
        {...helpProps('checklists.toggle', playReason)}
      >
        Checklist
      </button>
      <button
        type="button"
        className={`bb-btn${layout.layersVisible ? ' is-active' : ''}`}
        title="Show or hide the Layers window"
        aria-pressed={Boolean(layout.layersVisible)}
        onClick={() => togglePanel('layersVisible')}
        {...helpProps('panel.layers')}
      >
        <IconList /> Layers
      </button>

      <div className="bb-level-toolbar__end">
        <span className="bb-toolbar-status" title={status}>{status}</span>
        <div className="bb-seg bb-recorder-seg">
          {recorder.isRecording && (
            <span
              className="bb-recorder-indicator"
              title={recorder.error || 'Recording'}
              {...helpProps('toolbar.recordStop')}
            >
              <span className="bb-recorder-dot" aria-hidden />
              REC {recorder.elapsedLabel}
            </span>
          )}
          {!recorder.isRecording ? (
            <button
              type="button"
              className="bb-btn bb-btn--record"
              disabled={!recorder.supported || recorder.isBusy}
              onClick={() => { void recorder.start(); }}
              title="Record session"
              {...helpProps('toolbar.record', recordReason)}
            >
              <IconRecord /> Record
            </button>
          ) : (
            <button
              type="button"
              className="bb-btn bb-btn--record is-active"
              disabled={recorder.isBusy}
              onClick={() => { void recorder.stop({ save: true }); }}
              title="Stop recording"
              {...helpProps('toolbar.recordStop')}
            >
              <IconStop /> Stop Rec
            </button>
          )}
        </div>
        <RenderQualityMenu runtimeRef={runtimeRef} />
        <div className="bb-seg bb-seg--play">
          <PlayWindowMenu
            isPlay={isPlay}
            onPlay={() => play()}
            settings={settings}
            patchSettings={patchSettings}
          />
          <button
            type="button"
            className="bb-btn"
            disabled={isPlay}
            onClick={() => {
              void launchGameFromEditor({
                alert,
                editorSettings: settings,
                levels,
                setStatus,
              }).catch(() => { /* alert already shown */ });
            }}
            title="Launch Game (Starting Map)"
            {...helpProps('toolbar.launchGame', playReason)}
          >
            <IconPlay /> Launch Game
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={!isPlay}
            onClick={() => stop()}
            title="Stop"
            {...helpProps('toolbar.stop', !isPlay ? 'Only available while Playing.' : null)}
          >
            <IconStop /> Stop
          </button>
        </div>
      </div>
    </div>
  );
}
