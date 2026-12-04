import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generatedSkyFileName, pngBase64ToFile } from '../editor/skybox/generatedSkyFile.js';

const SRC = join(process.cwd(), 'src');
const read = (rel) => readFileSync(join(SRC, rel), 'utf8');

describe('generated sky file', () => {
  it('turns the base64 PNG into a PNG File with a safe name', async () => {
    const bytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const file = pngBase64ToFile(bytes.toString('base64'), 'Generated sky test');
    expect(file.name).toBe('Generated sky test.png');
    expect(file.type).toBe('image/png');
    expect(file.size).toBe(bytes.length);
    expect(Buffer.from(await file.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it('names generated skies with a timestamp that has no colons', () => {
    const name = generatedSkyFileName(new Date('2026-12-04T07:08:09Z'));
    expect(name).toBe('Generated sky 2026-12-04-07-08-09');
    expect(name).not.toMatch(/[:]/);
  });
});

describe('generate sky wiring', () => {
  it('mounts the section in the Skybox sidebar and sets the new sky as the image', () => {
    const workspace = read('editor/skybox/SkyboxWorkspace.jsx');
    expect(workspace).toContain("import { GenerateSkySection } from './GenerateSkySection.jsx'");
    expect(workspace).toContain('<GenerateSkySection onGenerated={(asset) => patchDraft({ imageAssetId: asset.id })} />');
  });

  it('saves through the normal texture import, into Environments, flagged as a sky image', () => {
    const section = read('editor/skybox/GenerateSkySection.jsx');
    expect(section).toContain("const SKY_IMAGE_FOLDER = 'Environments'");
    expect(section).toContain('importTexture(file, { name, folder: SKY_IMAGE_FOLDER, select: false, notify: false })');
    expect(section).toContain('updateTextureMeta(asset.id, { skyImage: true })');
  });

  it('keeps Generate disabled until the estimate is approved, and clears approval when the request changes', () => {
    const section = read('editor/skybox/GenerateSkySection.jsx');
    expect(section).toMatch(/disabled=\{busy \|\| !estimate \|\| !approved\}/);
    expect(section).toContain('function changeRequest(next)');
    expect(section).toMatch(/setApproved\(false\);\s*if \(next\.prompt/);
    // Generate runs once per approval: the estimate is cleared before the call.
    expect(section).toMatch(/setEstimate\(null\);\s*setApproved\(false\);\s*let generated;/);
  });

  it('client helpers send the estimate and the approved generation to the dev routes', () => {
    const client = read('io/openaiClient.js');
    expect(client).toContain("openaiFetch('image-estimate'");
    expect(client).toContain("openaiFetch('image-generate'");
    expect(client).toMatch(/export function generateOpenAiImage[\s\S]*confirmSpend: true/);
  });

  it('the dev route is registered and the estimate step never reads the key', () => {
    const plugin = read('../vite-plugins/openaiApi.js');
    expect(plugin).toContain("action === 'image-estimate'");
    expect(plugin).toContain("action === 'image-generate'");
    const estimateSource = read('dev/openai/openaiImage.js');
    const estimateFn = estimateSource.slice(
      estimateSource.indexOf('export function createImageEstimate'),
      estimateSource.indexOf('function getLiveImageEstimate'),
    );
    expect(estimateFn).not.toContain('readOpenAiKeyDoc');
  });
});
