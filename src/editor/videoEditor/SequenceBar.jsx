import { useMemo } from 'react';
import { listByKind } from '../../assets/AssetRegistry.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  cancelExport,
  dismissExport,
  exportSequence,
  newSequence,
  openSequence,
  saveSequence,
  saveSequenceAs,
} from './sequenceFiles.js';
import { useVideoEditor } from './videoEditorStore.js';
import { redo, undo } from './videoEditorActions.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { SAVE_AS_LABEL, promptSaveAsName } from '../saveAs.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { EditorActionBar } from '../layout/EditorActionBar.jsx';
import { IconExport, IconPlus, IconRedo, IconSave, IconSaveAs, IconUndo } from '../../ui/icons.jsx';

/** Top strip: which sequence is open, plus New / Undo / Redo / Save / Save As / Export. */
export function SequenceBar({ registry, refreshRegistry }) {
  const { seq, ui, dirty, duration, canUndo, canRedo } = useVideoEditor();
  const { prompt } = useEditorDialogs();
  const timelines = useMemo(
    () => listByKind(registry, 'timeline').sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [registry],
  );
  const job = ui.renderJob;
  const running = job?.state === 'running';
  const pct = Math.round((job?.progress || 0) * 100);

  const onSaveAs = async () => {
    const name = await promptSaveAsName(prompt, { kindLabel: 'Sequence', currentName: seq.name });
    if (name) await saveSequenceAs({ name, refreshRegistry });
  };

  return (
    <div className="bb-ve-bar">
      <span className="bb-ve-bar__name" title={ui.timelineAssetId ? 'Saved in Timelines/' : 'Not saved yet'}>
        {seq.name}{dirty ? ' •' : ''}
      </span>
      <EditorActionBar
        label="Movie Works actions"
        groups={[{
          label: 'Sequence',
          actions: [
            {
              label: 'Save',
              primary: true,
              large: true,
              onClick: () => saveSequence({ refreshRegistry }),
              icon: <IconSave width={20} height={20} />,
              help: helpProps('videoEditor.save'),
            },
            {
              label: SAVE_AS_LABEL,
              large: true,
              onClick: () => { void onSaveAs(); },
              icon: <IconSaveAs width={20} height={20} />,
              help: helpProps('videoEditor.saveAs'),
            },
            {
              label: 'Undo',
              large: true,
              disabled: !canUndo,
              onClick: undo,
              icon: <IconUndo width={20} height={20} />,
            },
            {
              label: 'Redo',
              large: true,
              disabled: !canRedo,
              onClick: redo,
              icon: <IconRedo width={20} height={20} />,
            },
            {
              label: 'New',
              onClick: newSequence,
              icon: <IconPlus />,
              help: helpProps('videoEditor.new'),
            },
            {
              label: 'Export mp4',
              primary: true,
              disabled: running || duration < 1,
              onClick: () => exportSequence({ refreshRegistry }),
              icon: <IconExport />,
              help: helpProps('videoEditor.export'),
            },
          ],
        }]}
      />
      <span {...helpProps('videoEditor.open')}>
        <AssetSelect
          className="bb-ve-select"
          value=""
          assets={timelines}
          leading={[{ value: '', label: 'Open…' }]}
          ariaLabel="Open a saved timeline"
          onChange={(id) => id && openSequence(id)}
        />
      </span>
      <span className="bb-ve-bar__spacer" />
      {job ? (
        <span className={`bb-ve-render is-${job.state}`} role="status">
          {running ? (
            <>
              <span className="bb-ve-render__bar"><i style={{ width: `${pct}%` }} /></span>
              <span>Rendering {pct}%</span>
              <button type="button" className="bb-ve-btn" onClick={cancelExport}>Cancel</button>
            </>
          ) : (
            <>
              <span>{job.state === 'done' ? 'Export finished' : job.state === 'cancelled' ? 'Export cancelled' : 'Export failed'}</span>
              <button type="button" className="bb-ve-btn" onClick={dismissExport}>Dismiss</button>
            </>
          )}
        </span>
      ) : null}
    </div>
  );
}
