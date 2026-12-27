/** An `<img>` for `url`, resolved once it has loaded. */
export function loadImageElement(url, errorMessage = `Could not load ${url}`) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(errorMessage));
    img.src = url;
  });
}
