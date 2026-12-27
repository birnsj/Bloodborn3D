import { useRef, useState } from 'react';
import {
  CLIP_SPEED_MAX,
  CLIP_SPEED_MIN,
  CLIP_VOLUME_MAX,
  SEQUENCE_SIZE_MAX,
  SEQUENCE_SIZE_MIN,
  TRANSITION_LABELS,
  TRANSITION_TYPES,
  adjacentBefore,
  clipDuration,
  findClip,
  framesToTimecode,
  maxTransitionFrames,
} from '../../core/videoSequence.js';
import { setClipProps, setSequenceProps, setTransition } from '../../core/videoSequenceEdit.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { SettingSliderNumber } from '../details/worldSettingSlider.jsx';
import { FieldMemoryScope } from '../details/worldSettingFieldMemory.js';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';
import { runEdit } from './videoEditorActions.js';
import { useVideoEditor } from './videoEditorStore.js';

/**
 * The editor-wide scrub field (drag sideways to change, click to type). Each change here is an
 * undoable edit, so the field shows the value live while it is dragged or typed and applies one
 * edit when the gesture ends; Escape drops it.
 */
function NumberField({ label, value, onCommit, suffix = '', disabled = false, help = null, step = 1, min, max, sliders = false, fieldKey = label }) {
  const [live, setLive] = useState(null);
  const liveRef = useRef(null);
  const show = (n) => { liveRef.current = n; setLive(n); };
  const finish = () => { liveRef.current = null; setLive(null); };
  const commitLive = () => {
    const n = liveRef.current;
    finish();
    if (Number.isFinite(n) && n !== value) onCommit(n);
  };
  if (sliders) {
    return (
      <div className="bb-ve-field bb-ve-field--slider" {...(help ? helpProps(help) : {})}>
        <span>{label}</span>
        <SettingSliderNumber
          fieldKey={fieldKey}
          label={label}
          value={live ?? value}
          step={step}
          min={min}
          max={max}
          disabled={disabled}
          onLive={show}
          onCommit={commitLive}
          onCancel={finish}
          onUndo={(previous) => {
            if (Number.isFinite(previous) && previous !== value) onCommit(previous);
          }}
        />
        {suffix ? <em>{suffix}</em> : null}
      </div>
    );
  }
  return (
    <label className="bb-ve-field" {...(help ? helpProps(help) : {})}>
      <span>{label}</span>
      <ScrubNumberInput
        value={live ?? value}
        step={step}
        min={min}
        max={max}
        disabled={disabled}
        aria-label={label}
        onChange={show}
        onCommit={commitLive}
        onCancel={finish}
      />
      {suffix ? <em>{suffix}</em> : null}
    </label>
  );
}

function TextField({ label, value, onCommit }) {
  const [draft, setDraft] = useState(null);
  const text = draft ?? value;
  return (
    <label className="bb-ve-field">
      <span>{label}</span>
      <input
        type="text"
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setDraft(null);
          if (text !== value) onCommit(text);
        }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  );
}

function ClipFields({ seq, clipId, assetName }) {
  const hit = findClip(seq, clipId);
  if (!hit) return null;
  const { clip, track } = hit;
  const isVideo = track.kind === 'video';
  const prev = adjacentBefore(track, clip);
  const tr = clip.transitionIn;
  const set = (label, patch) => runEdit(label, (s) => setClipProps(s, clipId, patch));
  const maxFor = (type) => (prev ? maxTransitionFrames(prev, clip, type) : 0);

  return (
    <FieldMemoryScope owner={`clip:${clipId}`}>
    <div className="bb-ve-inspector__body">
      <Collapsible title="Clip" storageKey="videoEditor.inspector.clip" defaultOpen>
        <TextField label="Name" value={clip.name || assetName || ''} onCommit={(name) => set('Rename clip', { name })} />
        <dl className="bb-ve-facts">
          <dt>Start</dt><dd>{framesToTimecode(clip.startFrame, seq.fps)}</dd>
          <dt>Length</dt><dd>{framesToTimecode(clipDuration(clip), seq.fps)}</dd>
          <dt>Source</dt><dd>{clip.inFrame}–{clip.outFrame} of {clip.sourceFrames ?? '?'}</dd>
        </dl>
        <NumberField
          label="Speed"
          value={Number(clip.speed.toFixed(3))}
          step={0.05}
          min={CLIP_SPEED_MIN}
          max={CLIP_SPEED_MAX}
          suffix={`× (${CLIP_SPEED_MIN}–${CLIP_SPEED_MAX})`}
          onCommit={(speed) => set('Change speed', { speed })}
          help="videoEditor.clipSpeed"
          sliders
          fieldKey="videoEditor.clipSpeed"
        />
        <NumberField
          label="Volume"
          value={Math.round(clip.volume * 100)}
          suffix="%"
          min={0}
          max={CLIP_VOLUME_MAX * 100}
          disabled={clip.hasAudio === false}
          onCommit={(pct) => set('Change volume', { volume: pct / 100 })}
          help="videoEditor.clipVolume"
          sliders
          fieldKey="videoEditor.clipVolume"
        />
        {isVideo ? (
          <NumberField
            label="Opacity"
            value={Math.round(clip.opacity * 100)}
            suffix="%"
            min={0}
            max={100}
            onCommit={(pct) => set('Change opacity', { opacity: pct / 100 })}
            help="videoEditor.clipOpacity"
            sliders
            fieldKey="videoEditor.clipOpacity"
          />
        ) : null}
        <NumberField label="Fade in" value={clip.fadeInFrames} suffix="frames" min={0} onCommit={(n) => set('Fade in', { fadeInFrames: n })} help="videoEditor.clipFade" />
        <NumberField label="Fade out" value={clip.fadeOutFrames} suffix="frames" min={0} onCommit={(n) => set('Fade out', { fadeOutFrames: n })} help="videoEditor.clipFade" />
      </Collapsible>
      {isVideo ? (
        <Collapsible title="Transition" storageKey="videoEditor.inspector.transition" defaultOpen>
          <div className="bb-ve-transition-box">
            <label className="bb-ve-field">
              <span>Transition</span>
              <select
                value={tr?.type || ''}
                disabled={!prev}
                {...helpProps('videoEditor.transition')}
                onChange={(e) => runEdit('Set transition', (s) => setTransition(s, clipId, e.target.value || null, tr?.frames ?? null))}
              >
                <option value="">None</option>
                {TRANSITION_TYPES.map((t) => (
                  <option key={t} value={t} disabled={maxFor(t) < 2}>{TRANSITION_LABELS[t]}</option>
                ))}
              </select>
            </label>
            {tr ? (
              <NumberField
                label="Length"
                value={tr.frames}
                suffix="frames"
                min={2}
                max={maxFor(tr.type)}
                onCommit={(n) => runEdit('Transition length', (s) => setTransition(s, clipId, tr.type, n))}
                help="videoEditor.transitionLength"
                sliders
                fieldKey="videoEditor.transitionLength"
              />
            ) : null}
            {!prev ? <p className="bb-ve-hint">A transition goes on the cut where this clip touches the one before it.</p> : null}
            {prev && tr?.type !== 'dipToBlack' && maxFor('crossDissolve') < 2 ? (
              <p className="bb-ve-hint">Cross Dissolve needs spare source frames after the previous clip and before this one. Trim them shorter first.</p>
            ) : null}
          </div>
        </Collapsible>
      ) : null}
    </div>
    </FieldMemoryScope>
  );
}

function SequenceFields({ seq }) {
  const set = (label, patch) => runEdit(label, (s) => setSequenceProps(s, patch));
  return (
    <div className="bb-ve-inspector__body">
      <Collapsible title="Sequence" storageKey="videoEditor.inspector.sequence" defaultOpen>
        <TextField label="Name" value={seq.name} onCommit={(name) => set('Rename sequence', { name })} />
        <NumberField label="Width" value={seq.width} suffix="px" step={2} min={SEQUENCE_SIZE_MIN} max={SEQUENCE_SIZE_MAX} onCommit={(width) => set('Sequence width', { width })} help="videoEditor.sequenceSize" />
        <NumberField label="Height" value={seq.height} suffix="px" step={2} min={SEQUENCE_SIZE_MIN} max={SEQUENCE_SIZE_MAX} onCommit={(height) => set('Sequence height', { height })} help="videoEditor.sequenceSize" />
        <dl className="bb-ve-facts">
          <dt>Frame rate</dt><dd>{Number(seq.fps.toFixed(3))} fps</dd>
          <dt>Tracks</dt><dd>{seq.tracks.filter((t) => t.kind === 'video').length} video · {seq.tracks.filter((t) => t.kind === 'audio').length} audio</dd>
        </dl>
        <p className="bb-ve-hint">The first clip you add to an empty sequence sets its frame rate and size. Select a clip to edit it.</p>
      </Collapsible>
    </div>
  );
}

export function InspectorPanel({ registry }) {
  const { seq, selection } = useVideoEditor();
  const clipId = selection.length === 1 ? selection[0] : null;
  const asset = clipId ? findClip(seq, clipId) : null;
  const assetName = asset ? (registry?.assets || []).find((a) => a.id === asset.clip.assetId)?.name : '';
  return (
    <section className="bb-ve-panel bb-ve-inspector" aria-label="Inspector">
      <EditorIdentityBar editorId="videoEditor" />
      <CollapsibleGroup showControls={false} storagePrefixes={['videoEditor.inspector.']}>
        <div className="bb-ve-inspector__toolbar">
          <CollapsibleGroupToolbar
            mode="collapse"
            className="bb-collapse-group__actions bb-ve-inspector__collapse-actions"
            collapseHelpProps={helpProps('details.collapseAll')}
          />
        </div>
        <header className="bb-ve-panel__head">
          <span className="bb-ve-panel__title">{clipId ? 'Clip' : selection.length > 1 ? `${selection.length} clips` : 'Sequence'}</span>
        </header>
        {clipId ? <ClipFields key={clipId} seq={seq} clipId={clipId} assetName={assetName} /> : null}
        {selection.length > 1 ? <div className="bb-ve-inspector__body"><p className="bb-ve-hint">Select one clip to edit its properties.</p></div> : null}
        {!selection.length ? <SequenceFields seq={seq} /> : null}
      </CollapsibleGroup>
    </section>
  );
}
