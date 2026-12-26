/** Edit Image hover help (control-level only: no window, panel or section cards). */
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
  'imageEdit.selectRegion': {
    title: 'Select Region',
    body: 'Drag anywhere on the picture to draw the area to keep, the same way Select Region works in Project Art. When you let go, that box becomes the crop and you can still adjust it. Press Esc to leave the tool.',
    tips: 'Pick a Shape first to lock the box. Send to OpenArt then stages that crop as the OpenArt region reference (Wall Texture).',
  },
  'imageEdit.zoom': {
    title: 'Zoom',
    body: 'Enlarge or shrink the preview. 100% is one picture pixel per screen pixel. This only changes what you see, not the saved image.',
    tips: 'You can also use the mouse wheel over the picture; it zooms where the pointer is.',
  },
  'imageEdit.fitView': {
    title: 'Fit',
    body: 'Show the whole picture in the window and centre it.',
  },
  'imageEdit.actualSize': {
    title: '100%',
    body: 'Zoom to one picture pixel per screen pixel, to check fine detail.',
  },
  'imageEdit.showGrid': {
    title: 'Show grid',
    body: 'Draw a grid of the chosen size over the preview to help you place the crop. It is only a guide and is not saved into the picture.',
  },
  'imageEdit.gridSize': {
    title: 'Grid size',
    body: 'The size of one grid square in picture pixels. Pick a power of two (8 to 256) to match texture sizes.',
  },
  'imageEdit.snap': {
    title: 'Snap crop to grid',
    body: 'When on, the crop box and Select Region snap to the grid lines (and to the picture edge) as you drag. With a locked Shape the width snaps and the height follows, so the shape is never bent.',
  },
  'imageEdit.sheetShowGrid': {
    title: 'Show frame grid',
    body: 'Draw the sprite sheet cells over the picture, numbered in play order (left to right, then top to bottom). Cells past the frame count are dimmed; empty cells get a dashed outline.',
  },
  'imageEdit.sheetColumns': {
    title: 'Columns',
    body: 'How many frames across the sheet. 1 column and 1 row means the texture is a single image, not a sheet. Changing the grid resets Frames to every cell.',
  },
  'imageEdit.sheetRows': {
    title: 'Rows',
    body: 'How many frames down the sheet. Changing the grid resets Frames to every cell.',
  },
  'imageEdit.sheetFrames': {
    title: 'Frames',
    body: 'How many cells hold a frame, counted from the top-left. Lower it when the last cells are empty, so particles never show a blank frame.',
  },
  'imageEdit.sheetSpeed': {
    title: 'Speed',
    body: 'No preferred speed: whoever uses the sheet picks one. Animation: the speed the frames were drawn for. Separate stills: the cells are different images (variants), not an animation.',
  },
  'imageEdit.sheetFps': {
    title: 'Fps',
    body: 'Frames per second the animation was drawn for. Visual FX uses it when you pick this sheet for an emitter.',
  },
  'imageEdit.sheetDetect': {
    title: 'Detect grid',
    body: 'Guess the grid from the picture: empty gaps or sharp edges between frames, or a grid written in the file name (smoke_8x8). Empty cells at the end are left out of Frames. Check the result before saving.',
  },
  'imageEdit.sheetCandidate': {
    title: 'Other grid',
    body: 'Another grid the picture could be. Click to try it; nothing is saved until you press Save sheet.',
  },
  'imageEdit.sheetSave': {
    title: 'Save sheet',
    body: 'Store this grid on the texture. Visual FX fills in an emitter\'s flipbook from it when you pick the texture. With 1 column and 1 row this removes the sheet instead.',
  },
  'imageEdit.sheetRevert': {
    title: 'Revert',
    body: 'Go back to the grid saved on the texture.',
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
    body: 'The width of the saved image in pixels. With Keep proportions on, the height follows. The preview updates as you change it.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'imageEdit.height': {
    title: 'Height',
    body: 'The height of the saved image in pixels. With Keep proportions on, the width follows. The preview updates as you change it.',
    tips: 'Drag the number sideways, or click it to type a value.',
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
    body: 'Lighten or darken the whole picture, -100 to 100. 0 is no change.',
    tips: 'Drag the number sideways, or click it to type. Double-click the label to reset it.',
  },
  'imageEdit.contrast': {
    title: 'Contrast',
    body: 'Push light and dark colours apart (positive) or together (negative), -100 to 100. 0 is no change.',
    tips: 'Drag the number sideways, or click it to type. Double-click the label to reset it.',
  },
  'imageEdit.saturation': {
    title: 'Saturation',
    body: 'How strong the colours are, -100 to 100. -100 is black and white, 0 is no change.',
    tips: 'Drag the number sideways, or click it to type. Double-click the label to reset it.',
  },
  'imageEdit.reset': {
    title: 'Reset',
    body: 'Throw away every change and start again from the original picture.',
  },
  'imageEdit.upscaleScale': {
    title: 'Upscale amount',
    body: '2× doubles the width and height; 4× makes them four times as big (a 1K picture becomes 4K, and the file gets much bigger). Press Upscale (AI, free) to run it.',
  },
  'imageEdit.upscale': {
    title: 'Upscale (AI, free)',
    body: 'Enlarge the picture as it looks now (crop, size and adjustments included) with a local AI upscaler (Real-ESRGAN) that adds sharp detail instead of blurring. Runs on this machine\'s graphics card: free, no OpenArt credits. The bigger picture replaces the one you are editing, so you can keep cropping and adjusting; Reset goes back to the original.',
    tips: 'Large pictures can take a minute.',
  },
  'imageEdit.upscalePaidSize': {
    title: 'OpenArt size',
    body: 'The size to ask OpenArt for. If the selected model does not offer it, its largest size is used and you are told.',
  },
  'imageEdit.upscalePaidAspect': {
    title: 'OpenArt aspect ratio',
    body: 'The shape to ask OpenArt for. Match picture uses the ratio the model offers that is closest to this picture. Picking another ratio makes the model reframe the picture to that shape. The list shows the ratios the selected model offers.',
  },
  'imageEdit.upscalePaid': {
    title: 'Upscale with OpenArt (paid)',
    body: 'Sends the picture as it looks now to OpenArt as the reference and sets up an Image to image run with a "reproduce exactly" prompt and the chosen size, then opens the OpenArt workspace. It spends nothing by itself: press Estimate, then Generate… there to run it. The model redraws the picture, so small details can change; the free AI upscale keeps the picture.',
    tips: 'It replaces the prompt in Generation Settings. This window closes.',
  },
  'imageEdit.reverseProvider': {
    title: 'Reverse with',
    body: 'Which vision provider writes the reverse prompt. OpenAI uses the cloud key. Ollama uses a local vision model from Edit → Settings → Local AI.',
  },
  'imageEdit.reversePrompt': {
    title: 'Reverse prompt',
    body: 'Looks at the picture as it looks now and writes a generation prompt for OpenArt, OpenAI image models, Meshy, and Tripo. The click is the spend confirm. Send to OpenArt, Meshy, or Tripo carries this prompt.',
  },
  'imageEdit.sendGeneration': {
    title: 'Send to OpenArt',
    body: 'Sends the picture as it looks now to Asset Generation (OpenArt) as the Image to image reference, then opens that workspace. With a crop or Select Region, it also stages the Project Art–style region handoff (Wall Texture prompt + selected-region chrome). Without a crop, the Reverse prompt or Original prompt from Image Works is used when one is present; otherwise the prompt already in Generation Settings is kept. Spends nothing: Estimate, then Generate… there.',
    tips: 'The picture does not have to be edited. This window closes.',
  },
  'imageEdit.sendMeshy': {
    title: 'Send to Meshy',
    body: 'Sends the picture as it looks now to Meshy as the Image-to-3D reference, with the preset for its kind (Character when it came from a Characters folder, otherwise Prop), then opens the Meshy workspace. The Reverse prompt or Original prompt from Image Works fills the Meshy texture prompt when one is present. It spends nothing: check the settings, press Estimate, then Generate… there.',
    tips: 'The picture does not have to be edited. This window closes.',
  },
  'imageEdit.sendSkyWorks': {
    title: 'Send to Sky Works',
    body: 'Crops the picture as it looks now to a 2:1 sky panorama, saves that as a new sky image, creates a new sky from it, and opens Sky Works on that sky. The original picture stays. Convert to HDR remains available in Sky Works.',
    tips: 'The picture does not have to be edited. This window closes.',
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
    body: 'Width of the result in pixels. With the lock on, the height follows so the picture is not stretched. Press Apply Size to resize.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'openart.image.height': {
    title: 'Height',
    body: 'Height of the result in pixels. With the lock on, the width follows so the picture is not stretched. Press Apply Size to resize.',
    tips: 'Drag the number sideways, or click it to type a value.',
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
    body: 'Lighten or darken the result. -100 to 100, 0 is no change. Press Apply Adjust to apply it.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'openart.image.contrast': {
    title: 'Contrast',
    body: 'Push light and dark colours apart (positive) or together (negative). -100 to 100, 0 is no change. Press Apply Adjust to apply it.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'openart.image.saturation': {
    title: 'Saturation',
    body: 'How strong the colours are. -100 is black and white, 0 is no change. Press Apply Adjust to apply it.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'openart.image.applyAdjust': {
    title: 'Apply Adjust',
    body: 'Apply the brightness, contrast and saturation values to the result.',
  },
  'openart.image.editWindow': {
    title: 'Edit…',
    body: 'Open the full Edit Image window on this result for hand-placed crops and live scrub fields. Apply to Result puts the edit back here.',
  },
  'openart.image.revert': {
    title: 'Revert to Original',
    body: 'Discards every local edit and goes back to the image OpenArt generated. Import Texture always imports whatever is currently staged.',
  },
  'menu.openImageEditor': {
    title: 'Open Image Works',
    body: 'Opens Image Works in the Level Editor as a floating tool window by default (same as Texture / Material). With nothing selected it loads the Engine Content Verify Checker. Edit → Settings → Open floating windows already tabbed on opens it as a dock tab beside the Viewport instead. Same as the Image Works button in the top bar. Right-click Edit Image on a texture or Project Art image also opens it with that picture.',
  },
  'settings.openAlreadyTabbed': {
    title: 'Open floating windows already tabbed',
    body: 'When off (default), Texture, Material, and Image Editor open as floating windows. When on, they open as dock tabs beside the Viewport (and redock a floating one on the next open). Layers always floats and ignores this setting.',
  },
  'settings.showNoticeDialogs': {
    title: 'Show notice dialogs',
    body: 'When on (default), important status messages also open a Notice dialog. When off, those messages stay on the status bar only. Confirm, spend-approval, and prompt dialogs are unchanged. Forced notices that pass dialog: true still open a dialog.',
  },
};
