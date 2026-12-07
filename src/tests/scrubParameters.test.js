/**
 * Numeric parameters in the newer panels use the editor-wide scrub field (ScrubNumberInput: drag
 * sideways to change, click to type), not a raw number box or a slider. View controls (the Image
 * Editor zoom, thumbnail sizes) stay sliders: they are not parameters of the thing being edited.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(here, '..', rel), 'utf8');

const SCRUBBED = [
  'editor/imageEdit/ImageEditFields.jsx',
  'editor/openart/OpenArtImageTools.jsx',
  'editor/openart/OpenArtVideoTools.jsx',
  'editor/elevenlabs/ElevenLabsResults.jsx',
  'editor/videoEditor/InspectorPanel.jsx',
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
