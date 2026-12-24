import {
  IconCancel,
  IconConvertInstance,
  IconCopy,
  IconNewInstance,
  IconPbrMaps,
  IconPlus,
  IconRedo,
  IconSave,
  IconSaveAs,
  IconUndo,
} from '../../ui/icons.jsx';
import { SAVE_AS_LABEL } from '../saveAs.js';

function ActionButton({
  label,
  title,
  disabled,
  onClick,
  className = 'bb-btn bb-btn--icon',
  children,
}) {
  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      title={title || label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/**
 * Compact icon bar for Material Editor draft actions.
 * Save, Save As, Undo, Redo, and Duplicate reuse the existing chrome icons.
 */
export function MaterialEditorActions({
  saving = false,
  loading = false,
  hasBaseline = false,
  hasDraft = false,
  dirty = false,
  canUndo = false,
  canRedo = false,
  canCreateInstance = false,
  canConvert = false,
  hasDependents = false,
  canGeneratePbr = false,
  onCreate,
  onDuplicate,
  onCreateInstance,
  onConvert,
  onGeneratePbr,
  onUndo,
  onRedo,
  onCancel,
  onSave,
  onSaveAs,
}) {
  return (
    <div className="bb-material-editor__actions" role="toolbar" aria-label="Material actions">
      <div className="bb-material-editor__action-group" role="group" aria-label="Create material">
        <ActionButton label="New" disabled={saving} onClick={() => { void onCreate?.(); }}>
          <IconPlus />
        </ActionButton>
        <ActionButton
          label="Duplicate"
          disabled={!hasBaseline || saving}
          onClick={() => { void onDuplicate?.(); }}
        >
          <IconCopy />
        </ActionButton>
        <ActionButton
          label="New Instance"
          title="Create a material that inherits from this one and overrides only what you change"
          disabled={!canCreateInstance || saving || loading}
          onClick={() => { void onCreateInstance?.(); }}
        >
          <IconNewInstance />
        </ActionButton>
        <ActionButton
          label="Convert to Instance…"
          title={hasDependents
            ? 'Other materials are instances of this one, so it must stay standalone'
            : 'Make this material an instance of another, keeping only the fields that differ'}
          disabled={!canConvert || saving || loading}
          onClick={() => onConvert?.()}
        >
          <IconConvertInstance />
        </ActionButton>
        <ActionButton
          label="Generate PBR Maps"
          title={canGeneratePbr
            ? 'Generate normal, roughness, height and AO maps from the base-color texture'
            : 'Requires a base-color texture'}
          disabled={!canGeneratePbr || saving || loading}
          onClick={() => { void onGeneratePbr?.(); }}
        >
          <IconPbrMaps />
        </ActionButton>
      </div>
      <div className="bb-material-editor__action-group" role="group" aria-label="Material draft">
        <ActionButton
          label="Undo"
          className="bb-btn bb-btn--icon bb-btn--material-lg"
          disabled={!canUndo || saving || loading}
          onClick={() => onUndo?.()}
        >
          <IconUndo width={20} height={20} />
        </ActionButton>
        <ActionButton
          label="Redo"
          className="bb-btn bb-btn--icon bb-btn--material-lg"
          disabled={!canRedo || saving || loading}
          onClick={() => onRedo?.()}
        >
          <IconRedo width={20} height={20} />
        </ActionButton>
        <ActionButton label="Cancel" disabled={!dirty || saving || loading} onClick={() => onCancel?.()}>
          <IconCancel />
        </ActionButton>
        <ActionButton
          label="Save"
          title={saving ? 'Saving…' : 'Save'}
          className="bb-btn bb-btn--icon bb-btn--primary bb-btn--material-lg"
          disabled={!dirty || saving || loading}
          onClick={() => onSave?.()}
        >
          <IconSave width={20} height={20} />
        </ActionButton>
        <ActionButton
          label={SAVE_AS_LABEL}
          className="bb-btn bb-btn--icon bb-btn--material-lg"
          disabled={!hasDraft || saving || loading}
          onClick={() => { void onSaveAs?.(); }}
        >
          <IconSaveAs width={20} height={20} />
        </ActionButton>
      </div>
    </div>
  );
}
