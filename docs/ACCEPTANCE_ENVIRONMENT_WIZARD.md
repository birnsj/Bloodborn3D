# Acceptance — AI Assets Wizards (Environment / Prop / Character)

**Date:** 2026-12-14  
**Scope:** AI Assets guided wizards. All image + mesh providers. **No auto-spend** (step Estimate / Generate only).

## Designer decisions

| # | Choice |
| --- | --- |
| Mode | AI Assets **Wizards** nav |
| Subjects | Room / Location (full environment), **Prop**, **Character** |
| Output | Concept → 3D → assemble (Level or Characters) |
| Providers | OpenArt (concept) · Meshy / Tripo / Tripo Studio (mesh) |
| Spend | **No** chain spend — each paid step uses that provider’s Estimate / approve gate |

## Shared steps

1. **Brief** — name (+ Interior/Outdoor for rooms), description  
2. **Concept** — seed OpenArt with the kind’s template (Environment Concept / Prop / Character)  
3. **3D mesh** — seed chosen mesh provider (user attaches concept image when required)  
4. **Assemble** — Room/Prop → Level; Character → Avatars floating window (no AI spend)

## Non-goals (this slice)

- Automatic paid generate for the whole chain  
- Auto-building subtractive CSG from a concept image  
- Auto-rig inside the Character wizard (still a separate Estimate / Generate)  
- Sound / video in these wizards  

## Verification

| Check | Result |
| --- | --- |
| Unit `environmentWizard` | Prompt compose + seed OpenArt / Meshy; Prop / Character registered |
| Help ids | `ai.wizard.environment` / `prop` / `character` + shared seed / assemble |
| Manual | AI Assets → Wizards → Prop or Character → Brief → Seed OpenArt → Estimate (not from wizard) |
| Whiteboard handoff | AI node **Wizard** → matching Room / Prop / Character brief + linked images (`canvasPromptWizard`) |
