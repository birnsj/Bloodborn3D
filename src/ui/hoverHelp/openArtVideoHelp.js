/** Hover-help for the OpenArt video edit tools (trim, speed, audio, join, frame grab). Controls only. */

export const OPENART_VIDEO_HELP = {
  'openart.video.setIn': {
    title: 'Set In (video)',
    body: 'Marks the trim start at the video preview\'s current playhead. Pause the preview where you want the clip to begin.',
  },
  'openart.video.setOut': {
    title: 'Set Out (video)',
    body: 'Marks the trim end at the video preview\'s current playhead.',
  },
  'openart.video.resetRegion': {
    title: 'Reset In / Out',
    body: 'Clears the In and Out marks. Does not change the staged video.',
  },
  'openart.video.fadeIn': {
    title: 'Video fade in',
    body: 'Fades the picture up from black (and the sound up from silence) over this many milliseconds at the start of the trimmed clip. Applied with Apply Trim.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'openart.video.fadeOut': {
    title: 'Video fade out',
    body: 'Fades the picture to black (and the sound to silence) over this many milliseconds at the end of the trimmed clip. Applied with Apply Trim.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'openart.video.applyTrim': {
    title: 'Apply Trim',
    body: 'Cuts the staged video to the In/Out range with the fades, using ffmpeg on this PC. Free and local: no OpenArt credits. The original generation is kept so you can Revert.',
    tips: 'With no In/Out set, only the fades are applied. Needs ffmpeg installed.',
  },
  'openart.video.speed': {
    title: 'Video speed',
    body: 'Playback speed from 0.25× (slow motion) to 4× (fast). Audio keeps its pitch and the frame rate is held.',
    tips: 'Drag the number sideways, or click it to type a value.',
  },
  'openart.video.applySpeed': {
    title: 'Apply Speed',
    body: 'Re-times the staged video by the speed factor, using ffmpeg. Free and local; Revert restores the original.',
  },
  'openart.video.removeAudio': {
    title: 'Remove Audio',
    body: 'Drops the audio track from the staged video. The picture is not re-encoded.',
  },
  'openart.video.audioAsset': {
    title: 'Replacement sound',
    body: 'A sound from the project\'s Sounds/ folder to use as this video\'s audio.',
  },
  'openart.video.replaceAudio': {
    title: 'Replace Audio',
    body: 'Swaps the video\'s audio for the chosen sound. The video keeps its length: a shorter sound is padded with silence, a longer one is cut at the end of the video.',
  },
  'openart.video.joinClip': {
    title: 'Clip to join',
    body: 'A video from the project\'s Videos/ folder to join to this one.',
  },
  'openart.video.joinPosition': {
    title: 'Join position',
    body: 'Whether the chosen clip plays after or before this one.',
  },
  'openart.video.join': {
    title: 'Join clips',
    body: 'Joins the chosen clip to the staged video. The other clip is scaled to this clip\'s size and frame rate. Audio is kept only when both clips have an audio track.',
  },
  'openart.video.frameAtPlayhead': {
    title: 'Playhead → Reference',
    body: 'Saves the frame at the preview\'s playhead as the image reference for Image to video (switches Text to video to Image to video).',
  },
  'openart.video.lastFrame': {
    title: 'Last Frame → Reference',
    body: 'Saves the video\'s final frame as the image reference, so the next Image to video clip can continue from where this one ended.',
    tips: 'Generating from the reference is a normal paid OpenArt generation: estimate and approve first.',
  },
  'openart.video.revert': {
    title: 'Revert to Original',
    body: 'Discards every local edit and goes back to the video OpenArt generated. Import to Videos always imports whatever is currently staged.',
  },
};
