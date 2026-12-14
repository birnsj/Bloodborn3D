import { EditorProvider } from './editor/EditorContext.jsx';
import { EditorSettingsProvider } from './editor/EditorSettingsContext.jsx';
import { LayoutProvider } from './editor/layout/LayoutContext.jsx';
import { AssetBrowserProvider } from './editor/assets/AssetBrowserContext.jsx';
import { AssetReferencesProvider } from './editor/assets/AssetReferencesContext.jsx';
import { HoverHelpProvider } from './ui/hoverHelp/HoverHelpContext.jsx';
import { EditorDialogProvider } from './ui/dialogs/EditorDialogContext.jsx';
import { EditorContextMenuProvider } from './ui/contextMenu/EditorContextMenu.jsx';
import { TutorialProvider } from './tutorials/TutorialProvider.jsx';
import { EditorShell } from './editor/layout/EditorShell.jsx';

export default function App() {
  return (
    <EditorDialogProvider>
      <EditorContextMenuProvider>
        <AssetBrowserProvider>
          <EditorProvider>
            <AssetReferencesProvider>
              <EditorSettingsProvider>
                <LayoutProvider>
                  <HoverHelpProvider>
                    <TutorialProvider>
                      <EditorShell />
                    </TutorialProvider>
                  </HoverHelpProvider>
                </LayoutProvider>
              </EditorSettingsProvider>
            </AssetReferencesProvider>
          </EditorProvider>
        </AssetBrowserProvider>
      </EditorContextMenuProvider>
    </EditorDialogProvider>
  );
}
