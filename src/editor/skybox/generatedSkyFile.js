/**
 * Turns the base64 PNG from the sky generation route into a File for the normal texture import.
 * Kept pure so it can be tested without the browser.
 */
export function generatedSkyFileName(now = new Date()) {
  return `Generated sky ${now.toISOString().slice(0, 19).replace(/[:T]/g, '-')}`;
}

export function pngBase64ToFile(pngBase64, name) {
  const binary = atob(pngBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new File([bytes], `${name}.png`, { type: 'image/png' });
}
