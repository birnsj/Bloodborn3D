import { OwnedMapViewport } from '../ownedMap/OwnedMapViewport.jsx';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { SKY_SCENE_DROP_OPTIONS, dataTransferHasSkySceneDrop } from './skyboxPreviewDrop.js';
import { createSkySceneViewportAddon } from './skySceneViewportAddon.js';

/** Sky Works scene view: the shared owned-map viewport with the draft sky behind it. */
export function SkySceneWorkspacePreview({
  definition = null,
  session,
  world,
  revision,
  selectedActorIds,
  apiRef,
}) {
  return (
    <OwnedMapViewport
      session={session}
      world={world}
      revision={revision}
      selectedActorIds={selectedActorIds}
      storageKey={PREVIEW_VIEWPORT_STORAGE.skyScene}
      label="Sky scene"
      targetLabel="sky scene"
      dropOptions={SKY_SCENE_DROP_OPTIONS}
      acceptsDrag={dataTransferHasSkySceneDrop}
      createSceneAddon={createSkySceneViewportAddon}
      sceneAddonState={definition}
      apiRef={apiRef}
    />
  );
}
