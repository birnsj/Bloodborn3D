# Tripo Results character seed

When `.tripo-staging` has no generate yet, `recoverLatestTripoJob` copies the
tracked goblin into staging so AI Assets → Tripo shows a Result (no API spend).
After a generate, recover prefers that job.

**Source mesh (git-tracked):**  
`public/assets/fixtures/3d-api-seeds/tripo-goblin.glb`

Meshy and Tripo Studio use the sibling goblin files in that folder. Staging
copies live only under ignored `.tripo-staging/tripo-seed/`.
