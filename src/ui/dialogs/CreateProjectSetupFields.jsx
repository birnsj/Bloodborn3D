/**
 * Body fields for File → Create Project: name + parent folder + Browse.
 * Rendered inside the shared editor dialog shell (no panel hover help).
 */

/**
 * @param {{
 *   value: { name: string, parentDir: string },
 *   onChange: (next: { name: string, parentDir: string }) => void,
 *   nameRef?: import('react').RefObject<HTMLInputElement|null>,
 *   onSubmit?: () => void,
 *   onBrowse?: () => void | Promise<void>,
 *   browsing?: boolean,
 * }} props
 */
export function CreateProjectSetupFields({
  value,
  onChange,
  nameRef,
  onSubmit,
  onBrowse,
  browsing = false,
}) {
  const patch = (partial) => onChange({ ...value, ...partial });

  return (
    <div className="bb-new-map-setup bb-create-project-setup">
      <label className="bb-new-map-setup__field">
        <span className="bb-new-map-setup__label">Project name</span>
        <input
          ref={nameRef}
          className="bb-input bb-dialog__input"
          type="text"
          value={value.name}
          spellCheck={false}
          aria-label="Project name"
          onChange={(e) => patch({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onSubmit?.();
            }
          }}
        />
      </label>

      <label className="bb-new-map-setup__field">
        <span className="bb-new-map-setup__label">Create in folder</span>
        <div className="bb-create-project-setup__path-row">
          <input
            className="bb-input bb-dialog__input"
            type="text"
            value={value.parentDir}
            spellCheck={false}
            aria-label="Parent folder"
            onChange={(e) => patch({ parentDir: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                onSubmit?.();
              }
            }}
          />
          <button
            type="button"
            className="bb-btn"
            disabled={browsing}
            onClick={() => { void onBrowse?.(); }}
          >
            {browsing ? 'Browsing…' : 'Browse…'}
          </button>
        </div>
        <span className="bb-muted bb-create-project-setup__hint">
          Browse… opens Windows Explorer. A new folder named after the project is created inside the folder you choose.
        </span>
      </label>
    </div>
  );
}
