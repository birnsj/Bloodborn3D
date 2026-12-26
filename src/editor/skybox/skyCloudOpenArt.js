/**
 * Stage the current Sky Works cloud image as an OpenArt reference.
 * Selects the Transparent Clouds template and fills that prompt.
 * Does not estimate or generate.
 */
import { publicAssetUrl } from '../../io/assetFileApi.js';
import { setAiAssetsSection, setSelectedPromptTemplateId } from '../aiAssets/aiAssetsUiStore.js';
import { composeTemplateAssetPrompt } from '../projectArt/promptTemplates.js';
import { openArtSendPictureAsReference } from '../openart/openArtImageEdit.js';

export const TRANSPARENT_CLOUDS_TEMPLATE_ID = 'transparent_clouds';

export function transparentCloudsPrompt() {
  return composeTemplateAssetPrompt({
    templateId: TRANSPARENT_CLOUDS_TEMPLATE_ID,
    includeTiling: true,
    tileHorizontal: true,
    tileVertical: true,
  }).promptText;
}

export async function sendSkyCloudImageToOpenArt(asset) {
  if (!asset?.path) throw new Error('Choose a cloud texture first.');
  const url = publicAssetUrl(asset.path);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not read the cloud image (${res.status})`);
  const blob = await res.blob();
  const file = new File([blob], asset.name || 'sky-clouds.png', { type: blob.type || 'image/png' });
  setSelectedPromptTemplateId(TRANSPARENT_CLOUDS_TEMPLATE_ID);
  setAiAssetsSection('generation');
  await openArtSendPictureAsReference(file, transparentCloudsPrompt());
}
