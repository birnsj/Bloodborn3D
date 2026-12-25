/**
 * Level Editor Project Art rail hover copy. Kept out of helpContent.js (line budget).
 */

export const LEVEL_PROJECT_ART_HELP = {
  'settings.showLevelProjectArt': {
    title: 'Show Project Art under Content Browser',
    body: 'When on (default), the Level Editor Content Browser panel shows Project Art below the folder tree. Click a thumbnail to select it, drag it anywhere in the Level Editor to open the floating preview, and right-click for Use as Reference, Send to Generation, Meshy, Tripo, and Whiteboard. The floating preview has the same branch-out buttons.',
    tips: 'The Gallery button beside Collapse All turns this on or off. Off keeps the Content Browser folder tree full height.',
  },
  'content.projectArt': {
    title: 'Project Art',
    body: 'Project Art images under the Level Editor Content Browser. New on this bar creates a folder. Click a thumbnail to select it. Drag an image anywhere in the Level Editor to open the floating preview. Right-click a thumbnail or folder for the Project Art menu, including Send to Generation.',
    tips: 'All Assets, Recent, and Favorites list across the library. Dropping an image on a Project Art folder or collection still moves or adds it. Gallery and Size sit above the thumbnails.',
  },
  'content.projectArtGallery': {
    title: 'Gallery',
    body: 'Project Art thumbnails for the folder selected above. Size on this row changes how large those pictures are. The largest Size fills the panel with a single image.',
  },
  'content.projectArtThumbSize': {
    title: 'Thumbnail size',
    body: 'Changes how large Project Art thumbnails are on this left rail. The size is remembered for the Level Editor Project Art rail and the AI Assets Project Art rail.',
    tips: 'Drag the slider right for larger pictures, left for more thumbnails in the row. At the far right, one picture fills the gallery width.',
  },
  'projectArt.action.sendToTripo': {
    title: 'Send to Tripo',
    body: 'Opens Tripo with this image (or the selected region crop) as the reference. Does not estimate or spend credits.',
  },
  'projectArt.action.sendToWhiteboard': {
    title: 'Send to Whiteboard',
    body: 'Places this image on the open Whiteboard, or the Default board if none is open. Does not spend credits.',
  },
};
