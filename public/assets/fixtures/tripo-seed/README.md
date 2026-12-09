# Tripo first-open character seed

When `.tripo-staging` has no recoverable job, `recoverLatestTripoJob` copies the
tracked Mixamo-rigged Tripo character into staging so AI Assets → Tripo shows a
Result on first open (no API spend).

**Source mesh (git-tracked):**  
`public/assets/Project Content/Meshes/AI Assets/Tripo Model/mesh_ea991b1482f2.glb`

**Character library entry:** `char_5ac71e36467f` (“Tripo Model”)

Do not put large GLBs under this folder — that would duplicate the Project Content
asset. Staging copies live only under ignored `.tripo-staging/tripo-seed/`.
