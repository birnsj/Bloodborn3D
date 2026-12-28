import { useMemo, useState } from 'react';
import { LINE_PRODUCER_KINDS, LINE_PRODUCER_KIND_LABELS } from '../../assets/lineProducerScan.js';
import {
  LINE_PRODUCER_NAMING_FORMATS,
  LINE_PRODUCER_NAMING_FORMAT_LABELS,
  defaultLineProducerRules,
  normalizeLineProducerRules,
  validateLineProducerFolder,
} from '../../assets/lineProducerRules.js';
import { ENGINE_CONTENT_ROOT, PROJECT_CONTENT_ROOT } from '../../assets/projectEngineContent.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';

function contentFolders(folders) {
  return [...new Set((folders || []).filter((folder) => (
    folder === PROJECT_CONTENT_ROOT
    || folder === ENGINE_CONTENT_ROOT
    || String(folder).startsWith(`${PROJECT_CONTENT_ROOT}/`)
    || String(folder).startsWith(`${ENGINE_CONTENT_ROOT}/`)
  )))].sort((a, b) => a.localeCompare(b));
}

export function LineProducerRulesDialog({
  rules,
  folders,
  onSave,
  onCancel,
}) {
  const [draft, setDraft] = useState(() => normalizeLineProducerRules(rules));
  const [kind, setKind] = useState(LINE_PRODUCER_KINDS[0]);
  const [error, setError] = useState('');
  const options = useMemo(() => contentFolders(folders), [folders]);
  const typeRule = draft.types[kind];

  const patchType = (patch) => {
    setDraft((prev) => ({
      ...prev,
      types: { ...prev.types, [kind]: { ...prev.types[kind], ...patch } },
    }));
  };

  const save = async () => {
    if (typeRule.destinationFolder) {
      const checked = validateLineProducerFolder(typeRule.destinationFolder);
      if (!checked.ok) {
        setError(checked.error);
        return;
      }
    }
    for (const value of LINE_PRODUCER_KINDS) {
      const dest = draft.types[value].destinationFolder;
      if (!dest) continue;
      const checked = validateLineProducerFolder(dest);
      if (!checked.ok) {
        setError(`${LINE_PRODUCER_KIND_LABELS[value]}: ${checked.error}`);
        return;
      }
    }
    setError('');
    try {
      await onSave(normalizeLineProducerRules(draft));
    } catch (err) {
      setError(err?.message || 'Could not save rules.');
    }
  };

  return (
    <div className="bb-lineprod-rules" role="dialog" aria-label="Line Producer rules">
      <header className="bb-lineprod-rules__bar">
        <strong>Organization rules</strong>
        <WindowCloseButton onClick={onCancel} title="Cancel rules" />
      </header>
      <div className="bb-lineprod-rules__body">
        <div className="bb-lineprod-rules__kinds">
          {LINE_PRODUCER_KINDS.map((value) => (
            <button
              key={value}
              type="button"
              className={value === kind ? 'is-active' : ''}
              onClick={() => setKind(value)}
            >
              {LINE_PRODUCER_KIND_LABELS[value]}
            </button>
          ))}
        </div>
        <label className="bb-lineprod-rules__row">
          <input
            type="checkbox"
            checked={typeRule.enabled}
            onChange={(event) => patchType({ enabled: event.target.checked })}
          />
          Enable {LINE_PRODUCER_KIND_LABELS[kind]} rules
        </label>
        <label className="bb-lineprod-rules__row">
          Prefix
          <input
            value={typeRule.prefix}
            aria-label={`${LINE_PRODUCER_KIND_LABELS[kind]} prefix`}
            onChange={(event) => patchType({ prefix: event.target.value })}
            {...helpProps('lineProducer.rulesPrefix')}
          />
        </label>
        <label className="bb-lineprod-rules__row">
          Suffix
          <input
            value={typeRule.suffix}
            aria-label={`${LINE_PRODUCER_KIND_LABELS[kind]} suffix`}
            onChange={(event) => patchType({ suffix: event.target.value })}
          />
        </label>
        <label className="bb-lineprod-rules__row">
          Naming format
          <select
            value={typeRule.namingFormat}
            aria-label={`${LINE_PRODUCER_KIND_LABELS[kind]} naming format`}
            onChange={(event) => patchType({ namingFormat: event.target.value })}
          >
            {LINE_PRODUCER_NAMING_FORMATS.map((value) => (
              <option key={value} value={value}>{LINE_PRODUCER_NAMING_FORMAT_LABELS[value]}</option>
            ))}
          </select>
        </label>
        <label className="bb-lineprod-rules__row">
          <input
            type="checkbox"
            checked={typeRule.numbering.enabled}
            onChange={(event) => patchType({
              numbering: { ...typeRule.numbering, enabled: event.target.checked },
            })}
          />
          Automatic numbering
        </label>
        <label className="bb-lineprod-rules__row">
          Number pad
          <input
            type="number"
            min="1"
            max="6"
            value={typeRule.numbering.pad}
            aria-label={`${LINE_PRODUCER_KIND_LABELS[kind]} numbering pad`}
            onChange={(event) => patchType({
              numbering: { ...typeRule.numbering, pad: Number(event.target.value) },
            })}
          />
        </label>
        <label className="bb-lineprod-rules__row">
          <input
            type="checkbox"
            checked={typeRule.preserveFolder}
            onChange={(event) => patchType({ preserveFolder: event.target.checked })}
          />
          Preserve current folder
        </label>
        <label className="bb-lineprod-rules__row">
          Destination folder
          <select
            value={options.includes(typeRule.destinationFolder) ? typeRule.destinationFolder : ''}
            aria-label={`${LINE_PRODUCER_KIND_LABELS[kind]} destination folder`}
            disabled={typeRule.preserveFolder}
            onChange={(event) => patchType({ destinationFolder: event.target.value })}
          >
            <option value="">Keep or type a path</option>
            {options.map((folder) => (
              <option key={folder} value={folder}>{folder}</option>
            ))}
          </select>
        </label>
        <label className="bb-lineprod-rules__row">
          New folder path
          <input
            value={typeRule.destinationFolder}
            aria-label={`${LINE_PRODUCER_KIND_LABELS[kind]} new folder path`}
            disabled={typeRule.preserveFolder}
            placeholder="Project Content/Textures/Props"
            onChange={(event) => patchType({ destinationFolder: event.target.value })}
            {...helpProps('lineProducer.rulesFolder')}
          />
        </label>
        <fieldset className="bb-lineprod-rules__subs">
          <legend>Optional subfolders</legend>
          {[
            ['byTag', 'Existing tags'],
            ['byKind', 'Asset type'],
            ['byProvider', 'Generation provider'],
            ['byMetadata', 'Existing metadata'],
          ].map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={draft.subfolders[key]}
                onChange={(event) => setDraft((prev) => ({
                  ...prev,
                  subfolders: { ...prev.subfolders, [key]: event.target.checked },
                }))}
              />
              {label}
            </label>
          ))}
        </fieldset>
        {error ? <p className="bb-lineprod__error" role="alert">{error}</p> : null}
      </div>
      <footer className="bb-lineprod-rules__footer">
        <button type="button" className="bb-btn" onClick={() => setDraft(defaultLineProducerRules())}>
          Reset to Defaults
        </button>
        <button type="button" className="bb-btn" onClick={onCancel}>Cancel</button>
        <button type="button" className="bb-btn" onClick={() => { void save(); }}>Save Rules</button>
      </footer>
    </div>
  );
}
