# Acceptance — Prefab Health

Date: 2026-12-31

Health is a Prefab Editor section. It is not a new gameplay category.

## Authoring

1. Open any prefab. The **Health** section is present. **Add Health** and **Remove Health** are gone.
2. **Enabled** sits inside the section, with one **Health** field. Invulnerable, Regeneration Enabled, Regeneration Rate, and Regeneration Delay stay.
3. A prefab that never had Health shows Enabled off and Health 0. Turning Enabled off keeps the other values.
4. A child can override Enabled even when the parent has no Health. Reset restores the parent value.
5. Enabled, Health, and the other Health fields record one Prefab Editor undo operation per committed edit. Undo restores the previous Health draft. Returning to the saved values clears dirty status.

## Migration

Old `maximumHealth` / `startingHealth` loads as one Health value taken from Maximum Health. Shipped Player and Engine Enemy are Enabled, Health 100. Project Enemy overrides Health to 50.

## Play

1. Open `combat-test-room` and press Play. Both Enemy instances start at Health 50 and approach the player.
2. One Pistol shot leaves the hit instance alive at 25. The second shot ragdolls that instance. The other instance stays at 50.
3. **Reset NPCs** restores both.
4. Disabled Health, and Enabled Health 0, ignore the shot. The NPC stays standing.
5. `ragdoll-test-room` loose NPCs still ragdoll on the first hit.

## Standalone player

`player.html?level=combat-test-room` uses the same Health 50, damage 25, death, and Reset NPCs sequence.

Browser-checked 2026-12-31 on `combat-test-room`: Play and `player.html` started both Enemies at Health 50 and Player at 100. One Pistol hit left the struck Enemy at 25 while the other stayed at 50. A second hit ragdolled that instance. Reset NPCs restored both to 50.
