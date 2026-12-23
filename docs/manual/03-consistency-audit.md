# 3. Consistency audit

Living audit of UI naming, help coverage, and shell consistency for Grid Works as of **2026-12-22**. Status values: **Pass**, **Partial**, **Fail**, **N/A**.

## 3.1 Workspace presence

| Workspace / window | Nav / chrome | Live? | Notes |
| --- | --- | --- | --- |
| Level Editor | Tab | Pass | Fullscreen shell. Foundation complete (C1–C6). Editor four-pane FPS closed 2026-12-11 (~60 FPS clean load on Integrated). Designer final acceptance checklist still open in `MISSION.md`. |
| Avatars (Characters) | Tab | Pass | Floating dockable window over the current fullscreen shell (2026-12-21). Body/rig + Controllers; Play mesh/anim still preview-limited |
| Motion Shop (Animation) | Tab | Pass | Floating dockable window over the current fullscreen shell (2026-12-21). v0 library + bottom editor; no keyframes / state machines |
| Materials | Top-bar window | Pass | Not a workspace tab |
| Textures | Top-bar window | Pass | Not a workspace tab |
| Image Editor | Top-bar / Level menu | Pass | Dock or float (also Whiteboard tool dock) |
| Particles | Top-bar window | Pass | Authoring v2; Random generate + AI Authoring; not a workspace tab |
| Movie Works (Video Editor) | Tab | Pass | Floating dockable window over the current fullscreen shell (2026-12-21). v1 timelines + ffmpeg export |
| Whiteboard | Tab | Pass | Fullscreen shell + tool dock. v1 work board / AI node; Object List + Sheet + Tripo/Meshy preview-before-save (2026-12-15) |
| Visual Scripting | Tab | Partial | Placeholder |
| Dialogue | Tab | Partial | Placeholder |
| UI Editor | Tab | Partial | Placeholder |
| Project Art | Tab | Pass | Fullscreen shell + tool dock. Live library; Send to Whiteboard |
| AI Assets | Tab | Pass | Fullscreen shell + tool dock. OpenArt / Meshy / Tripo / ElevenLabs |
| Light Works (Lensflare) | Top-bar window | Pass | Floating tool editor. v1; soft assets + wall occlusion (ray); Smooth/Spread/element numbers are scrub fields (2026-12-13) |
| Sky Works (Skybox) | Top-bar window | Pass | Floating tool editor. v1 + HDR download/convert |

## 3.2 Display Show consistency

| Control | Avatars | Motion Shop | Meshy / Tripo | Help id |
| --- | --- | --- | --- | --- |
| Rig | Show → Rig | Show → Rig | Show → Rig | `characters.showRig` |
| Weights | Show → Weights | Show → Weights | No | `characters.showWeights` |
| Wireframe | View chip | View chip | View chip | `characters.showWireframe` |
| Grid | No (grid via Preview Grid Settings) | Show → Grid | No | `characters.showGrid` |
| Sky | Show → Sky | Show → Sky | Show → Sky | `characters.skyRig` |
| Measuring | Show → Measuring | Show → Measuring | Show → Measuring | `measuringRig.toggle` |
| Controllers | Bar | No | No | `characters.controllers` |
| Camera | Show → Camera | No | No | `characters.cameraView` |

**Pass** if the table matches the Show menus. Each window lists only the flags it uses, and last choices are remembered. The remaining preview bar sits at the top of the Avatars or Motion Shop window, not on the main shell, and holds Controllers, grid/snap, and World/Local when those apply. Horizontal overflow uses a thin scrollbar (nowrap). The mouse wheel over that bar scrolls it left and right.

## 3.3 Animation Editor controls

| Control | Visible | Hover help | Notes |
| --- | --- | --- | --- |
| Title / pane label | Yes | `animation.editorPane` on title | Center column under preview; not on the panel root (no panel hover cards) |
| Duplicate | Yes | `animation.duplicate` | Creates “… copy” |
| Save as… | Yes | `animation.saveAs` | Named clone |
| Rename… | Yes | `animation.rename` | Same as library Rename |
| Transport buttons | Yes | `animation.transport` | Play / pause / stop / step / seek |
| Loop | Yes | `animation.loop` | |
| Scrubber | Yes | via transport region | Pauses at 0 on clip select |
| Set In / Out / Okay | Yes | `animation.trimIn` / `trimOut` / `applyTrim` | Okay overwrites saved clip |
| Recommend | Yes | `animation.recommendLoop` | Sets In/Out only (Hips speed + pose seam) |
| Blend window scrub | Yes | `animation.smoothLoopWindow` | Seconds before Out morphed toward In |
| Match ends | Yes | `animation.smoothLoop` | Match Out → In using Blend; overwrites saved clip |
| Speed rate scrub | Yes | `animation.speedRate` | 0.25×–4×; preview only until Apply |
| Speed Apply | Yes | `animation.speed` | Bakes rate into times |
| Reverse | Yes | `animation.reverse` | |
| Strip root | Yes | `animation.stripRoot` | Permanent Hips XZ lock |
| Okay | Yes | `animation.applyTrim` | Bake In–Out trim into clip |
| Stop | Yes | `animation.clearTrim` | Clear In/Out marks |
| Meshy Auto-rig… | Yes | `animation.meshyAutoRig` | Paid Meshy rig → meshyRigTaskId |
| Plant feet | Yes | `animation.plantFeet` / `characters.plantFeet` | Preview IK inspector only (not bar) |
| Feet strength | Yes | `animation.plantFeetBlend` (+ characters) | Horizontal slider; enabled when Plant feet on |
| Left / Right foot | Yes | `animation.plantLeft` / `plantRight` (+ characters) | When Plant feet on |
| Floor offset | Yes | `animation.plantFloorOffset` (+ characters) | Horizontal slider −0.5…0.5 m |
| Plant hands | Yes | `animation.plantHands` (+ characters) | Preview IK arm reach |
| Hands strength | Yes | `animation.plantHandsBlend` (+ characters) | Horizontal slider; enabled when Plant hands on |
| Look at camera | Yes | `animation.lookAt` (+ characters) | Preview IK head → camera |
| Look-at strength | Yes | `animation.lookAtBlend` (+ characters) | Horizontal slider; enabled when Look at on |
| Scrubber loop / In–Out marks | Yes | `animation.scrubMarks` | Blue loop ends; green In / amber Out + band |
| Loop seam score | Yes | `animation.loopSeam` | Good / Fair / Poor on 0↔end or In↔Out |

## 3.4 AI / Character Age / Skeleton

| Control | Surface | Help id | Status |
| --- | --- | --- | --- |
| Character Age | Meshy + Tripo when Category = Character | `meshy.characterAge` / `tripo.characterAge` | Pass — Results preview scales so eyes hit Measuring rig marks |
| Height (m) | Meshy + Tripo Character controls / Results | Age / Height controls | Pass — typed Height wins until Age, Category, or Preset changes; Settings eye overrides shared with marks |
| Skeleton spec | Tripo Results + Mode | `tripo.autoRig.spec` | Pass — documents Mixamo preference + preview remap |
| Material maps strip | Meshy/Tripo/Characters/Animation | `meshy.materialMaps` | Pass — collapsed by default |
| Create Character name | Meshy/Tripo Results | `meshy.createCharacter` | Pass — prompts for name |

## 3.5 Help and Encyclopedia coverage

| Topic | Hover help | Encyclopedia term | Status |
| --- | --- | --- | --- |
| Avatars | `workspace.characters` | `characters-workspace` | Pass — floating dockable window |
| Motion Shop | `workspace.animation` | `animation-workspace` | Pass — floating dockable window |
| Animation Editor | `animation.editorPane` | `animation-editor` | Pass — Blend / Speed are scrub fields |
| Preview IK | `animation.plantFeet` / strength / hands / lookAt (+ characters) | `preview-ik` | Pass — horizontal sliders; inspector only |
| Lensflare Editor | `workspace.lensflare` + element / identity ids | `lensflare-asset`, `lensflare-spread` | Pass — Smooth / Spread / Size / Distance / Opacity / Falloff scrub |
| Number fields (scrub) | (control tips) | `number-fields` | Pass — parameters scrub; view controls stay sliders |
| Show Weights / Wireframe | `characters.showWeights` / `showWireframe` | `show-weights` | Pass |
| Measuring rig | `measuringRig.toggle` | `measuring-rig` | Pass |
| Skeleton / Mixamo | `tripo.autoRig.spec` / target rig | `skeleton-spec` | Pass |
| Material maps | `meshy.materialMaps` | `material-maps-strip` | Pass |
| Surface Selection | `toolbar.surface` | `surface` | Pass — fill tint on hit faces; Shift+click multi-select + RMB apply-to-all (Ctrl = orbit); World Solid floors/ceilings group, walls per panel; Selected Surface in Details |
| Subtract fill Opacity / Icons | `toolbar.subtractOpacity`, `toolbar.lightIconSize` | `subtract-brush` / `number-fields` | Pass — Edit → Settings → Viewport scrub fields (2026-12-22); pane Show owns visibility |
| Selection opacity (Settings) | (Settings Viewport row) | `number-fields` | Pass — horizontal scrub percent (2026-12-14) |
| Surface material | `details.surface.material` | `face-material` | Pass — Reflection gated on face override |
| Reflection (Env Map Intensity / roughness / metalness) | `materials.reflective` (+ roughness / metalness / env intensity) | `material` | Pass — the material no longer allocates planar reflections; those come from Planar Reflector actors; Selected Surface vs Material Editor |
| SSR / Reflection Probe | `world.postProcessing.ssr` / `toolbar.reflectionProbe` | (Material / Environmental objects) | Pass |
| Building set / scale | Metrics… | `building-set`, `character-scale` | Pass |
| Whiteboard | `workspace.canvas` + `canvas.*` | `whiteboard`, `whiteboard-ai-node` | Pass (2026-12-15) — AI node For/API/Mode/3D/Generate/Sheet/Save meshes/Wizard; meshThumb not AI refs |

## 3.6 Naming and chrome rules

| Rule | Status | Notes |
| --- | --- | --- |
| No hover help on panels / docks / tabs / Collapsible wrappers | Pass | Control-level only; Collapsible dropdown headers such as Character and Controller show hover help; Animation Editor help is on title + buttons |
| Tool display name Grid Works in chrome (logo, tab title) and living-manual names | Pass | `TOOL_DISPLAY_NAME`, `TOOL_LOGO_URL`; manual PDF `reference/Grid-Works-Editor-Manual.pdf` |
| Estimate → approve before paid generate | Pass | OpenArt / Meshy / Tripo / ElevenLabs |
| Local AI / AI Authoring (shared panel; Generate click; no OK dialog) | Pass (2026-12-14) | Settings Local AI + hover `aiAuthoring.*` / encyclopedia `local-ai`; Particles Random generate separate offline strip |
| Find References and delete warnings on every asset kind | Pass (2026-12-13) | Content Browser, Avatars, and Motion Shop share one menu item and one confirm; references are derived from disk, not stored (`ACCEPTANCE_ASSET_DEPENDENCIES.md`). Not yet on Project Art, Skybox/Lensflare Editor library lists or ragdoll presets. |
| Engine-neutral saved clips / characters | Pass | No Three.js class names in JSON |
| Standalone player without editor | Pass | `player.html` |
| Placeholder workspaces not claimed as live in hover help | Pass | Hover content avoids “visual scripting” as a working feature |

## 3.7 Open gaps (not Fail for this PDF)

| Gap | Severity | Where tracked |
| --- | --- | --- |
| Keyframe / track timeline in Motion Shop | Expected (v0) | `ACCEPTANCE_ANIMATION_V0.md` |
| Avatars mesh / anim / ragdoll in Play beyond static bind | Open | Architecture audits; designer: runtime animation not started |
| VS / Dialogue / UI Editor | Placeholders | `MISSION.md` / `ROADMAP.md`. World Map is not a tab; it will be created in the UI Editor. |
| Level Editor final designer acceptance checklist | Open | `MISSION.md` workspace 1 |
| Editor four-pane ≥30 FPS (Integrated clean load ~60 FPS) | Closed 2026-12-11 | `TECHNICAL_STATUS.md` F3; Mission still targets 60 FPS single-pane as the formal perf goal |
| Browser-captured Avatars / Motion Shop shots are narrower than Level Editor acceptance PNGs | Partial | Re-capture full-width when needed |

## 3.8 Audit summary

| Area | Result |
| --- | --- |
| Live workspace inventory | Pass (placeholders marked Partial) |
| Overlay bar matrix | Pass |
| Animation Editor help wiring | Pass |
| Encyclopedia terms for new features | Pass |
| Paid-generation gate | Pass |
| PDF source/export process documented | Pass (see `INDEX.md`) |
