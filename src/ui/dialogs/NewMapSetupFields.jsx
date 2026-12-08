/**
 * Body fields for File → New Level: filename, Additive/Subtractive, Sky yes/no.
 * Rendered inside the shared editor dialog shell (no panel hover help).
 */

/**
 * @param {{
 *   value: { fileName: string, mapMode: 'additive'|'subtractive', seedSky: boolean },
 *   onChange: (next: { fileName: string, mapMode: 'additive'|'subtractive', seedSky: boolean }) => void,
 *   fileNameRef?: import('react').RefObject<HTMLInputElement|null>,
 *   onSubmit?: () => void,
 * }} props
 */
export function NewMapSetupFields({ value, onChange, fileNameRef, onSubmit }) {
  const patch = (partial) => onChange({ ...value, ...partial });

  return (
    <div className="bb-new-map-setup">
      <label className="bb-new-map-setup__field">
        <span className="bb-new-map-setup__label">Suggested filename</span>
        <input
          ref={fileNameRef}
          className="bb-input bb-dialog__input"
          type="text"
          value={value.fileName}
          spellCheck={false}
          aria-label="Suggested new map filename"
          onChange={(e) => patch({ fileName: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onSubmit?.();
            }
          }}
        />
        <span className="bb-muted bb-create-project-setup__hint">
          Windows Explorer opens next so you can choose the Levels folder and final name.
        </span>
      </label>

      <fieldset className="bb-new-map-setup__group">
        <legend className="bb-new-map-setup__label">Level mode</legend>
        <label className="bb-new-map-setup__choice">
          <input
            type="radio"
            name="bb-new-map-mode"
            checked={value.mapMode === 'additive'}
            onChange={() => patch({ mapMode: 'additive' })}
          />
          <span>
            <strong>Additive</strong>
            <span className="bb-muted"> — empty space; add brushes to build</span>
          </span>
        </label>
        <label className="bb-new-map-setup__choice">
          <input
            type="radio"
            name="bb-new-map-mode"
            checked={value.mapMode === 'subtractive'}
            onChange={() => patch({ mapMode: 'subtractive' })}
          />
          <span>
            <strong>Subtractive</strong>
            <span className="bb-muted"> — solid world; carve rooms with subtract brushes</span>
          </span>
        </label>
      </fieldset>

      <fieldset className="bb-new-map-setup__group">
        <legend className="bb-new-map-setup__label">Sky setup</legend>
        <label className="bb-new-map-setup__choice">
          <input
            type="radio"
            name="bb-new-map-sky"
            checked={value.seedSky === true}
            onChange={() => patch({ seedSky: true })}
          />
          <span>
            <strong>Yes</strong>
            <span className="bb-muted"> — procedural sky + starter Lighting Rig</span>
          </span>
        </label>
        <label className="bb-new-map-setup__choice">
          <input
            type="radio"
            name="bb-new-map-sky"
            checked={value.seedSky === false}
            onChange={() => patch({ seedSky: false })}
          />
          <span>
            <strong>No</strong>
            <span className="bb-muted"> — bare map (add sky/lights later)</span>
          </span>
        </label>
      </fieldset>
    </div>
  );
}
