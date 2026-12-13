// Control-level help for the Material Editor's instance panel (no panel hover cards).
export const MATERIAL_INSTANCE_HELP = {
  'materials.instance.openParent': {
    title: 'Open Parent Material',
    body: 'Opens the standalone material this instance inherits from. Editing the parent changes every instance that does not override that field.',
  },
  'materials.instance.resetField': {
    title: 'Reset Override',
    body: 'Removes this override so the field follows the parent material again.',
  },
  'materials.instance.resetAll': {
    title: 'Reset All Overrides',
    body: 'Removes every override so this instance looks exactly like its parent.',
  },
};
