import { useMemo, useSyncExternalStore } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { DEFAULT_CONTROLLER_ASSET_ID } from '../../assets/playControllerAssets.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  getCharactersUiState,
  setControllersSelection,
  subscribeCharactersUi,
} from './charactersUiStore.js';

const NEW_CONTROLLER_VALUE = '__new_controller__';

/**
 * Characters Measuring Rig bar: pick among Controllers assets (or create one).
 */
export function ControllersToolbarSelect() {
  const { registry, createNewController, refreshRegistry } = useAssetBrowser();
  const { prompt, alert } = useEditorDialogs();
  const selectedControllerId = useSyncExternalStore(
    subscribeCharactersUi,
    () => getCharactersUiState().selectedControllerId,
    () => DEFAULT_CONTROLLER_ASSET_ID,
  );

  const controllerAssets = useMemo(
    () => listByKind(registry, ASSET_KINDS.controller),
    [registry],
  );
  const builtins = useMemo(
    () => controllerAssets.filter((a) => a.meta?.builtin),
    [controllerAssets],
  );
  const customs = useMemo(
    () => controllerAssets.filter((a) => !a.meta?.builtin),
    [controllerAssets],
  );

  const onChange = async (value) => {
    if (value === NEW_CONTROLLER_VALUE) {
      const name = await prompt('Controller name', {
        title: 'New Controller',
        initialValue: 'New Controller',
      });
      if (!name?.trim()) return;
      try {
        const result = await createNewController({ name: name.trim() });
        await refreshRegistry?.();
        if (result?.asset?.id) setControllersSelection(result.asset.id);
      } catch (err) {
        await alert(err.message || String(err));
      }
      return;
    }
    setControllersSelection(value);
  };

  return (
    <label
      className="bb-toolbar-field bb-measuring-rig-bar__controllers"
      {...helpProps('characters.controllers')}
    >
      <span>Controller</span>
      <AssetSelect
        className="bb-select bb-select--controller"
        value={selectedControllerId || DEFAULT_CONTROLLER_ASSET_ID}
        groups={[
          ...(builtins.length ? [{ label: 'Built-in', assets: builtins }] : []),
          ...(customs.length ? [{ label: 'Custom', assets: customs }] : []),
        ]}
        leading={controllerAssets.length === 0
          ? [{ value: DEFAULT_CONTROLLER_ASSET_ID, label: 'No controllers' }]
          : []}
        trailing={[{ value: NEW_CONTROLLER_VALUE, label: 'New Controller…' }]}
        ariaLabel="Controller"
        onChange={(value) => { void onChange(value); }}
      />
    </label>
  );
}
