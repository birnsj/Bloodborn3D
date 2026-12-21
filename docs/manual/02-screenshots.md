# 2. Screenshots and captions

All images live in [`images/`](./images/). Captions stay under their figures in the PDF (`page-break-inside: avoid` on each figure).

High-resolution Level Editor shots are copied from acceptance evidence. Characters, Animation, and AI Assets shots were captured from the live editor (2026-12-08). The current top-bar labels are **Avatars** and **Motion Shop**; those windows now open as floats over the fullscreen shells.

---

<figure>

![Level Editor overview — furnished mansion](./images/01-level-editor-overview.png)

<figcaption><strong>Figure 1.</strong> Level Editor overview: viewport, Outliner, Details, and Content Browser on a furnished mansion level.</figcaption>
</figure>

<figure>

![Quad viewport layout](./images/02-quad-viewport.png)

<figcaption><strong>Figure 2.</strong> Quad viewport layout for simultaneous perspective and orthographic views.</figcaption>
</figure>

<figure>

![Play mode](./images/03-play-mode.png)

<figcaption><strong>Figure 3.</strong> Play mode in a docked Play window — runtime camera and pawn, editor chrome muted.</figcaption>
</figure>

<figure>

![Layers panel](./images/04-layers-panel.png)

<figcaption><strong>Figure 4.</strong> Layers floating panel: visibility, lock, solo, and active layer for authoring.</figcaption>
</figure>

<figure>

![Asset Viewer pivot edit](./images/05-asset-viewer-pivot.png)

<figcaption><strong>Figure 5.</strong> Asset Viewer with pivot edit — mesh preview and pivot tools for Content Browser assets.</figcaption>
</figure>

<figure>

![Materials workspace](./images/06-materials-workspace.png)

<figcaption><strong>Figure 6.</strong> Materials editor window: library, PBR fields, Reflection category (Env Map Intensity / Roughness / Metalness), and preview.</figcaption>
</figure>

<figure>

![World Settings environment](./images/07-world-settings-environment.png)

<figcaption><strong>Figure 7.</strong> World Settings environment / HDR path used for sky and lighting baselines. Live reflections on a surface come from a Planar Reflector actor bound to that face (no Post Processing needed); SSR remains an optional PP effect for other glossy meshes.</figcaption>
</figure>

<figure>

![Geometry overview](./images/08-geometry-overview.png)

<figcaption><strong>Figure 8.</strong> Geometry / primitive overview in the Level Editor viewport.</figcaption>
</figure>

<figure>

![Avatars window](./images/09-characters-workspace.png)

<figcaption><strong>Figure 9.</strong> Avatars: hierarchy, First Person controller collision, and display chips (Rig, Weights, Orbit, Sky, Camera, Measuring). View sets Wireframe. The window opens as a float over the current fullscreen shell.</figcaption>
</figure>

<figure>

![Motion Shop with editor transport](./images/10-animation-workspace.png)

<figcaption><strong>Figure 10.</strong> Motion Shop: clip library, Target character (Mixamo rig readout), Text to Motion, Material maps, and bottom Animation Editor (transport + Duplicate / Save as / Rename + Trim / Speed / Reverse / Strip root). The window opens as a float over the current fullscreen shell.</figcaption>
</figure>

<figure>

![AI Assets OpenArt](./images/11-ai-assets-openart.png)

<figcaption><strong>Figure 11.</strong> AI Assets → OpenArt: provider rail, Reference image stage at the top of Generation Settings, Estimate / Generate, and result preview with Import Texture / Create Material / Save to Project Art.</figcaption>
</figure>

<figure>

![Find References window](./images/12-find-references.png)

<figcaption><strong>Figure 12.</strong> Content Browser → right-click a material → Find References…: the assets and levels that use it (with how many places and which field) and what the material itself uses. Delete warnings for levels, characters and animations list the same users.</figcaption>
</figure>

<figure>

![Delete warning for a level that is the Starting Map](./images/13-delete-warning.png)

<figcaption><strong>Figure 13.</strong> Content Browser → Levels → right-click a level → Delete Level…: when something still uses the level (here Game Settings, because it is the Starting Map) the dialog lists it before you confirm. Cancel leaves everything as it was.</figcaption>
</figure>
