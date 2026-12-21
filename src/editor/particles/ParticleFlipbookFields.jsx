import { isSpriteSheetTexture, spriteSheetLabel, spriteSheetOfTexture } from '../../assets/spriteSheet.js';
import {
  flipbookFromSpriteSheet,
  flipbookUsesSheetGrid,
  patchFlipbook,
  texturePickPatch,
} from '../../particles/particleSpriteSheet.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

const byName = (a, b) => String(a.name || '').localeCompare(String(b.name || ''));

/** Picker groups: particle sprites, sprite sheets, then every other texture. */
function textureGroups(textures) {
  const sheets = textures.filter((t) => isSpriteSheetTexture(t));
  const rest = textures.filter((t) => !isSpriteSheetTexture(t));
  const isParticleTex = (t) => String(t.id).startsWith('tex_particle_')
    || (t.tags || []).includes('particle');
  return [
    { id: 'particles', label: 'Particle textures', items: rest.filter(isParticleTex).sort(byName) },
    { id: 'sheets', label: 'Sprite sheets', items: sheets.sort(byName) },
    { id: 'other', label: 'Other textures', items: rest.filter((t) => !isParticleTex(t)).sort(byName) },
  ].filter((g) => g.items.length);
}

/**
 * Emitter texture + flipbook. Picking a sprite sheet copies its grid (one undo step); "Use texture
 * grid" copies it again after hand edits. Scrub fields are gestures; the rest commit at once.
 */
export function ParticleFlipbookFields({
  em,
  textures,
  disabled,
  patchEmitter,
  commitEmitter,
  onGestureBegin,
  onGestureCommit,
  onGestureCancel,
}) {
  const byId = new Map(textures.map((t) => [t.id, t]));
  const texture = byId.get(em.textureAssetId) || null;
  const sheet = spriteSheetOfTexture(texture);
  const fb = em.flipbook;
  const offGrid = sheet && !flipbookUsesSheetGrid(fb, sheet);
  const scrub = { disabled, onGestureStart: onGestureBegin, onCommit: onGestureCommit, onCancel: onGestureCancel };
  const setFlipbook = (patch) => patchEmitter({ flipbook: patchFlipbook(fb, patch) });

  return (
    <>
      <label className="bb-field" {...helpProps('particle.texture')}>
        <span>Texture</span>
        <select
          className="bb-select"
          value={em.textureAssetId || ''}
          disabled={disabled}
          onChange={(e) => commitEmitter(texturePickPatch(em, byId.get(e.target.value) || null, texture))}
        >
          <option value="">Soft disc (default)</option>
          {textureGroups(textures).map((group) => (
            <optgroup key={group.id} label={group.label}>
              {group.items.map((tex) => (
                <option key={tex.id} value={tex.id}>
                  {group.id === 'sheets' ? `${tex.name} · ${spriteSheetLabel(spriteSheetOfTexture(tex))}` : tex.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {sheet ? (
        <div className="bb-field bb-particle-flipbook__sheet">
          <span />
          <div className="bb-particle-flipbook__sheet-row">
            <span className="bb-muted">Sprite sheet {spriteSheetLabel(sheet)}</span>
            {offGrid ? (
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={disabled}
                onClick={() => commitEmitter({ flipbook: flipbookFromSpriteSheet(sheet, em) })}
                {...helpProps('particle.useTextureGrid')}
              >
                Use texture grid
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
      <label className="bb-field" {...helpProps('particle.flipbook')}>
        <span>Flipbook cols / rows / fps</span>
        <div className="bb-particle-curve__row">
          <ScrubNumberInput value={fb.columns} min={1} max={64} step={1} {...scrub} onChange={(v) => setFlipbook({ columns: Math.round(v) })} />
          <ScrubNumberInput value={fb.rows} min={1} max={64} step={1} {...scrub} onChange={(v) => setFlipbook({ rows: Math.round(v) })} />
          <ScrubNumberInput value={fb.fps} min={0} max={120} step={1} {...scrub} onChange={(v) => setFlipbook({ fps: v })} />
        </div>
      </label>
      {fb.columns * fb.rows > 1 ? (
        <>
          <label className="bb-field" {...helpProps('particle.flipbookFrames')}>
            <span>Frames / first frame</span>
            <div className="bb-particle-curve__row">
              <ScrubNumberInput value={fb.frameCount} min={1} max={fb.columns * fb.rows} step={1} {...scrub} onChange={(v) => setFlipbook({ frameCount: Math.round(v) })} />
              <ScrubNumberInput value={fb.startFrame + 1} min={1} max={fb.frameCount} step={1} {...scrub} onChange={(v) => setFlipbook({ startFrame: Math.round(v) - 1 })} />
            </div>
          </label>
          <label className="bb-field bb-field--check" {...helpProps('particle.flipbookLoop')}>
            <input
              type="checkbox"
              checked={fb.loop !== false}
              disabled={disabled}
              onChange={(e) => commitEmitter({ flipbook: patchFlipbook(fb, { loop: e.target.checked }) })}
            />
            <span>Loop flipbook</span>
          </label>
        </>
      ) : null}
    </>
  );
}
