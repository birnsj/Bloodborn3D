# 3D API first-open goblin seeds

When a mesh provider’s staging folder has no recoverable job, Connect copies the
matching tracked goblin into ignored staging so AI Assets shows a Result on first
open (0 credits). Source image: Project Art `Characters/DEMON MINIONS-1.jpeg`.

| File | Provider | Installed as |
|------|----------|----------------|
| `meshy-goblin.glb` (+ `.png` thumb) | Meshy | `.meshy-staging/models/meshy-seed.glb` |
| `tripo-goblin.glb` (+ preview png) | Tripo CLI | `.tripo-staging/tripo-seed/tripo-out/model.glb` |
| `tripo-studio-goblin.glb` | Tripo Studio | `.tripo-mcp-staging/jobs/tripo-mcp-seed.glb` |

Fixtures are omitted from the player `dist/` copy. Do not also put these GLBs under
Project Content — that would duplicate ~35 MB in the shipped player.
