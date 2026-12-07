/** Edit Image hover help (control-level only: no dialog, panel or section cards). */
export const IMAGE_EDIT_HELP = {
  'imageEdit.rotateLeft': {
    title: 'Rotate left',
    body: 'Turn the picture a quarter turn anticlockwise. This clears any crop and size you set, because they belonged to the old orientation.',
  },
  'imageEdit.rotateRight': {
    title: 'Rotate right',
    body: 'Turn the picture a quarter turn clockwise. This clears any crop and size you set, because they belonged to the old orientation.',
  },
  'imageEdit.flipHorizontal': {
    title: 'Flip horizontal',
    body: 'Mirror the picture left to right, as you see it now.',
  },
  'imageEdit.flipVertical': {
    title: 'Flip vertical',
    body: 'Mirror the picture top to bottom, as you see it now.',
  },
  'imageEdit.crop': {
    title: 'Crop',
    body: 'Show the crop box. Drag inside it to move it, or drag a corner to resize it. Click Done cropping to see the result.',
    tips: 'Pick a Shape first to lock the proportions.',
  },
  'imageEdit.clearCrop': {
    title: 'Clear crop',
    body: 'Remove the crop and use the whole picture again.',
  },
  'imageEdit.cropShape': {
    title: 'Crop shape',
    body: 'Free lets you crop to any shape. The others lock the box to that width : height. Choosing one centres a box of that shape.',
    tips: '2:1 is the shape a sky image needs.',
  },
  'imageEdit.width': {
    title: 'Width',
    body: 'The width of the saved image in pixels. Press Enter to apply. With Keep proportions on, the height follows.',
  },
  'imageEdit.height': {
    title: 'Height',
    body: 'The height of the saved image in pixels. Press Enter to apply. With Keep proportions on, the width follows.',
  },
  'imageEdit.lockAspect': {
    title: 'Keep proportions',
    body: 'When on, changing width or height changes the other so the picture is not stretched.',
  },
  'imageEdit.resetSize': {
    title: 'Original size',
    body: 'Go back to the size you get from the crop, without resizing.',
  },
  'imageEdit.brightness': {
    title: 'Brightness',
    body: 'Lighten or darken the whole picture. 0 is no change.',
    tips: 'Double-click the label to reset it.',
  },
  'imageEdit.contrast': {
    title: 'Contrast',
    body: 'Push light and dark colours apart (positive) or together (negative). 0 is no change.',
    tips: 'Double-click the label to reset it.',
  },
  'imageEdit.saturation': {
    title: 'Saturation',
    body: 'How strong the colours are. -100 is black and white, 0 is no change.',
    tips: 'Double-click the label to reset it.',
  },
  'imageEdit.reset': {
    title: 'Reset',
    body: 'Throw away every change and start again from the original picture.',
  },
  'imageEdit.saveTexture': {
    title: 'Save as New Texture',
    body: 'Save the edited picture as a new texture in the Content Browser, named "(edited)". The original is never changed.',
  },
  'imageEdit.saveProjectArt': {
    title: 'Save to Project Art',
    body: 'Save the edited picture as a new image in the Project Art library (next to the original when it came from there). The original is never changed.',
  },
  'imageEdit.applyResult': {
    title: 'Apply to Result',
    body: 'Replace the picture in the Result Preview with this edit. Import Texture, Create Material, Save to Project Art and Send to Meshy then use the edited picture. Revert to Original brings back what OpenArt made.',
  },

  // The strip under an OpenArt image result (same place as the video edit tools).
  'openart.image.rotateLeft': {
    title: 'Rotate left (result)',
    body: 'Turn the result a quarter turn anticlockwise. Free and local; it does not call OpenArt.',
  },
  'openart.image.rotateRight': {
    title: 'Rotate right (result)',
    body: 'Turn the result a quarter turn clockwise. Free and local; it does not call OpenArt.',
  },
  'openart.image.flipHorizontal': {
    title: 'Flip horizontal (result)',
    body: 'Mirror the result left to right.',
  },
  'openart.image.flipVertical': {
    title: 'Flip vertical (result)',
    body: 'Mirror the result top to bottom.',
  },
  'openart.image.cropShape': {
    title: 'Crop shape',
    body: 'The width : height to cut the result to. Crop to Shape keeps the largest centred area of that shape.',
    tips: 'Use Edit… to place the crop box by hand.',
  },
  'openart.image.applyCrop': {
    title: 'Crop to Shape',
    body: 'Cut the result to the chosen shape, centred. Revert to Original undoes it.',
  },
  'openart.image.width': {
    title: 'Width',
    body: 'Width of the result in pixels. With the lock on, the height follows so the picture is not stretched.',
  },
  'openart.image.height': {
    title: 'Height',
    body: 'Height of the result in pixels. With the lock on, the width follows so the picture is not stretched.',
  },
  'openart.image.lockAspect': {
    title: 'Keep proportions',
    body: 'When on, changing width or height changes the other so the picture is not stretched.',
  },
  'openart.image.applySize': {
    title: 'Apply Size',
    body: 'Resize the result to this width and height.',
  },
  'openart.image.brightness': {
    title: 'Brightness',
    body: 'Lighten or darken the result. -100 to 100, 0 is no change.',
  },
  'openart.image.contrast': {
    title: 'Contrast',
    body: 'Push light and dark colours apart (positive) or together (negative). -100 to 100, 0 is no change.',
  },
  'openart.image.saturation': {
    title: 'Saturation',
    body: 'How strong the colours are. -100 is black and white, 0 is no change.',
  },
  'openart.image.applyAdjust': {
    title: 'Apply Adjust',
    body: 'Apply the brightness, contrast and saturation values to the result.',
  },
  'openart.image.editWindow': {
    title: 'Edit…',
    body: 'Open the full Edit Image window on this result for hand-placed crops and live sliders. Apply to Result puts the edit back here.',
  },
  'openart.image.upscale2': {
    title: '2× AI upscale (free)',
    body: 'Double the width and height with a local AI upscaler (Real-ESRGAN) that adds sharp detail instead of blurring. Runs on this machine\'s graphics card: free, no OpenArt credits. The picture itself is kept; only detail is added.',
    tips: 'Large pictures can take a minute. Revert to Original undoes it.',
  },
  'openart.image.upscale4': {
    title: '4× AI upscale (free)',
    body: 'Four times the width and height with the local AI upscaler (Real-ESRGAN). Free and local, no credits.',
    tips: 'A 1K result becomes 4K. The file gets much bigger.',
  },
  'openart.image.rerenderSize': {
    title: 'Re-render size',
    body: 'The size to ask OpenArt for. If the selected model does not offer it, its largest size is used and you are told.',
  },
  'openart.image.rerenderAspect': {
    title: 'Re-render aspect ratio',
    body: 'The shape to ask OpenArt for. Match picture uses the ratio the model offers that is closest to this result. Picking another ratio makes the model reframe the picture to that shape. The list shows the ratios the selected model offers.',
  },
  'openart.image.rerender': {
    title: 'Re-render with OpenArt (paid)',
    body: 'Sets up an Image to image run with this result as the reference, a "reproduce exactly" prompt and the chosen size. It spends nothing by itself: press Estimate, then Generate… to run it. The model redraws the picture, so small details can change; the free AI upscale keeps the picture.',
    tips: 'It replaces the prompt in Generation Settings.',
  },
  'openart.image.revert': {
    title: 'Revert to Original',
    body: 'Discards every local edit and goes back to the image OpenArt generated. Import Texture always imports whatever is currently staged.',
  },
};
