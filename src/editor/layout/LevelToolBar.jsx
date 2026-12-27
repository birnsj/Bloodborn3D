import { useEffect, useRef, useState } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import {
  IconAlign,
  IconSnap,
  IconLayers,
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
import { ResetViewIcon } from '../../ui/ResetViewIcon.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { SAVE_AS_LABEL } from '../saveAs.js';
import { GizmoSpaceButtons } from '../GizmoSpaceButtons.jsx';
import { useLayout } from './LayoutContext.jsx';
import {
  GridExtentField,
  GridSizeField,
  RotationSnapField,
  ScaleSnapField,
} from './GridSnapControls.jsx';
import { useSessionRecorder } from '../sessionRecorder/useSessionRecorder.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { PlayWindowMenu } from '../play/PlayWindowMenu.jsx';
import { RenderQualityMenu } from '../play/RenderQualityMenu.jsx';
import { launchGameFromEditor } from '../play/launchGameAction.js';
import {
  fetchStickyNotesDoc,
  getStickyNotesDocSync,
  getStickyNotesVisibleSync,
  persistStickyNotesDoc,
  STICKY_NOTES_CHANGED_EVENT,
} from '../stickyNotes/stickyNotesApi.js';
import { applyStickyNoteButton, notesForLevel } from '../stickyNotes/stickyNotesModel.js';
import {
  CHECKLISTS_CHANGED_EVENT,
  fetchChecklistsDoc,
  getChecklistsDocSync,
  getChecklistsVisibleSync,
  persistChecklistsDoc,
} from '../checklists/checklistsApi.js';
import { setChecklistsVisible } from '../checklists/checklistsModel.js';

function ToolbarGroup({ label, children }) {
  return (
    <div className="bb-toolbar-group" role="group" aria-label={label}>
      {children}
    </div>
  );
}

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
    levels,
    levelName,
    pivotEditMode,
    setPivotEditMode,
    runtimeRef,
    setSnapSource,
  } = useEditor();
  const { settings, patchSettings } = useEditorSettings();
  const { layout, togglePanel } = useLayout();

  const recorder = useSessionRecorder();
  const lastRecorderError = useRef(null);
  const [notesVisible, setNotesVisible] = useState(() => getStickyNotesVisibleSync());
  const [hasNotes, setHasNotes] = useState(() => notesForLevel(getStickyNotesDocSync(), levelName).length > 0);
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
      if (!cancelled) {
        setNotesVisible(doc.visible !== false);
        setHasNotes(notesForLevel(doc, levelName).length > 0);
      }
    })();
    const onChanged = (e) => {
      if (!e?.detail) return;
      setNotesVisible(e.detail.visible !== false);
      setHasNotes(notesForLevel(e.detail, levelName).length > 0);
    };
    window.addEventListener(STICKY_NOTES_CHANGED_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(STICKY_NOTES_CHANGED_EVENT, onChanged);
    };
  }, [levelName]);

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

  const onToggleNotes = async () => {
    // Use session/local cache — never re-GET the API here (same as Checklist).
    const next = applyStickyNoteButton(getStickyNotesDocSync(), levelName);
    setNotesVisible(next.visible !== false);
    setHasNotes(notesForLevel(next, levelName).length > 0);
    await persistStickyNotesDoc(next);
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
    <div className="bb-level-toolbar" role="toolbar" aria-label="Level tools">
      {/* Only this part scrolls. A scrolling box clips its menus, so Quality and Play stay outside it. */}
      <div className="bb-level-toolbar__tools">
      <div className="bb-seg" role="group" aria-label="File">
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
          aria-label="Undo"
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
          aria-label="Redo"
          onClick={() => redo()}
          {...helpProps('toolbar.redo', redoReason)}
        >
          <IconRedo />
        </button>
      </div>

      <div className="bb-toolbar-divider" />

      <ToolbarGroup label="Edit">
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
      </ToolbarGroup>

      <div className="bb-toolbar-divider" />

      <ToolbarGroup label="Brush">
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
      </ToolbarGroup>

      <div className="bb-toolbar-divider" />

      <ToolbarGroup label="Layers">
        <button
          type="button"
          className={`bb-btn${layout.layersVisible ? ' is-active' : ''}`}
          title="Show or hide the Layers window"
          aria-pressed={Boolean(layout.layersVisible)}
          onClick={() => togglePanel('layersVisible')}
          {...helpProps('panel.layers')}
        >
          <IconLayers /> Layers
        </button>
      </ToolbarGroup>

      <div className="bb-toolbar-divider" />

      <ToolbarGroup label="Grid">
        <GridSizeField disabled={isPlay} disabledReason={playReason} />
        <GridExtentField disabled={isPlay} disabledReason={playReason} />
        <RotationSnapField disabled={isPlay} disabledReason={playReason} />
        <ScaleSnapField disabled={isPlay} disabledReason={playReason} />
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
      </ToolbarGroup>

      <div className="bb-toolbar-divider" />

      <ToolbarGroup label="Transform">
        <button
          type="button"
          className={`bb-btn${pivotEditMode ? ' bb-btn--active' : ''}`}
          disabled={isPlay}
          title="Pivot Edit (P) — move the selected actor origin in this level; other actors and the mesh asset stay unchanged"
          onClick={() => {
            const next = !pivotEditMode;
            setPivotEditMode(next);
            setStatus(next ? 'Pivot edit on — drag the gizmo. Changes only the selected actors in this level.' : 'Pivot edit off');
          }}
          {...helpProps('toolbar.pivotEdit', playReason)}
        >
          Pivot
        </button>
        <GizmoSpaceButtons disabled={isPlay} disabledReason={playReason} />
      </ToolbarGroup>

      <div className="bb-toolbar-divider" />

      <ToolbarGroup label="View">
        <button
          type="button"
          className="bb-viewport-pane-reset"
          disabled={isPlay}
          title="Reset all viewport cameras to home"
          aria-label="Reset Views"
          onClick={() => {
            window.dispatchEvent(new CustomEvent('bb:reset-all-views'));
          }}
          {...helpProps('toolbar.resetAllViews', playReason)}
        >
          <ResetViewIcon />
        </button>
        <button
          type="button"
          className={`bb-btn${notesVisible ? ' is-active' : ''}`}
          disabled={isPlay}
          title={!hasNotes ? 'Add sticky note' : notesVisible ? 'Hide sticky notes' : 'Show sticky notes'}
          aria-pressed={notesVisible}
          onClick={() => { void onToggleNotes(); }}
          {...helpProps('stickyNotes.toggle', playReason)}
        >
          Note
        </button>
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
      </ToolbarGroup>
      </div>

      <div className="bb-level-toolbar__end">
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
              className="bb-btn bb-btn--icon bb-btn--record"
              disabled={!recorder.supported || recorder.isBusy}
              onClick={() => { void recorder.start(); }}
              title="Record session"
              aria-label="Record session"
              {...helpProps('toolbar.record', recordReason)}
            >
              <IconRecord />
            </button>
          ) : (
            <button
              type="button"
              className="bb-btn bb-btn--icon bb-btn--record is-active"
              disabled={recorder.isBusy}
              onClick={() => { void recorder.stop({ save: true }); }}
              title="Stop recording"
              aria-label="Stop recording"
              {...helpProps('toolbar.recordStop')}
            >
              <IconStop />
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
            className="bb-btn bb-btn--icon"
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
            aria-label="Launch Game"
            {...helpProps('toolbar.launchGame', playReason)}
          >
            <IconPlay />
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--icon"
            disabled={!isPlay}
            onClick={() => stop()}
            title="Stop"
            aria-label="Stop"
            {...helpProps('toolbar.stop', !isPlay ? 'Only available while Playing.' : null)}
          >
            <IconStop />
          </button>
        </div>
      </div>
    </div>
  );
}
