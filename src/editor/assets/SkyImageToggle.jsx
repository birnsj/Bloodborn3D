import { useEffect, useState } from 'react';
import { isLdrSkyImagePath, isPanoramaAspect } from '../../skybox/skyImage.js';

/**
 * Marks a PNG/JPG texture as a Skybox image (texture meta `skyImage`). Saves at once, separately
 * from the sampler Apply button. Shows a warning when the picture is not 2:1, because a sky
 * panorama is stretched or cut when it is not.
 *
 * Registry entries do not store pixel size, and the inspector has no preview canvas in every
 * layout, so a flagged image reads its natural size itself when the inspector does not know it.
 */
export function SkyImageToggle({ asset, dims, busy = false, updateTextureMeta, notify }) {
  const [saving, setSaving] = useState(false);
  const [probed, setProbed] = useState(null);
  const path = asset?.path || asset?.originalName || '';
  const ldr = isLdrSkyImagePath(path);
  const flagged = asset?.meta?.skyImage === true;
  const url = asset?.url || asset?.preview?.url || null;
  const known = dims?.width > 0 && dims?.height > 0;

  useEffect(() => {
    if (!ldr || !flagged || known || !url) return undefined;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled && img.naturalWidth > 0) {
        setProbed({ url, width: img.naturalWidth, height: img.naturalHeight });
      }
    };
    img.src = url;
    return () => { cancelled = true; };
  }, [ldr, flagged, known, url]);

  if (!asset?.id || !ldr || !updateTextureMeta) return null;

  // A probe only counts for the image it was read from (the selected texture can change).
  const size = known ? dims : (probed?.url === url ? probed : null);

  const onChange = async (e) => {
    // Read the value before awaiting: the controlled box is reset to the saved flag by then.
    const next = e.target.checked;
    setSaving(true);
    try {
      await updateTextureMeta(asset.id, { skyImage: next });
      notify?.(next ? 'Marked as a Skybox image' : 'Skybox image mark removed');
    } catch (err) {
      notify?.(err.message || String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bb-texture-inspector__sky-image">
      {/* Long caption, so the check-box variant of bb-field (box, then text) rather than a 56px label column. */}
      <label className="bb-field bb-field--check">
        <input
          type="checkbox"
          checked={flagged}
          disabled={saving || busy}
          onChange={onChange}
        />
        <span>Skybox image (panorama)</span>
      </label>
      {flagged && size && !isPanoramaAspect(size.width, size.height) ? (
        <p className="bb-muted">
          Not 2:1 ({size.width}×{size.height}). A sky panorama should be 2:1 (for example 4096×2048);
          it will look stretched or cut.
        </p>
      ) : null}
    </div>
  );
}
