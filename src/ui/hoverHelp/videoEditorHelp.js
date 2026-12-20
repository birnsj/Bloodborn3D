/** Video Editor hover help (control-level only: no panel, tab or section cards). */
export const VIDEO_EDITOR_HELP = {
  'videoEditor.tool.select': {
    title: 'Selection tool (V)',
    body: 'Click a clip to select it, drag to move it (also to another track of the same kind), drag its left or right edge to trim.',
    tips: 'Shift+click adds to the selection. Moving over another clip overwrites it.',
  },
  'videoEditor.tool.trackForward': {
    title: 'Track Select Forward (A)',
    body: 'Click a clip to select it and every clip after it on the same track. Shift+click selects forward on all tracks.',
  },
  'videoEditor.tool.ripple': {
    title: 'Ripple Edit tool (B)',
    body: 'Drag a clip edge to trim it; the clips after it move to close or open the gap, so the cut stays tight.',
  },
  'videoEditor.tool.roll': {
    title: 'Rolling Edit tool (N)',
    body: 'Drag the cut between two clips. One clip gets longer and the other shorter by the same amount, so the total length does not change.',
  },
  'videoEditor.tool.razor': {
    title: 'Razor tool (C)',
    body: 'Click a clip to cut it in two at that point.',
    tips: 'Shift+click cuts every track at that frame.',
  },
  'videoEditor.tool.slip': {
    title: 'Slip tool (Y)',
    body: 'Drag inside a clip to change which part of the source it shows. Its position and length on the timeline do not change.',
  },
  'videoEditor.tool.slide': {
    title: 'Slide tool (U)',
    body: 'Drag a clip along the track. The clip before gets longer or shorter and the clip after takes up the difference; the clip itself keeps its length and content.',
  },
  'videoEditor.tool.hand': {
    title: 'Hand tool (H)',
    body: 'Drag to scroll the timeline.',
  },
  'videoEditor.tool.zoom': {
    title: 'Zoom tool (Z)',
    body: 'Click to zoom in around the pointer; Alt+click zooms out.',
    tips: 'Ctrl+wheel or Alt+wheel zooms in any tool. Press \\ to fit the whole sequence.',
  },
  'videoEditor.snap': {
    title: 'Snapping (S)',
    body: 'Clip edges, markers, In/Out marks and the playhead pull a dragged edge or clip to line up with them.',
  },
  'videoEditor.addEdit': {
    title: 'Add Edit (Ctrl+K)',
    body: 'Cuts the selected clips at the playhead, or every clip under the playhead when nothing is selected.',
  },
  'videoEditor.addTrack': {
    title: 'Add track',
    body: 'Adds another track above the existing ones of that kind. A higher video track is drawn over a lower one.',
  },
  'videoEditor.trackTarget': {
    title: 'Target track',
    body: 'Insert, Overwrite, Lift and Extract work on the targeted track. Click a track name to target it.',
  },
  'videoEditor.insert': {
    title: 'Insert (,)',
    body: 'Puts the selected source at the playhead on the targeted track and pushes everything after it later.',
  },
  'videoEditor.overwrite': {
    title: 'Overwrite (.)',
    body: 'Puts the selected source at the playhead on the targeted track, replacing whatever is already there.',
  },
  'videoEditor.clipSpeed': {
    title: 'Clip speed',
    body: 'Plays the clip faster or slower (0.25× to 4×). The clip gets shorter or longer on the timeline; later clips on the track shift to make room.',
    tips: 'Drag the number sideways, or click it to type. One drag or typed value is one Undo step; Esc drops it.',
  },
  'videoEditor.clipVolume': {
    title: 'Clip volume',
    body: 'Loudness of this clip in percent. 100 is unchanged. The preview caps at 100; Export applies the full value.',
    tips: 'Drag the number sideways, or click it to type. One drag or typed value is one Undo step; Esc drops it.',
  },
  'videoEditor.clipOpacity': {
    title: 'Clip opacity',
    body: 'How much of the clip shows over the tracks below it, in percent.',
    tips: 'Drag the number sideways, or click it to type. One drag or typed value is one Undo step; Esc drops it.',
  },
  'videoEditor.clipFade': {
    title: 'Clip fade',
    body: 'Fades the picture and sound in at the start, or out at the end, over this many frames.',
    tips: 'Drag the number sideways, or click it to type. One drag or typed value is one Undo step; Esc drops it.',
  },
  'videoEditor.sequenceSize': {
    title: 'Sequence size',
    body: 'The width or height, in pixels, of the picture Export renders. Each clip is scaled to fit inside it, with black bars when the shape differs. Changing it does not change your clips or their timing. The first clip added to an empty sequence sets it.',
    tips: 'Drag the number sideways, or click it to type. One drag or typed value is one Undo step; Esc drops it.',
  },
  'videoEditor.transitionLength': {
    title: 'Transition length',
    body: 'How many frames the transition lasts across the cut. The field stops at the longest length that fits: up to twice the shorter clip\'s length, and for Cross Dissolve also no more than the spare source frames on both clips allow.',
    tips: 'Drag the number sideways, or click it to type. One drag or typed value is one Undo step; Esc drops it.',
  },
  'videoEditor.transition': {
    title: 'Transition',
    body: 'Cross Dissolve blends this clip with the one before it across the cut. It needs spare source frames on both sides. Dip to Black fades to black and back and needs none.',
    tips: 'A transition sits on a cut: the two clips must touch on the same video track.',
  },
  'videoEditor.new': {
    title: 'New sequence',
    body: 'Starts an empty sequence. The first clip you add sets its frame rate and size.',
  },
  'videoEditor.open': {
    title: 'Open a timeline',
    body: 'Opens a sequence saved in the Timelines folder of the project.',
  },
  'videoEditor.save': {
    title: 'Save sequence (Ctrl+S)',
    body: 'Saves the sequence into the project as a timeline asset. It stores which clips go where, not rendered video.',
  },
  'videoEditor.saveAs': {
    title: 'Save sequence as',
    body: 'Saves the sequence as a new timeline asset under a name you choose and keeps editing the new one. The timeline it came from keeps its last saved version.',
  },
  'videoEditor.export': {
    title: 'Export mp4',
    body: 'Renders the sequence to a new mp4 in Videos using ffmpeg on this PC. Free and local. The preview is approximate; the export is what the cut really looks like.',
    tips: 'Needs ffmpeg installed (for example winget install Gyan.FFmpeg).',
  },
};
