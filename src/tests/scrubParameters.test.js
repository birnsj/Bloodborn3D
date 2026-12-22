/**
 * Numeric parameters in the newer panels use the editor-wide scrub field (ScrubNumberInput: drag
 * sideways to change, click to type), not a raw number box or a slider. View controls (the Image
 * Editor zoom, thumbnail sizes) stay sliders: they are not parameters of the thing being edited.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';
import { getEncyclopediaTerm } from '../ui/hoverHelp/encyclopedia.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(here, '..', rel), 'utf8');

const SCRUBBED = [
  'editor/imageEdit/ImageEditFields.jsx',
  'editor/openart/OpenArtImageTools.jsx',
  'editor/openart/OpenArtVideoTools.jsx',
  'editor/elevenlabs/ElevenLabsResults.jsx',
  'editor/videoEditor/InspectorPanel.jsx',
  'editor/lensflare/LensflareWorkspace.jsx',
  'editor/animation/AnimationEditorPanel.jsx',
];

describe('scrub fields for parameters in the new panels', () => {
  it.each(SCRUBBED)('%s uses ScrubNumberInput and no raw number or range input', (file) => {
    const src = read(file);
    expect(src).toContain("from '../../ui/ScrubNumberInput.jsx'");
    expect(src).toContain('<ScrubNumberInput');
    expect(src).not.toMatch(/type="number"/);
    expect(src).not.toMatch(/type="range"/);
  });

  it('the Image Editor parameters (Width, Height, Brightness, Contrast, Saturation) are scrub fields', () => {
    const panel = read('editor/imageEdit/ImageEditPanel.jsx');
    expect(panel).toMatch(/<NumberField label="Width"/);
    expect(panel).toMatch(/<NumberField label="Height"/);
    for (const name of ['Brightness', 'Contrast', 'Saturation']) {
      expect(panel).toContain(`<AdjustField label="${name}"`);
    }
    expect(panel).not.toContain('AdjustSlider');
  });

  it('the Image Editor zoom stays a view slider', () => {
    expect(read('editor/imageEdit/ImageEditViewControls.jsx')).toContain('type="range"');
  });

  it('the Video Editor Inspector applies one undoable edit per gesture, not one per step', () => {
    const src = read('editor/videoEditor/InspectorPanel.jsx');
    // The live value is only shown while scrubbing; the edit runs from onCommit.
    expect(src).toMatch(/onChange=\{show\}/);
    expect(src).toMatch(/onCommit=\{\(\) => \{[\s\S]*?onCommit\(n\)/);
    expect(src).toContain('onCancel={finish}');
  });

  it('values stay inside the documented limits', () => {
    const inspector = read('editor/videoEditor/InspectorPanel.jsx');
    expect(inspector).toContain('min={CLIP_SPEED_MIN}');
    expect(inspector).toContain('max={CLIP_SPEED_MAX}');
    expect(inspector).toContain('min={SEQUENCE_SIZE_MIN} max={SEQUENCE_SIZE_MAX}');
    expect(read('editor/imageEdit/ImageEditFields.jsx')).toContain('min={-100}');
  });
});

describe('ElevenLabs optional settings are scrub fields that can stay unset', () => {
  const src = read('editor/elevenlabs/ElevenLabsControls.jsx');

  it('uses OptionalScrubField for all seven optional numbers and no raw number box', () => {
    expect(src).toContain("from '../../ui/OptionalScrubField.jsx'");
    expect(src.match(/<OptionalScrubField/g)).toHaveLength(7);
    expect(src).not.toMatch(/type="number"/);
    expect(src).not.toMatch(/type="range"/);
  });

  it.each([
    ['durationSeconds'], ['promptInfluence'], ['stability'], ['similarityBoost'], ['style'], ['speed'], ['seed'],
  ])('%s is written as a number or blank (blank is still "not sent")', (key) => {
    expect(src).toContain(`setField('${key}', v)`);
  });

  it('keeps the limits the old boxes had', () => {
    expect(src).toContain('max={mode === \'music\' ? 600 : 30}');
    expect(src).toMatch(/min=\{0\.5\}\s+max=\{2\}/);
  });
});

describe('help describes the scrub fields', () => {
  const HELP_FILES = [
    ...SCRUBBED,
    'editor/imageEdit/ImageEditPanel.jsx',
    'editor/elevenlabs/ElevenLabsControls.jsx',
  ];
  const ID = /['"]((?:imageEdit|openart\.image|openart\.video|ai\.elevenlabs|videoEditor)\.[A-Za-z]+)['"]/g;

  it.each(HELP_FILES)('%s only names help ids that exist', (file) => {
    const ids = [...read(file).matchAll(ID)].map((m) => m[1]);
    const missing = ids.filter((id) => !HELP_CONTENT[id]);
    expect(missing).toEqual([]);
  });

  it('no help still says to press Enter or type a value into a field that scrubs', () => {
    for (const id of ['imageEdit.width', 'imageEdit.height']) {
      expect(HELP_CONTENT[id].body).not.toMatch(/Press Enter/i);
    }
    const strip = read('editor/openart/OpenArtImageTools.jsx');
    expect(strip).not.toContain('Type a new size first');
  });

  it.each([
    'imageEdit.width', 'imageEdit.height', 'imageEdit.brightness', 'imageEdit.contrast', 'imageEdit.saturation',
    'openart.image.width', 'openart.image.height', 'openart.image.brightness', 'openart.image.contrast',
    'openart.image.saturation', 'openart.video.fadeIn', 'openart.video.fadeOut', 'openart.video.speed',
    'ai.elevenlabs.fadeIn', 'ai.elevenlabs.fadeOut',
    'videoEditor.clipSpeed', 'videoEditor.clipVolume', 'videoEditor.clipOpacity', 'videoEditor.clipFade',
    'videoEditor.sequenceSize', 'videoEditor.transitionLength',
    'lensflare.identity.spread', 'lensflare.element.smooth', 'lensflare.element.size',
    'lensflare.element.distance', 'lensflare.element.opacity', 'lensflare.element.falloff',
    'animation.smoothLoopWindow', 'animation.speedRate',
  ])('%s says how the field works', (id) => {
    expect(`${HELP_CONTENT[id].body} ${HELP_CONTENT[id].tips || ''}`).toMatch(/Drag the number sideways|updates as you change/);
  });

  it('Lensflare Smooth and Animation Blend/Speed are scrub fields, not range sliders', () => {
    const lens = read('editor/lensflare/LensflareWorkspace.jsx');
    expect(lens).toContain('helpProps(\'lensflare.element.smooth\')');
    expect(lens).toMatch(/Smooth[\s\S]*?<ScrubNumberInput/);
    expect(lens).not.toMatch(/generate-smooth[\s\S]*?type="range"/);
    const anim = read('editor/animation/AnimationEditorPanel.jsx');
    expect(anim).toContain('animation.smoothLoopWindow');
    expect(anim).toContain('animation.speedRate');
    expect(anim).not.toMatch(/type="range"/);
  });

  it('Settings Light icon size / Subtract Opacity and Selection opacity are scrub fields', () => {
    const bar = read('editor/layout/LevelToolBar.jsx');
    expect(bar).not.toContain('toolbar.lightIconSize');
    expect(bar).not.toContain('toolbar.subtractOpacity');
    expect(bar).not.toContain('showLightHelpers');
    expect(bar).not.toMatch(/bb-toolbar-slider/);
    expect(bar).not.toMatch(/type="range"/);
    const settings = read('editor/EditorSettingsDialog.jsx');
    expect(settings).toContain('toolbar.lightIconSize');
    expect(settings).toContain('toolbar.subtractOpacity');
    expect(settings).toMatch(/Light icon size[\s\S]*?<ScrubNumberInput/);
    expect(settings).toMatch(/Subtract fill opacity[\s\S]*?<ScrubNumberInput/);
    expect(settings).toMatch(/Selection opacity[\s\S]*?<ScrubNumberInput/);
    expect(`${HELP_CONTENT['toolbar.lightIconSize'].body} ${HELP_CONTENT['toolbar.lightIconSize'].tips || ''}`)
      .toMatch(/Drag the number sideways/);
    expect(`${HELP_CONTENT['toolbar.subtractOpacity'].body} ${HELP_CONTENT['toolbar.subtractOpacity'].tips || ''}`)
      .toMatch(/Drag the number sideways/);
  });

  it.each([
    'ai.elevenlabs.duration', 'ai.elevenlabs.promptInfluence', 'ai.elevenlabs.stability',
    'ai.elevenlabs.similarity', 'ai.elevenlabs.style', 'ai.elevenlabs.speed', 'ai.elevenlabs.seed',
  ])('%s explains the unset state and the ×', (id) => {
    const body = HELP_CONTENT[id].body;
    expect(body).toMatch(/Drag the number sideways/);
    expect(body).toMatch(/×/);
    expect(body).toMatch(/[Uu]nset|nothing is sent/);
  });

  it('the Inspector sequence and transition fields have help', () => {
    const src = read('editor/videoEditor/InspectorPanel.jsx');
    expect(src.match(/help="videoEditor\.sequenceSize"/g)).toHaveLength(2);
    expect(src).toContain('help="videoEditor.transitionLength"');
  });

  it('the encyclopedia explains scrub fields and the Edit Image entry covers the Send buttons', () => {
    const fields = getEncyclopediaTerm('number-fields');
    expect(fields?.category).toBe('Editor shell');
    expect(fields.body).toMatch(/drag the number sideways/i);
    expect(fields.body).toMatch(/unset/);
    expect(fields.body).toMatch(/Lensflare|Animation Blend/i);
    expect(fields.seeAlso).toContain('lensflare-asset');
    expect(fields.seeAlso).toContain('animation-editor');
    expect(getEncyclopediaTerm('lensflare-asset')?.body).toMatch(/scrub fields/i);
    expect(getEncyclopediaTerm('animation-editor')?.body).toMatch(/scrub fields/i);
    const edit = getEncyclopediaTerm('edit-image').body;
    expect(edit).toMatch(/Send to Generation/);
    expect(edit).toMatch(/Send to Meshy/);
    expect(edit).toMatch(/scrub fields/);
  });
});

