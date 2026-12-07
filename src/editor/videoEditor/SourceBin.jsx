import { useMemo, useState } from 'react';
import { listByKind } from '../../assets/AssetRegistry.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { IconSpeaker, IconVideo } from '../../ui/icons.jsx';
import { placeSource } from './videoEditorActions.js';
import { SOURCE_DRAG_TYPE } from './TimelineTrack.jsx';
import { setVideoEditorUi, useVideoEditor } from './videoEditorStore.js';

/** Project Videos/ and Sounds/ assets, ready to drag onto the timeline. */
export function SourceBin({ registry, selectedEntry }) {
  const st = useVideoEditor();
  const [tab, setTab] = useState('video');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return listByKind(registry, tab)
      .filter((a) => !q || String(a.name || '').toLowerCase().includes(q))
      .sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }, [registry, tab, query]);

  const Icon = tab === 'video' ? IconVideo : IconSpeaker;
  const selectedId = st.ui.selectedSourceId;

  return (
    <section className="bb-ve-panel bb-ve-bin" aria-label="Source bin">
      <header className="bb-ve-panel__head">
        <div className="bb-ve-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'video'} className={tab === 'video' ? 'is-active' : ''} onClick={() => setTab('video')}>Videos</button>
          <button type="button" role="tab" aria-selected={tab === 'audio'} className={tab === 'audio' ? 'is-active' : ''} onClick={() => setTab('audio')}>Sounds</button>
        </div>
      </header>
      <div className="bb-ve-bin__search">
        <input
          type="search"
          value={query}
          placeholder={`Search ${tab === 'video' ? 'videos' : 'sounds'}`}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <ul className="bb-ve-bin__list">
        {items.map((entry) => (
          <li
            key={entry.id}
            className={`bb-ve-bin__item${selectedId === entry.id ? ' is-selected' : ''}`}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(SOURCE_DRAG_TYPE, entry.id);
              e.dataTransfer.setData('text/plain', entry.name || entry.id);
              e.dataTransfer.effectAllowed = 'copy';
            }}
            onClick={() => setVideoEditorUi({ selectedSourceId: entry.id })}
            onDoubleClick={() => placeSource(entry)}
            title="Drag onto a track, or double-click to overwrite at the playhead"
          >
            <Icon width={14} height={14} />
            <span className="bb-ve-bin__name">{entry.name}</span>
            <span className="bb-ve-bin__fmt">{entry.meta?.format || ''}</span>
          </li>
        ))}
        {!items.length ? (
          <li className="bb-ve-empty">
            {tab === 'video'
              ? 'No videos yet. Generate one in AI Assets or import into Videos/.'
              : 'No sounds yet. Import audio into Sounds/.'}
          </li>
        ) : null}
      </ul>
      <footer className="bb-ve-bin__foot">
        <button
          type="button"
          className="bb-ve-textbtn"
          disabled={!selectedEntry}
          onClick={() => selectedEntry && placeSource(selectedEntry, { mode: 'insert' })}
          title="Insert at the playhead on the targeted track (,)"
          {...helpProps('videoEditor.insert')}
        >
          Insert
        </button>
        <button
          type="button"
          className="bb-ve-textbtn"
          disabled={!selectedEntry}
          onClick={() => selectedEntry && placeSource(selectedEntry, { mode: 'overwrite' })}
          title="Overwrite at the playhead on the targeted track (.)"
          {...helpProps('videoEditor.overwrite')}
        >
          Overwrite
        </button>
      </footer>
    </section>
  );
}
