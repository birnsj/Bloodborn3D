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
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { SAVE_AS_LABEL, promptSaveAsName } from '../saveAs.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';

/** Top strip: which sequence is open, plus New / Open / Save / Save As / Export. */
export function SequenceBar({ registry, refreshRegistry }) {
  const { seq, ui, dirty, duration } = useVideoEditor();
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
      <button type="button" className="bb-ve-btn" onClick={newSequence} {...helpProps('videoEditor.new')}>New</button>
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
      <button type="button" className="bb-ve-btn" onClick={() => saveSequence({ refreshRegistry })} {...helpProps('videoEditor.save')}>
        Save
      </button>
      <button type="button" className="bb-ve-btn" onClick={() => { void onSaveAs(); }} {...helpProps('videoEditor.saveAs')}>
        {SAVE_AS_LABEL}
      </button>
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
      <button
        type="button"
        className="bb-ve-btn bb-ve-btn--primary"
        disabled={running || duration < 1}
        onClick={() => exportSequence({ refreshRegistry })}
        {...helpProps('videoEditor.export')}
      >
        Export mp4
      </button>
    </div>
  );
}
