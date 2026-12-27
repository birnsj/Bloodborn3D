import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useOptionalEditorContextMenu } from '../../ui/contextMenu/useOptionalEditorContextMenu.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { DraftSliderField } from '../details/draftSliderField.jsx';
import { FieldMemoryScope } from '../details/worldSettingFieldMemory.js';
import {
  SKYBOX_CLOUD_OPACITY_MAX,
  SKYBOX_CLOUD_OPACITY_MIN,
  SKYBOX_CLOUD_SCROLL_MAX,
  SKYBOX_CLOUD_SCROLL_MIN,
} from '../../skybox/SkyboxDefinition.js';
import { sendSkyCloudImageToOpenArt } from './skyCloudOpenArt.js';

/**
 * Sky Works cloud controls: texture, opacity, scroll speed.
 * Right-click the current cloud thumbnail to send it to OpenArt.
 */
export function SkyCloudFields({
  draft,
  assets = [],
  registry = null,
  draftGesture = {},
  onPatch,
  setStatus,
  notify,
}) {
  const menu = useOptionalEditorContextMenu();
  const value = draft?.cloudTextureAssetId || '';
  const current = (registry?.assets || []).find((asset) => asset.id === value) || null;

  const onPreviewMenu = (event) => {
    if (!current || !menu?.openFromEvent) return;
    menu.openFromEvent(event, [
      {
        id: 'send-openart',
        label: 'Send to OpenArt',
        onSelect: () => {
          void sendSkyCloudImageToOpenArt(current).then(
            () => {
              const msg = 'Cloud image staged in OpenArt as Transparent Clouds. Estimate before Generate.';
              setStatus?.(msg);
              notify?.(msg);
            },
            (err) => {
              const msg = err?.message || String(err);
              setStatus?.(msg);
              notify?.(msg);
            },
          );
        },
      },
    ]);
  };

  return (
    <>
      <div className="bb-field">
        <span className="bb-field__label">Cloud texture</span>
        <div className="bb-sky-image-pick">
          <button
            type="button"
            className="bb-sky-image-pick__preview"
            disabled={!current}
            aria-label="Cloud image"
            onContextMenu={onPreviewMenu}
            {...helpProps('skyboxEditor.cloudTexture')}
          >
            {current ? (
              <AssetThumbnail asset={toCatalogAsset(current)} size={36} />
            ) : (
              <span className="bb-sky-image-pick__empty" aria-hidden="true" />
            )}
          </button>
          <AssetSelect
            value={value}
            assets={assets}
            leading={[{ value: '', label: 'None' }]}
            onChange={(id) => onPatch?.({ cloudTextureAssetId: id || null })}
          />
        </div>
      </div>
      <FieldMemoryScope owner={`skybox:${draft?.id || ''}`}>
      <DraftSliderField
        label="Cloud opacity"
        fieldKey="skybox.cloudOpacity"
        helpId="skyboxEditor.cloudOpacity"
        value={draft?.cloudOpacity ?? 1}
        min={SKYBOX_CLOUD_OPACITY_MIN}
        max={SKYBOX_CLOUD_OPACITY_MAX}
        step={0.05}
        onChange={(v) => onPatch?.({ cloudOpacity: Number(v) })}
        {...draftGesture}
      />
      <DraftSliderField
        label="Cloud scroll speed"
        fieldKey="skybox.cloudScrollSpeed"
        helpId="skyboxEditor.cloudScrollSpeed"
        value={draft?.cloudScrollSpeed ?? 0.02}
        min={SKYBOX_CLOUD_SCROLL_MIN}
        max={SKYBOX_CLOUD_SCROLL_MAX}
        step={0.01}
        onChange={(v) => onPatch?.({ cloudScrollSpeed: Number(v) })}
        {...draftGesture}
      />
      </FieldMemoryScope>
    </>
  );
}
