# 3D API first-open goblin seeds

When a mesh provider’s staging folder has no generate yet, Connect copies the
matching tracked goblin into ignored staging so AI Assets shows a Result
(0 credits). After you generate, recover prefers that job instead. **Discard
Result** points `latest.json` back at the seed and restores the goblin in
Results (older generates stay on disk). Source image: Project Art
`Characters/DEMON MINIONS-1.jpeg`.

| File | Provider | Installed as |
|------|----------|----------------|
| `meshy-goblin.glb` (+ `.png` thumb) | Meshy | `.meshy-staging/models/meshy-seed.glb` |
| `tripo-goblin.glb` (+ preview png) | Tripo CLI | `.tripo-staging/tripo-seed/tripo-out/model.glb` |
| `tripo-studio-goblin.glb` | Tripo Studio | `.tripo-mcp-staging/jobs/tripo-mcp-seed.glb` |

Fixtures are omitted from the player `dist/` copy. Do not also put these GLBs under
Project Content — that would duplicate ~35 MB in the shipped player.
