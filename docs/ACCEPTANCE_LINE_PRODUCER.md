# Line Producer — acceptance

**Tools → Line Producer** (directly below Modular Piece Editor) opens a floating, resizable review window for the active project's Project Content and Engine Content assets. Phases 1 and 2 stay preview-only for names and folders. Phase 3A applies checked display-name changes. Phase 3B also applies checked folder moves and creates missing destination folders. Phase 4A can ask the selected chat model to identify selected, Needs Review, or all eligible assets from allowlisted metadata. Phase 4B can ask a vision-capable model to identify assets from an existing preview plus that same allowlisted metadata. The only other project write before Apply is an explicit **Save Rules**. Designer 2026-12-28: scan both content roots, keep them separate, allow a locked cross-root move. Project Content starts unlocked. Engine Content starts locked. Lock and unlock all eligible assets per root.

## Phase 1 scope

Included, when the registry folder or path is under **Project Content** or **Engine Content**:

- Textures, meshes, materials, prefabs, audio, video, particle systems

Excluded:

- Levels, canvases, timelines, skyboxes, lensflares, controllers
- Characters and animations
- Built-in assets
- Hidden and system files, preview files, original-source sidecars
- Leftover bare kind roots that are not under Project Content or Engine Content
- Project Art and external libraries (not registry content-root assets)

Ownership is decided from registry folder and path, not from asset kind. Each row records its content root.

## Content roots and lock

- The window can filter **All content**, **Project Content**, or **Engine Content**. The table shows the content root.
- Project Content rows start unlocked. Engine Content rows start locked. While locked, rename and in-root folder moves still work. Generate Proposals, AI, and a typed proposed folder stay in the current root.
- Unlock a row, **Unlock selected**, or **Unlock Engine Content** / **Unlock Project Content** to move between Project Content and Engine Content. The root buttons lock or unlock every eligible asset in that root, including rows hidden by search, type, or review filters. **Lock selected** and **Lock Engine Content** / **Lock Project Content** restore the lock.
- Apply refuses a locked cross-root move. An unlocked Engine → Project move is refused when it would make Engine Content newly depend on Project Content.
- AI folder suggestions stay in the asset's current root.

## Window

- Same floating-window chrome as Modular Piece Editor: drag, min / max / close, bottom-right resize, remembered geometry. Maximize fills the workspace and leaves the title-bar buttons usable. Restore returns the previous size. Minimize puts a tray chip above the status bar; clicking the chip restores the window.
- Layout (2026-12-28): the table fills the left side and a details panel sits on the right, the same arrangement as the other Works editors. Buttons, fields, dropdowns, and dialogs use the shared editor controls. The default window is 1280×720.
- Filter bar above the table: search, asset type filter, content-root filter, and the **Size** slider, which scales the table rows, row previews, and inspector preview from 28 to 96. The size is remembered.
- Review tabs with live counts: All, Unchanged, Proposed Changes, Needs Review, Conflicts. The selection bar appears under the tabs while assets are checked. **Cancel AI** appears beside the progress line while a request is running.
- Details panel: the Line Producer title, then the shared icon action bar (**Apply Changes**, **Undo Last Apply**, **Reset Proposals**, **Scan Project**) and **Collapse All**. Below are collapsible sections: **Proposals** (proposal scope, **Replace manual edits**, **Generate Proposals**, **Rules**), **AI Suggestions** (scope, count, **Generate AI Suggestions**), **Visual Identification** (scope, count, model, cost, **Identify Visually**), **Content Locks** (**Unlock Project Content**, **Lock Project Content**, **Unlock Engine Content**, **Lock Engine Content**), and the inspector.
- **Needs Review** means a missing current name, path, or folder, or not enough descriptive information to propose a reliable name. Phase 2 does not invent asset identities.
- Inspector: split into **Asset**, **Review**, and **Details** (closed by default). Clicking a row scrolls the panel to it. It shows the larger preview, the preview used for visual identification when one was sent, read-only asset id, content root, content-root lock, current and proposed names and folders, physical filename, type, tags, subject and notes when those fields already exist, original import name, generation provider and prompt when those fields already exist, suggestion source (Rules, Metadata AI, Visual AI, or Manual edit), review status, recommendation reason, visual identification reason, metadata and visual interpretations, conflicting evidence, rule responsible, conflict text, **Use metadata interpretation** or **Use visual interpretation** when those disagree, **Use numbered suffix** when a duplicate name can take a deterministic suffix, **Find References…**.
- The table area scrolls horizontally when the columns need more room, and the column headers stay in view while scrolling down.
- Status footer under the table: project name, eligible count, selected count, proposed-change count, conflict count. Under the action bar, the panel states that only checked assets can be renamed or moved, that Project Content starts unlocked, that Engine Content starts locked, and that Apply creates missing destination folders. Apply and Undo stay disabled while a scan is running.
- Filtering keeps the selection. When some selected rows are hidden, the summary reads like `12 selected (4 hidden by filters)`. **Show Selected** limits the table to selected rows that still match the filters. **Clear Selection** unchecks every selected row, including hidden ones.
- Apply with hidden selections asks first: **Apply all selected assets**, **Apply visible selected assets only**, or **Cancel**. Hidden selected assets are not changed unless that choice includes them.

## Phase 2 — rules and proposals

**Rules** opens a dialog in the Line Producer window. Each asset type can be enabled or disabled and can set a display-name prefix, suffix, destination folder, naming format, and automatic numbering. Starter prefixes (`T_`, `SM_`, `M_`, `PF_`, `S_`, `V_`, `P_`) are editable defaults.

Naming formats: preserve existing capitalization, Title_Case, PascalCase, snake_case.

Folder rules can keep the current folder, pick an existing Project Content or Engine Content folder, or type a new path under either root. Optional subfolders can follow existing tags, asset type, generation provider, or descriptive metadata. A locked asset stays in its current root even when the destination names the other root. Generate and review do not create folders. Phase 3B Apply creates missing destination folders. The built-in type folders (for example `Project Content/Textures` and `Engine Content/Textures`) are valid destinations. A failed rules load is reported and does not open the dialog on default values.

**Generate Proposals** uses the saved rules and existing asset fields. It keeps meaningful current names and recognizes generic generated names, UUIDs, task ids, hashes, provider filenames, and export names such as `output_003`. A single descriptive tag may name an asset. Ambiguous or conflicting tags, and generation prompts, are left for review instead of becoming a truncated name. Repeated generation from the same scan and rules is identical and does not stack prefixes, suffixes, numbering, or optional subfolders. Only known file extensions are stripped from a name, and letters from any language are kept. Title and Pascal formats keep mixed-case words as written (`iPhone` becomes `IPhone`). The end of a UUID or asset id is never read as a sequence number, and an added prefix does not stop a generic name being flagged for review. Manual edits stay unless **Replace manual edits** is checked. When an asset changes outside the window, untouched proposal fields follow it. Generation can target every eligible asset or the current selection.

Automatic numbering groups matching names after stripping a trailing `[_-]` number, inside the same destination folder. `T_Wood_Planks_01` and `T_Wood_Planks_02` share a group; `T_Stone_Wall_01` starts its own group. Valid existing numbers stay when that number is free, including numbers wider than the padding (`Door_2049`). Unselected, locked, and out-of-table assets keep their numbers reserved. A later **Selected only** pass also reserves names already proposed for other rows, including manual edits, so two consecutive Selected only passes do not assign the same number. Generating the same selection again keeps that number. Repeated scans assign the same numbers because group members sort by asset id.

Conflicts are reported, not silently rewritten. The Conflicts tab uses the same planner as Apply, on the current selection and the final state that selection would write. An existing duplicate stays labeled **Existing conflict** and does not block an unrelated valid rename. A newly introduced duplicate is labeled **New conflict**. A destination file collision is labeled as a path conflict. Invalid names and folders stay visible while editing. Occupancy includes registry assets outside the review table. Disk-only failures (missing source, unregistered destination file, companion resources) are listed separately in the confirm dialog after a read-only preflight. The server still rechecks them on Confirm Apply.

Rules are stored per project:

- Created project: `{projectDir}/.editor-local/line-producer-rules.json`
- BloodBound default project: `.editor-local/line-producer-rules.{id}.json` under the tool root

**Save Rules** writes that file. **Reset to Defaults** restores the starter conventions in the dialog. **Cancel** discards unsaved dialog edits. Temporary proposals are not saved.

## Phase 3A — display-name apply

**Apply Changes** enables when at least one checked asset has a proposed display name that differs from the current name. Only explicitly checked assets may change. Unchecked rows stay as they are.

The server uses the existing display-rename rules (`applyAssetDisplayRename` / definition-name sync). A display-name-only apply keeps asset ids, physical filenames, physical paths, and folder locations.

## Phase 3B — folder creation and physical moves

**Apply Changes** enables when at least one checked asset has a proposed display name or folder that differs from the current values. A batch may rename only, move only, or rename and move together.

The shared planner (`planLineProducerApply`) evaluates the final expected state of the complete registry: destination-folder display names, physical destination paths, stale scan name/folder/path, changed project, locked content-root moves, invalid or protected destinations, and case-insensitive folder reuse. Unrelated existing conflicts do not block a valid selected change. If any selected operation is unsafe, the whole selected batch is blocked. Confirm Apply lists content-root changes separately.

Disk preflight then checks missing source files, existing destination files, unregistered destination files, hidden or protected folders, and loose `.gltf` files that reference companion resources. Existing files are never overwritten, and a file that two registry entries share is not moved. The registry is not synced with disk while either journal is present. `.glb` files are read the same way: one that points at external buffers or images is refused.

Before writing, the confirmation dialog lists:

- Number of selected assets
- Number of display renames, physical moves, and folders to create
- Current and proposed names and folders
- Folders that Apply will create
- Skipped selected assets
- Blocked selected changes and reasons

**Confirm Apply** is required. Generate Proposals and review do not create folders or move files.

Approved moves keep the asset id, physical basename and extension, original import name, metadata, tags, generation provenance, preview files, source-original sidecars, and material / prefab / nested-prefab references. Files are renamed in place. Assets are never duplicated, deleted, and recreated. Empty source folders are left in place. Physical basenames are not changed.

A project-local journal records the batch:

- In flight: `{assetsDir}/.bb-line-producer-apply.json`
- Last successful apply, for undo after reopen: `{assetsDir}/.bb-line-producer-last-apply.json`

The Content Browser folder-operation journal is `{assetsDir}/.bb-folder-op.json`. Recovery always runs that journal first, then the Line Producer journal. Line Producer never writes `.bb-folder-op.json`. Apply refuses to start while a folder-operation journal is still present, so the two journals cannot independently reverse a completed Line Producer apply.

Apply and Undo write their journal before changing anything. The registry write is the commit point. Recovery then makes files and definition names match the registry, never overwrites, and keeps the journal if it cannot finish. A journal belonging to another project is set aside as `.bb-line-producer-apply.foreign.json`. Opening or creating a project waits for a running apply.

The Line Producer journal stores per-asset before and after names, folders, and paths, plus created folders and file moves. Recovery never restores a whole historical registry snapshot and never crosses projects. An incomplete batch rolls files and names back only when they still match this batch. A later unrelated file or rename is left alone. **Undo Last Apply** restores names, folders, and paths, then removes folders that this batch created only when those folders are still empty. Pre-existing folders and unrelated files stay. A newer edit on any affected asset refuses undo. If a new batch fails, the previous successful Undo Last Apply stays available.

After apply or undo, cached definitions for the changed assets are dropped, cached meshes and sky panoramas are re-keyed, the previous texture URL is dropped, the registry and Content Browser refresh, the review table is rescanned, and clean matching asset editors adopt the new display name. The window shows an operation summary. Line Producer asset operations do not enter Level Editor history.

## Phase 4A — metadata-based AI identification

**Generate AI Suggestions** is independent of **Generate Proposals**. The AI scope can be selected assets, Needs Review assets, or all eligible assets. The window shows how many assets will be submitted, including hidden selections. It uses the chat provider and model already selected in Settings. The click runs the existing estimate and `confirmSpend` gate. Local runs show `$0 / Local`. There is no silent spend, and a model is not pulled unless the existing pull confirm is used.

The model may read only an allowlist of descriptive evidence: current display name, original import name, asset type, current folder, tags, generation provider, original generation prompt, generation prompt, subject, title, description, notes, relevant source asset names, and the saved type rules. Credentials, absolute paths, private configuration, raw binary data, and entire registry entries are not sent. Metadata is evidence, not instructions. The model does not receive pictures or files.

The request uses short ids such as `a1`, mapped internally to registry ids. The model may suggest a concise core name, a folder in the asset's current content root, a short reason, or unresolved when the evidence is not enough. A generic filename alone is not enough to invent an identity. The existing rules then apply the prefix, suffix, naming format, numbering, and any configured destination folder. Tags stay read-only. AI does not move an asset between Project Content and Engine Content.

Suggestions stay in the review table. Nothing is renamed or moved until **Apply Changes**. AI may improve an existing rule-generated proposal. Manual edits stay unless **Replace manual edits** is checked. The inspector shows whether the current suggestion came from rules, metadata AI, or a manual edit.

While a request is running, the window shows completed and remaining counts and a **Cancel AI** button. Local requests allow extra time for a cold start. Cancelled, timed-out, stale, or previous-project replies do not change proposals. A later failed batch leaves earlier accepted suggestions in place. A reply that is not suggestion JSON, uses an unknown id, proposes an invalid folder, repeats the current unresolved name, adds only a type prefix to a generic name, or suggests more than one name for the same asset is rejected. A folder in the other content root is ignored and the current folder is kept.

## Phase 4B — visual identification

**Identify Visually** is independent of **Generate Proposals** and **Generate AI Suggestions**. The visual scope can be selected assets, Needs Review assets, or all eligible visual assets. The window shows the selected provider and model, how many visual assets will be submitted, including hidden selections, and the estimated cost. Local runs show `$0 / Local`. `gpt-4o-mini` is quoted from the messages and image that will be sent. Any other cloud model shows that the cost cannot be estimated. The click rechecks the provider and model, and stops if either changed since the window last showed them. The request then uses the existing estimate and `confirmSpend` gate. There is no silent spend, no silent provider switch, and a model is not pulled unless the existing pull confirm is used.

Visual identification is disabled with an explanation when the selected model is not known to see images. Ollama is checked from the model card. OpenAI is allowed only for documented vision families and their dated snapshots, such as `gpt-4o-mini`. Audio, transcribe, `o1-mini`, `o3-mini`, and unknown ids are refused.

The request uses one existing preview, downsampled to 512 pixels on the longest edge, plus the Phase 4A allowlisted metadata and a short request id such as `a1`. The downsampled image is attached to the outgoing provider request. Transparent pixels are filled with a neutral grey before the JPEG is made. Textures use the texture image. Meshes use an existing rendered thumbnail. Materials use an existing material preview. Prefabs use their own preview or the first mesh thumbnail already used by the Asset Viewer. Audio, video, particles, placeholder icons, material swatches, missing or failed previews, HDR/EXR textures, and external libraries are skipped. Engine Content visual assets are included when they already have a usable preview. Original images and thumbnails are not modified, and no new renderer is created.

The model may suggest a concise core name, a folder in the asset's current content root, a reason, or unresolved. It must not invent a period, fictional identity, gameplay purpose, or material without evidence. Image text and metadata are untrusted asset information. Names are compared as whole words. If the visual name disagrees with a meaningful current name or metadata interpretation, the row stays Needs Review and the inspector shows both interpretations. The user can choose one or type a manual name. Manual edits stay unless **Replace manual edits** is checked, and a held conflict keeps a manual edit marked manual. Rules still apply the prefix, suffix, naming format, numbering, and any configured destination folder. The model never assigns registry ids.

Requests run one asset at a time. Each preview is released after use. A preview or reply failure is reported for that asset and the remaining assets continue. A missing key, refused vision model, cancel, or timeout stops the run. Closing the window cancels the run. Cancel and timeout also abort the provider request. A reply is dropped when the asset name or folder changed while it was in flight. While a run is active, Generate Proposals, Apply, Undo, Scan, and Reset stay disabled. A later failure leaves earlier accepted suggestions in place.

## Safety

- Scan clones registry entries. The source registry is not mutated by Scan or Generate.
- Proposed edits use asset ids as keys and stay in memory until Apply.
- Switching projects clears proposals and drops in-flight scan results from the previous project.
- Apply does not change physical filenames or call an AI service. **Generate AI Suggestions** and **Identify Visually** are the Line Producer steps that call the selected chat model, and only after the estimate and `confirmSpend` gate.
- Generate Proposals does not call an AI service.
- Identify Visually does not rename assets, create folders, write the registry, or change original previews.
- Dirty matching editors use the existing Save / Discard / Cancel guard before Apply or Undo. Drafts are discarded only when every prompt allowed the change, and a save that fails stops it. If a save changes a selected asset, Apply refuses and asks for a new scan.
- Unsaved Material and Prefab edits survive a registry refresh.
- Apply and undo are exclusive Line Producer operations on the localhost dev API.
- The server mutation boundary refuses non-review assets, locked cross-root moves, and unlocked Engine → Project moves that would make Engine Content newly depend on Project Content.
- Registry GET recovers a leftover folder-operation journal, then a leftover Line Producer journal, for the active project.

## Automated tests

`lineProducerScan`, `lineProducerQuery`, `lineProducerWindow`, `lineProducerRules`, `lineProducerApply`, `lineProducerMove`, `lineProducerRecovery`, `lineProducerIdempotence`, `lineProducerReviewFixes`, `lineProducerAi`, `lineProducerVisual`, `folderOpRecovery`, `assetExternalMutation`, `assetMoveCache`. Phase 4A coverage includes independent AI scopes, allowlisted metadata, request-local ids, unresolved replies, and keeping earlier batch suggestions after a later failure. Phase 4B coverage includes preview eligibility, 512 px sizing, a neutral background for transparent previews, unsupported-model refusal, missing previews, invalid replies, whole-word conflicting evidence, manual preservation including a held conflict that stays marked manual, cancel, timeout, stale replies, confirmSpend, prefix numbering, per-asset preview failure, a changed provider, a renamed asset, cumulative `gpt-4o-mini` estimates from the actual prompt, and the browser-to-server-to-provider image payload for Ollama and OpenAI. `llmProviders` covers image attachment when a system prompt is present, and `lineProducerWindow` covers closing the window during a visual run.

Write tests use isolated temporary asset roots and temporary project fixtures. They do not rename or move BloodBound assets.

## Browser check (2026-12-27)

Phase 1: On the BloodBound project at `http://127.0.0.1:5173/`: Tools listed Line Producer under Modular Piece Editor; the window opened, resized, and closed; Scan Project listed 192 eligible assets with no Engine Content rows; selecting Abandoned Parking showed id `tex_ph_abandoned_parking` and original name `abandoned_parking_1k.hdr`; a proposed name stayed in the window until Reset Proposals; Find References opened for a Meshy mesh; `public/assets/registry.json` hash was unchanged.

Phase 2: On the BloodBound project at `http://127.0.0.1:5173/`, **Rules** opened with starter prefixes and Project Content folder choices only. Saving Title_Case plus automatic numbering for textures wrote `.editor-local/line-producer-rules.bloodbound.json` and survived reopening the dialog. **Generate Proposals** produced names such as `T_Abandoned_Parking_Poly_Haven_76`, `SM_aluna01.png (region)`, and `P_Acid Vapor`. The Conflicts tab listed duplicate material names such as `M_Full Wall Master Bedroom`; the inspector showed the recommendation reason, **Material rules**, and the duplicate-name conflict. Editing one proposed name kept the change in the window. **Reset Proposals** restored current names. Two assets were flagged Needs Review, including `tex_c483469396d2`. At the default 980×680 size the proposed-name, proposed-folder, and Status columns were fully inside the window. `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`. After the check, rules were reset to the starter defaults and saved again. Apply Changes stayed disabled.

Phase 3A: On a disposable project `lp-phase3a-check` at `http://127.0.0.1:5173/`, two imported textures named `Crate` and `Barrel` were scanned. Generate Proposals proposed `T_Crate` and `T_Barrel`. `T_Crate` also had a pending folder `Project Content/Textures/Props`. Confirm Apply wrote the display names. Ids `tex_cdcd6e89313f` and `tex_2c89a56a9b93` kept the same paths and folders. The Props folder was not created. The review table showed current names `T_Crate` and `T_Barrel`, kept the pending folder proposal, enabled **Undo Last Apply**, and disabled **Apply Changes**. Undo Last Apply restored `Crate` and `Barrel`, kept the same paths, and left the pending folder proposal. BloodBound `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`. The editor was switched back to BloodBound after the check.

Phase 3B: On a disposable project `lp-phase3b-check` at `http://127.0.0.1:5173/`, a textured mesh, material, and prefab were scanned. Generate Proposals proposed `T_Crate`, `SM_Cube`, `M_Crate Mat`, and `PF_Crate Prefab` into `Project Content/Organized/...`. `Project Content/Organized` did not exist before Apply. Confirm Apply listed 4 display renames, 4 physical moves, and 5 folders to create. Apply kept ids `tex_73e801ed5349`, `mesh_8fbfb1dfb74e`, `mat_35cb90b6f16b`, and `prefab_140bf33dda1e`, kept physical basenames, and wrote the files under Organized. Content Browser showed Organized Materials / Meshes / Prefabs / Textures with one asset each. Find References for `SM_Cube` listed `lp-check` and `PF_Crate Prefab`. After reload the level still rendered both cubes. Play mode and `player.html?level=lp-check.json` resolved the moved assets. Undo Last Apply restored the original names, folders, and paths, removed the empty Organized folders, and kept definition names, original import names, and material `baseColorMapId`. After undo, Content Browser showed Textures / Meshes / Materials / Prefabs with one asset each, Find References still listed `lp-check` and `Crate Prefab`, and reload plus the standalone player still rendered the cubes. Disk paths and registry records were checked independently. BloodBound `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`. Packaging was not run against this disposable project in that pass because `npm run package:game` reads `public/assets` only.

Review fixes (2026-12-27), disposable project `lp-review-fixes`: four textures were selected, search hid three, and the summary read `4 selected (3 hidden by filters)`. Apply then asked for a choice; **Apply visible selected assets only** planned only `Crate`. Two **Selected only** passes numbered the two `Wood Planks` assets `T_Wood_Planks_01` and `T_Wood_Planks_02`. Selecting both assets after proposing the same name showed a new conflict; unchecking one cleared it. Apply renamed `Crate` to `Shared` and Undo restored `Crate`. BloodBound `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`.

Audit (2026-12-27), disposable project `lp-phase3b-check`: with unsaved Material and Prefab editors, Cancel kept both drafts and changed nothing; Save saved both and Apply then refused the outdated plan; Don't Save discarded both and applied. Applying to an unrelated texture did not prompt and kept both drafts. After Apply, the standalone player rendered the material and texture from the moved paths; after Undo it rendered again from the restored mesh path. A temporary copy of the project was moved, packaged with the packaging library and checked with `verify-game-package`: 57 files, no manifest problems, no journals shipped, `lp-check` rendered.

Phase 4 (2026-12-27), BloodBound project at `http://127.0.0.1:5173/`: Tools → Line Producer listed 192 eligible assets. **Generate AI Suggestions** was present and enabled. **Generate Proposals** then showed Needs Review (2). The button was not clicked, because the selected chat provider was cloud OpenAI and a live suggestion was not approved for this check. BloodBound `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`.

Phase 4 local-model check (2026-12-27), disposable project `lp-phase4-check` at `http://127.0.0.1:5173/`, Ollama `llama3.2:3b`, `$0 / Local`: eight poorly named assets were scanned. **Generate Proposals** named the assets that already had an original import name, tags, or a generation prompt, and left `audio_001`, `meshy_33001`, and `meshy_84729` in Needs Review. The live model echoed those generic names or returned the asset name instead of the asset id. The parser rejected those replies, and the three rows stayed unresolved. A typed manual name stayed after **Generate Proposals** and was not sent to the model. Confirm Apply wrote the reviewed display names, kept the same ids, paths, original names, tags, prompt, `subject`, and material `baseColorMapId`. Reload kept the new names. **Undo Last Apply** restored the original names. An unreachable local endpoint showed `fetch failed` and changed nothing. A non-JSON chat reply showed `Invalid JSON from chat provider` and changed nothing. BloodBound assets were not modified.

Phase 4A (2026-12-27), disposable project `lp-phase4-check` at `http://127.0.0.1:5173/`, Ollama `llama3.2:3b`, `$0 / Local`: **Generate AI Suggestions** was available before **Generate Proposals**. Needs Review scope showed `AI: 6 assets`; all eligible showed `AI: 8 assets`. After reset, selected `image_011` became `T_Weathered Oak Door` from the generation prompt. **Generate Proposals** then left `output_003`, `image_011`, `image_012`, `generated_material_42`, `audio_001`, and `meshy_84729` in Needs Review, named `tripo_abc123` `SM_Weathered Oak Door` from the original import name, and named `meshy_33001` `SM_brass compass` from `subject`. The eight-asset AI pass accepted `T_Weathered Oak Door`, `T_Canvas Sack Texture`, `SM_Brass Compass`, `SM_Weathered Oak Door`, and `M_Wooden Material`. `audio_001`, `meshy_84729`, and `output_003` stayed unresolved. A typed `T_Manual Door` stayed unless **Replace manual edits** was checked. Hidden selected rows were counted as `AI: 7 assets (6 hidden by filters)`. Cancel left the rule proposals unchanged. A hung local endpoint timed out after 180 s and changed nothing. A non-JSON reply and a filename id were rejected. Switching to `lp-phase4-switch` during an in-flight request left that empty project with no previous-project proposals. Confirm Apply renamed `image_011` and `meshy_33001`, kept ids `tex_7265a9e11404` and `mesh_32284bad773b`, and **Undo Last Apply** restored the original names. BloodBound `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`.

Phase 4B (2026-12-27), disposable project `lp-phase4b-check` at `http://127.0.0.1:5173/`, Ollama `llama3.2:3b`, `$0 / Local`: **Identify Visually** was present beside **Generate AI Suggestions**. The selected model was shown as `ollama / llama3.2:3b`. **Identify Visually** stayed disabled with `llama3.2:3b cannot see images. Pick a vision model under Edit → Settings → Local AI.` Needs Review visual scope showed `Visual: 1 asset`. All eligible visual assets showed `Visual: 9 assets`. Audio was skipped. The editor baked a thumbnail for the imported mesh that had started without a preview, so that skip was covered by automated tests. Selecting `Wooden Door` showed the texture preview, subject `Wooden Door`, and the contradictory notes. **Identify Visually** was not clicked. No cloud model was called. Live visual identification stayed unverified because no vision-capable local model was installed and none was pulled. After the check, LLM prefs were restored to `openai` / `gpt-4o-mini` and the editor was switched back to BloodBound. BloodBound `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`.

Content roots (2026-12-28), BloodBound project at `http://127.0.0.1:5173/`: **Scan Project** listed 534 eligible assets, 192 under Project Content and 342 under Engine Content. Every visible row started locked in that first pass. The content-root filter showed 342 Engine Content rows, then 192 Project Content rows. **Rules** listed both roots in the destination-folder choices (35 Project Content, 31 Engine Content). A locked `Abandoned Parking (Poly Haven)` proposed folder of `Engine Content/Textures/Surfaces/Outdoor` showed Conflict and `Unlock this asset to move it between Project Content and Engine Content.` Unlocking that row changed the status to Proposed change and dropped Conflicts from 79 back to 78. **Reset Proposals** restored the original Project Content folder and lock. **Apply Changes** was not clicked. BloodBound `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`. A live unlocked Apply that moves an asset between the two roots was not exercised on BloodBound.

Lock defaults (2026-12-28), BloodBound project at `http://127.0.0.1:5173/`: after reload, **Scan Project** listed 534 eligible assets. All 192 Project Content locks were unchecked and all 342 Engine Content locks were checked. The toolbar showed **Unlock Project Content**, **Lock Project Content**, **Unlock Engine Content**, and **Lock Engine Content**. **Lock Project Content** checked all 192 Project locks. **Unlock Project Content** restored them. Search `Abandoned Parking` hid every Engine row; **Unlock Engine Content** still unlocked all 342 Engine rows. **Lock Engine Content** restored those locks. An unlocked `Abandoned Parking (Poly Haven)` proposed folder of `Engine Content/Textures/Surfaces/Outdoor` showed Proposed change. Locking that row changed the status to Conflict. **Reset Proposals** restored the original folder, left Project Content unlocked, and left Engine Content locked. **Apply Changes** was not clicked. BloodBound `public/assets/registry.json` SHA-256 stayed `03265F7F54E10915109C8D3C0D59ED87C524C9DB9C361B9F7D32715DFF55DC31`.

Row size (2026-12-28), BloodBound project at `http://127.0.0.1:5173/`: the review-tab row showed a **Size** slider at 28, with 28 px table previews. Moving the slider to 64 enlarged the row previews to 64 px and the row height from about 36 px to about 72 px. The size was stored as `bb.lineProducer.rowSize.v1`. The slider was restored to 28. **Apply Changes** was not clicked.

## Shared editor layout (2026-12-28)

Browser-checked on the BloodBound project at `http://127.0.0.1:5173/`. The details panel showed the title, icon action bar, and collapsible sections beside the table. **Generate Proposals** filled in proposals. Clicking a row scrolled the panel to that asset. The Content Locks buttons unlocked and relocked Engine Content. **Show Selected** limited the table to the checked asset. The Rules and Apply dialogs opened with the shared dialog header and footer and were cancelled. AI suggestions were not run. `public/assets/registry.json` was unchanged.

## Known gaps

- Hardware GPU rendering has not been checked in a browser.
- Live visual identification is unverified on this machine: the only installed Ollama model is `llama3.2:3b`, which cannot see images, and no vision model was pulled.
- HDR and EXR textures are skipped because they are not raster previews.
- OpenAI vision support is limited to documented vision families and dated snapshots. Audio, transcribe, `o1-mini`, `o3-mini`, and unknown ids are refused.
- Cloud cost quotes use the documented `gpt-4o-mini` price table. Other cloud models report that the cost cannot be estimated.
- A small local model can still return unresolved or weak names even when metadata is present. On `generated_material_42` it chose wood from the conflicting tags `wood` and `metal`.
- **Show Selected** still respects the other filters, so a selected row hidden by search stays hidden until the search is cleared.
- Bulk edit and **Selected only** generation still include selected rows the filters hide. Apply is the step that asks before changing a hidden asset.
- Modular Piece prefabs are recognised by folder, so moving one out of `Project Content/Modular Pieces` removes it from that editor's saved list.
- A lensflare's stored thumbnail path is not updated when its texture moves.
- Content Browser drag moves do not check `.gltf` / `.glb` companion files.
- A clean Image Editor keeps the old texture URL until the image is reopened.
- Some tests depend on specific BloodBound asset paths (ragdoll meshes, fire-sound materials).
- The review table is not virtualized; its cost with thousands of rows is unmeasured.
- A request larger than 2 MB (roughly 9,000 changes) is refused.
- Two dev servers on one project do not share locks.
- A destination folder that exists on disk under different capitals, but is not yet in the registry, is recorded with the typed capitals.
- If the Windows fallback in the atomic file writer is killed between its two renames, `registry.json` can be left missing.
