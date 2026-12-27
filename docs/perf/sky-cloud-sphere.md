# Sky cloud sphere

Date: 2026-12-26

The cloud layer is one transparent sphere, drawn only when the active Skybox has a cloud texture.

- Extra draw: one `MeshBasicMaterial` sphere, depth test on, depth write off, no shadow cast. The fragment shader fades cloud alpha at the top and bottom poles. Texture repeat follows the image aspect, rounded to a whole number of at least 1 so the wrap has no seam (2:1 = once, 1:1 = twice), and does not add a draw. Other aspect ratios are slightly stretched or squeezed horizontally.
- Extra memory: one loaded texture. No render target.
- Per frame: UV offset update. Hidden in orthographic panes.
- Quality presets do not add a separate cloud budget; the cost is one extra transparent draw on the existing sky backdrop path.

This is a design note, not a measured GPU capture. A hardware timing pass can be added later if cloud skies become the default.
