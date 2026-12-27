/**
 * Hover-help for the Sky and Skybox actors (Creation toolbar and Details).
 */

/** @type {Record<string, { title: string, body: string, tips?: string, shortcut?: string, meta?: string }>} */
export const SKY_HELP = {
  'toolbar.skyPlaceable': {
    title: 'Placeable Sky',
    body: 'Sky.js actor. While present and enabled it suppresses the World Settings procedural sky mesh; authored world.scene.sky JSON is kept.',
  },
  'toolbar.skyboxPlaceable': {
    title: 'Skybox',
    body: 'One per level. Its Skybox asset replaces the World Settings skybox and hides the procedural sky while present. Drop a Skybox asset here or on the viewport to set it; a second Skybox actor is refused. Sky scene editors cannot hold a Skybox actor — a drop there sets that scene’s World Settings sky instead.',
  },
  'details.environment.sky': {
    title: 'Placeable Sky vs World Sky',
    body: 'A placeable Sky actor drives the procedural dome and hides WorldSky. Remove or disable the actor to restore World Settings sky when backgroundType is sky.',
  },
  'skyboxEditor.skyImagePreview': {
    title: 'Sky image',
    body: 'Click the sky image to see the PNG or JPG from before Crop to 2:1 or Convert to HDR.',
  },
  'skyboxEditor.cloudTexture': {
    title: 'Cloud texture',
    body: 'Alpha cloud picture drawn on a sphere inside the sky and in front of sky-scene buildings. A 2:1 picture wraps once around the sphere so the cloud shapes keep their proportions. The layer fades out at the top and bottom so the sphere poles do not pinch the clouds. Right-click the thumbnail to send the current image to OpenArt as Transparent Clouds. Nothing is generated until you Estimate and Generate.',
  },
  'skyboxEditor.cloudOpacity': {
    title: 'Cloud opacity',
    body: 'How strongly the cloud sphere covers the sky. 0 hides the clouds.',
  },
  'skyboxEditor.cloudScrollSpeed': {
    title: 'Cloud scroll speed',
    body: 'How fast the cloud texture drifts. 0 holds the clouds still. The default is a slow drift.',
  },
};
