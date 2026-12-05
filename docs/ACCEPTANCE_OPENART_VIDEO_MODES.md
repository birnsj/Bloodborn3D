# Acceptance — OpenArt video + shot modes (AI Assets)

**Status:** Implemented (2026-12-04). Manual CLI verify required for paid video generate.

## Goal

Surface unused OpenArt catalog modes in AI Assets Generation Settings, fully wire **text2video** / **image2video** through `openart generate video`, and import finished clips to Content Browser **`Videos/`**.

## Done when

- [x] Mode dropdown lists catalog modes including text2video, image2video, element2video, preview-shot-plan, generate-shot-video (when models expose them).
- [x] Model list filters to models supporting the selected mode.
- [x] `generate video` argv + session estimate → approve → async submit for text2video / image2video; image2video requires reference staging path.
- [x] Element / shot-plan modes: Estimate via `model cost`; Generate blocked with `MODE_NOT_CLI_SUBMITTABLE` (CLI 0.1.1 cannot select those modes).
- [x] Result Preview plays video; **Import to Videos** registers `ASSET_KINDS.video` under `Videos/`.
- [x] Unit tests for video argv, non-submittable gate, Videos folder mapping, UI wiring.
- [ ] **Manual:** text2video → preview → Import to Videos; image2video once; element/shot Estimate + Generate disabled message.

## Out of scope

Inventing CLI flags for element2video / shot-plan; in-level video actors; local video trim tools.
