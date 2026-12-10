import { useEditorContextMenu } from '../../../ui/contextMenu/EditorContextMenu.jsx';
import { helpProps } from '../../../ui/hoverHelp/helpProps.js';
import { useProjectArtItemsDrop } from '../../projectArt/useProjectArtItemsDrop.js';

export function OpenArtReferenceField({
  ui,
  refInput,
  referencePreviewSrc,
  clearReference,
  onReferencePicked,
  onProjectArtItemsDropped,
  notify,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const { isOver, dropProps } = useProjectArtItemsDrop({
    onItems: onProjectArtItemsDropped,
    enabled: !ui.busy && typeof onProjectArtItemsDropped === 'function',
    notify,
  });

  return (
    <div className="bb-field bb-openart__ref-field">
      <span className="bb-field-caption">Reference images</span>
      <div
        className={`bb-openart__ref-thumbs${isOver ? ' is-drop-target' : ''}`}
        title="Drop Project Art or Drive images here, or click + Reference images"
        {...dropProps}
      >
        {ui.referenceFileName ? (
          <div
            className="bb-openart__ref-thumb is-filled"
            onContextMenu={(event) => {
              openFromEvent(event, [
                {
                  id: 'clear-ref',
                  label: 'Clear Reference',
                  disabled: ui.busy,
                  onSelect: () => clearReference(),
                },
              ]);
            }}
          >
            {referencePreviewSrc ? (
              <img
                src={referencePreviewSrc}
                alt={ui.referenceFileName}
                draggable={false}
                onContextMenu={(event) => {
                  openFromEvent(event, [
                    {
                      id: 'clear-ref',
                      label: 'Clear Reference',
                      disabled: ui.busy,
                      onSelect: () => clearReference(),
                    },
                  ]);
                }}
              />
            ) : (
              <span className="bb-muted">{ui.referenceFileName}</span>
            )}
            <button
              type="button"
              className="bb-openart__ref-clear"
              disabled={ui.busy}
              title="Clear reference"
              onClick={clearReference}
              {...helpProps('openart.prompt')}
            >
              ×
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className="bb-openart__ref-add"
          disabled={ui.busy}
          onClick={() => refInput.current?.click()}
        >
          + Reference images
        </button>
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
