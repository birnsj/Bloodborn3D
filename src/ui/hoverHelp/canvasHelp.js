/** Whiteboard (Canvas) hover help — control-level only (no panel / section cards). */

export const CANVAS_HELP = {
  'workspace.canvas': {
    title: 'Whiteboard',
    body: 'Work board / mindmap for arranging Project Art, textures, stickies, labels, frames, and connectors. Boards save under Project Content/Canvases/. Whiteboard is a fullscreen shell. Avatars, Motion Shop, Movie Works, Image Editor, Materials, Textures, and Visual FX can float or dock beside the board. Toolbar AI places a prompt node; right-click images elsewhere for Send to Whiteboard.',
    tips: 'Leaving Whiteboard with unsaved changes asks Save, Don\'t Save, or Cancel. Double-click a canvas asset in the Content Browser to open it here.',
  },

  'canvas.toolbar.ai': {
    title: 'AI node',
    body: 'Places an AI card at the view centre. Set For, API, Mode, and the prompt on the card. Use Connect or Link image to attach board images as references.',
  },

  'canvas.ai.purpose': {
    title: 'For',
    body: 'What this card is for: Object List, Environment Concept, Prop, Character, 3D Model Reference, and the rest of the full purpose list. The list does not shrink when you link images or switch API.',
  },

  'canvas.ai.provider': {
    title: 'API',
    body: 'OpenArt for images, Tripo or Meshy for 3D previews on the board. On Object List, Generate always uses OpenAI / Local AI (Settings) to expand the list, including a local vision model when images are linked; switch API to Tripo or Meshy when you want 3D.',
    tips: 'ComfyUI is marked Soon.',
  },

  'canvas.ai.mode': {
    title: 'Mode',
    body: 'Provider mode (text / image / multiview). Linking board images prefers Image to image or Image to 3D when the API supports it.',
  },

  'canvas.ai.meshScope': {
    title: '3D scope',
    body: 'Whole sheet uses linked images for one mesh. Each checked runs Tripo text-to-3D once per checked Object List item. Meshy only supports Whole sheet.',
  },

  'canvas.ai.prompt': {
    title: 'Prompt',
    body: 'Instruction for Generate / Sheet / Wizard. For Object List, Generate fills a checklist onto the card; check items before Sheet or Each-checked 3D.',
  },

  'canvas.ai.linkImage': {
    title: 'Link image',
    body: 'Arms Connect from this AI node — click an image card next. Linked images are generation references. Mesh-result thumbnails stay connected for layout but are never used as references.',
  },

  'canvas.ai.wizard': {
    title: 'Wizard',
    body: 'Opens the matching AI Assets Room / Prop / Character wizard with this brief and linked images. No spend from this button.',
  },

  'canvas.ai.sheet': {
    title: 'Sheet',
    body: 'Runs OpenArt on the Whiteboard for the checked Object List items (estimate → approve credits → generate). Progress shows on the card; the result saves to Project Art / AI Assets and places a linked image beside the node — no workspace switch.',
  },

  'canvas.ai.saveMeshes': {
    title: 'Save meshes',
    body: 'Imports this node’s session 3D previews into Project Content via the folder picker. Other AI nodes’ previews are left alone. Thumbnails already live under Project Art → AI Assets / Mesh Thumbs.',
  },

  'canvas.ai.generate': {
    title: 'Generate',
    body: 'Object List: expands the list with OpenAI / Local AI (Generate is the spend confirm). Tripo / Meshy: estimate → approve → on-board GLB previews (Save meshes later). OpenArt image purposes: seed AI Assets without spending here.',
  },
};
