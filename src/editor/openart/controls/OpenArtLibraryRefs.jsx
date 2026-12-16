import { useEditorContextMenu } from '../../../ui/contextMenu/EditorContextMenu.jsx';
import {
  removeGenerationReference,
  setAiAssetsSection,
} from '../../aiAssets/aiAssetsUiStore.js';
import { useSendToWhiteboard } from '../../canvas/useSendToWhiteboard.js';
import {
  openFolder,
  projectArtPreviewUrl,
  selectOnly,
} from '../../projectArt/projectArtStore.js';

export function OpenArtLibraryRefs({
  trayRefs,
  setStatus,
  notify,
}) {
  const { openFromEvent } = useEditorContextMenu();
  const { artMenuItem } = useSendToWhiteboard();

  return (
    <div className="bb-openart__library-refs">
      <span className="bb-field-caption">
        Project Art references ({trayRefs.length})
      </span>
      <div className="bb-openart__library-refs-strip">
        {trayRefs.map((ref) => {
          const rurl = projectArtPreviewUrl(ref.relativePath);
          const openRefMenu = (event) => {
            openFromEvent(event, [
              {
                id: 'open',
                label: 'Open in Library',
                onSelect: async () => {
                  const folder = ref.relativePath?.includes('/')
                    ? ref.relativePath.slice(0, ref.relativePath.lastIndexOf('/'))
                    : '';
                  try {
                    setAiAssetsSection('concepts');
                    await openFolder(folder);
                    selectOnly(ref.id);
                    setStatus(`Opened “${ref.title || ref.id}” in library`);
                  } catch (err) {
                    notify(err.message || String(err));
                  }
                },
              },
              artMenuItem(ref),
              {
                id: 'remove',
                label: 'Remove',
                onSelect: () => {
                  removeGenerationReference(ref.id);
                  setStatus(`Removed “${ref.title || ref.id}” from tray`);
                },
              },
            ]);
          };
          return (
            <div
              key={ref.id}
              className="bb-openart__library-ref-thumb"
              title={ref.title}
              onContextMenu={openRefMenu}
            >
              {rurl ? (
                <img
                  src={rurl}
                  alt=""
                  draggable={false}
                  onContextMenu={openRefMenu}
                />
              ) : <span className="bb-muted">?</span>}
            </div>
          );
        })}
        {!trayRefs.length && (
          <span className="bb-muted">
            Use Project Art Library → Use as Reference to pin images here.
          </span>
        )}
      </div>
    </div>
  );
}
