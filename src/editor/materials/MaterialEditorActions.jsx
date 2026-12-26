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
import { EditorActionBar } from '../layout/EditorActionBar.jsx';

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
    <EditorActionBar
      label="Material actions"
      className="bb-material-editor__actions"
      groups={[
        {
          label: 'Material draft',
          actions: [
            {
              label: 'Save',
              title: saving ? 'Saving…' : 'Save',
              primary: true,
              large: true,
              disabled: !dirty || saving || loading,
              onClick: () => onSave?.(),
              icon: <IconSave width={20} height={20} />,
            },
            {
              label: SAVE_AS_LABEL,
              large: true,
              disabled: !hasDraft || saving || loading,
              onClick: () => { void onSaveAs?.(); },
              icon: <IconSaveAs width={20} height={20} />,
            },
            {
              label: 'Undo',
              large: true,
              disabled: !canUndo || saving || loading,
              onClick: () => onUndo?.(),
              icon: <IconUndo width={20} height={20} />,
            },
            {
              label: 'Redo',
              large: true,
              disabled: !canRedo || saving || loading,
              onClick: () => onRedo?.(),
              icon: <IconRedo width={20} height={20} />,
            },
            {
              label: 'Cancel',
              disabled: !dirty || saving || loading,
              onClick: () => onCancel?.(),
              icon: <IconCancel />,
            },
          ],
        },
        {
          label: 'Create material',
          actions: [
            {
              label: 'New',
              disabled: saving,
              onClick: () => { void onCreate?.(); },
              icon: <IconPlus />,
            },
            {
              label: 'Duplicate',
              disabled: !hasBaseline || saving,
              onClick: () => { void onDuplicate?.(); },
              icon: <IconCopy />,
            },
            {
              label: 'New Instance',
              title: 'Create a material that inherits from this one and overrides only what you change',
              disabled: !canCreateInstance || saving || loading,
              onClick: () => { void onCreateInstance?.(); },
              icon: <IconNewInstance />,
            },
            {
              label: 'Convert to Instance…',
              title: hasDependents
                ? 'Other materials are instances of this one, so it must stay standalone'
                : 'Make this material an instance of another, keeping only the fields that differ',
              disabled: !canConvert || saving || loading,
              onClick: () => onConvert?.(),
              icon: <IconConvertInstance />,
            },
            {
              label: 'Generate PBR Maps',
              title: canGeneratePbr
                ? 'Generate normal, roughness, height and AO maps from the base-color texture'
                : 'Requires a base-color texture',
              disabled: !canGeneratePbr || saving || loading,
              onClick: () => { void onGeneratePbr?.(); },
              icon: <IconPbrMaps />,
            },
          ],
        },
      ]}
    />
  );
}
