# Acceptance — Tripo Studio MCP (Mode parity)

**Date:** 2026-12-09  
**Scope:** Separate AI Assets provider beside CLI Tripo. Studio subscription credits via official Tripo Studio MCP (`https://msapi.tripo3d.ai/mcp`), not API credits. Full Mode list (generation + processing + animation) mapped to MCP tools.

## Locked decisions

- Keep **Tripo** (CLI / API) and **Tripo Studio** (MCP) as separate providers.
- Mode dropdown mirrors CLI Tripo groups; each mode calls the matching Studio MCP tool (see mapping below).
- Quality **Preset** (Age-style) for Object/Character on mesh generation modes only. No Stylized.
- Dependency: `@modelcontextprotocol/sdk` (approved).
- No live subscription balance (MCP has no balance tool) — Membership page.
- Authorize must request `offline_access` (refresh). Tripo PRM lists only asset/task
  scopes; BloodBound merges offline scopes onto the authorize URL so sessions do not
  die every ~15 minutes. Callback Host matches the editor (`localhost` / `127.0.0.1`).

## Mode → MCP tool

| Mode | Tool |
| --- | --- |
| Text to 3D | `tripo_text_to_model` |
| Image to 3D | `tripo_image_to_model` |
| Multiview to 3D | `tripo_multiview_to_model` |
| Image to multiview | `tripo_generate_multiview_images` |
| Texture model | `tripo_texture_model` |
| Convert / export | `tripo_export_model` |
| Segment mesh | `tripo_segment_model` |
| Complete mesh | `tripo_complete_model` |
| Retopology | `tripo_remesh_model` |
| Smart UV | `tripo_uv_unwrap` |
| Auto rig | `tripo_rig_model` |
| Retarget animation | `tripo_retarget_model` |

**Omitted (no MCP counterpart):** Text to image, Image to image, Edit multiview, Rig check, Smart segment (use Segment + granularity).

## Pass criteria

| Check | Expected |
| --- | --- |
| Providers nav | **Tripo Studio** listed under 3D Generation next to Tripo |
| Log in | OAuth with PKCE + fresh `state`; callback signals editor; panel polls until connected |
| Mode list | Generation / Processing / Animation groups as above |
| Category / Preset | On mesh generate modes; Object Medium / Character High defaults |
| Estimate | Reference Studio quote (mesh generate includes ~5 export follow-on); null → “not listed” |
| Generate | `confirmSpend`; mode dispatch; mesh modes export GLB to `.tripo-mcp-staging/` |
| Results | Preview + Import; **Auto-rig…** (Mixamo default) against `modelId` |
| Localhost | `/api/tripo-mcp` refuses non-local hosts (oauth-callback loopback-only) |
| CLI Tripo | Unchanged |

## Manual verify (designer)

1. AI Assets → **Tripo Studio** → Log in… → authorize → panel Connected.
2. Mode Text/Image to 3D + Preset → Estimate → Generate → Import.
3. Switch Mode to Auto rig (or Results **Auto-rig…**) on the succeeded model.
4. Confirm CLI **Tripo** still works independently.

Paid Studio runs are **not** CI-covered; unit tests cover modes, tool args, credits, validation, estimate gate.
