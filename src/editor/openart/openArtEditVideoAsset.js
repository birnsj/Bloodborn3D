/**
 * Send a project video (Content Browser Videos/) to the AI Assets video edit tools.
 *
 * The clip is copied into OpenArt staging, so the original asset is never touched; edits land on the
 * copy and Import to Videos saves the result as a new asset. Free and local: no OpenArt credits, and
 * OpenArt does not need to be signed in for the edit tools to work.
 */
import { selectAiProvider } from '../aiAssets/aiAssetsUiStore.js';
import { stageAssetVideo } from '../../io/videoToolsClient.js';
import { openArtConnect, openArtShowStagedVideo } from './openArtUiStore.js';

export async function sendVideoAssetToEdit(asset) {
  if (!asset?.id) throw new Error('No video selected');
  const { staging } = await stageAssetVideo(asset.id);
  // Show the clip first so Connect lands on a video Mode, then open AI Assets on OpenArt.
  openArtShowStagedVideo(staging);
  selectAiProvider('openart');
  // Signing in is not needed for local edits, so a failed Connect is not an error here.
  await openArtConnect().catch(() => {});
  return staging;
}
