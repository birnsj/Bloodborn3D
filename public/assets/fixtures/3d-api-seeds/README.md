# 3D API first-open goblin seeds

Connect always installs the matching tracked goblin into ignored staging as the
default AI Assets Result (0 credits). Older succeeded staging jobs are ignored so
leftover generates do not replace it; an in-session Generate stays on screen until
you leave. Source image: Project Art `Characters/DEMON MINIONS-1.jpeg`.

| File | Provider | Installed as |
|------|----------|----------------|
| `meshy-goblin.glb` (+ `.png` thumb) | Meshy | `.meshy-staging/models/meshy-seed.glb` |
| `tripo-goblin.glb` (+ preview png) | Tripo CLI | `.tripo-staging/tripo-seed/tripo-out/model.glb` |
| `tripo-studio-goblin.glb` | Tripo Studio | `.tripo-mcp-staging/jobs/tripo-mcp-seed.glb` |

Fixtures are omitted from the player `dist/` copy. Do not also put these GLBs under
Project Content — that would duplicate ~35 MB in the shipped player.
