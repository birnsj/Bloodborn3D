import { useEditorContextMenu } from '../../../ui/contextMenu/EditorContextMenu.jsx';
import { helpProps } from '../../../ui/hoverHelp/helpProps.js';
import { useSendToWhiteboard } from '../../canvas/useSendToWhiteboard.js';
import { useProjectArtItemsDrop } from '../../projectArt/useProjectArtItemsDrop.js';

/**
 * Meshy-style reference stage for OpenArt: large drop / preview at the top of
 * Generation Settings, with double-click → Select Region (floating preview).
 */
export function OpenArtReferenceField({
  ui,
  refInput,
  referencePreviewSrc,
  clearReference,
  onReferencePicked,
  onProjectArtItemsDropped,
  onOpenReferencePreview,
  optional = false,
  notify,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const { urlMenuItem } = useSendToWhiteboard();
  const { isOver, dropProps } = useProjectArtItemsDrop({
    onItems: onProjectArtItemsDropped,
    onFiles: async (files) => {
      const file = files?.[0];
      if (file) await onReferencePicked?.(file);
    },
    enabled: !ui.busy,
    notify,
  });

  const canPreview = Boolean(referencePreviewSrc) && typeof onOpenReferencePreview === 'function';
  const hasReference = Boolean(ui.referenceFileName || referencePreviewSrc);

  const refMenuItems = () => [
    {
      id: 'select-region',
      label: 'Select Region…',
      disabled: ui.busy || !canPreview,
      onSelect: () => onOpenReferencePreview?.(true),
    },
    {
      id: 'open-preview',
      label: 'Open Preview',
      disabled: !canPreview,
      onSelect: () => onOpenReferencePreview?.(false),
    },
    urlMenuItem(referencePreviewSrc, ui.referenceFileName || 'OpenArt reference'),
    {
      id: 'clear-ref',
      label: 'Remove Reference',
      disabled: ui.busy || !hasReference,
      onSelect: () => clearReference(),
    },
  ];

  return (
    <div className="bb-field bb-openart__ref-field">
      <span className="bb-field-caption">
        {optional ? 'Reference image (optional for this mode)' : 'Reference image'}
      </span>
      <div
        className={`bb-openart__ref-stage${isOver ? ' is-drop-target' : ''}`}
        title="Drop Project Art or Drive images here, or import a file"
        {...dropProps}
        {...helpProps('openart.reference')}
      >
        {referencePreviewSrc ? (
          <img
            src={referencePreviewSrc}
            alt={ui.referenceFileName || 'Reference'}
            title="Double-click to Select Region"
            draggable={false}
            onDoubleClick={() => onOpenReferencePreview?.(true)}
            onContextMenu={(event) => {
              openFromEvent(event, refMenuItems());
            }}
          />
        ) : hasReference ? (
          <div
            className="bb-muted"
            onContextMenu={(event) => {
              openFromEvent(event, refMenuItems());
            }}
          >
            {ui.referenceFileName}
            {' '}
            — preview unavailable. Import again or pick from Project Art references.
          </div>
        ) : (
          <div className="bb-muted">
            {optional
              ? 'Optional. Drop a Project Art image, pick a tray reference, or import a file — switches to Image to image. Double-click a reference to Select Region; right-click to remove.'
              : 'Drop a Project Art image here, pick a tray reference, or import a file. Double-click a reference to Select Region; right-click to remove.'}
          </div>
        )}
      </div>
      <div className="bb-openart__ref-actions">
        <button
          type="button"
          className="bb-btn"
          disabled={ui.busy}
          onClick={() => refInput.current?.click()}
        >
          Import Image…
        </button>
        {hasReference && canPreview && (
          <span className="bb-muted bb-openart__ref-hint">
            Double-click to Select Region; right-click to remove.
          </span>
        )}
      </div>
      <input
        ref={refInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onReferencePicked(file);
        }}
      />
    </div>
  );
}
