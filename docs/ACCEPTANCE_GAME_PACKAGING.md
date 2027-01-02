# Game packaging acceptance (2026-12-18)

`npm run package:game` turns the production build plus the asset dependency graph into a folder that holds one game and nothing else. `npm run package:verify` runs that folder the way a player would.

**Editor (2027-01-01):** Tools → **Package Game** runs the same production build and packager. Unsaved level or Save All content asks **Save** or **Cancel**. The existing folder picker chooses any safe folder on this PC. The Package Game window shows a progress bar for building the player, collecting files, and writing the package, plus errors and the output path. A failed build leaves the previous package in that folder.

## What a package is

```
dist-game/
  index.html, player.html        the standalone player page (index.html is a copy, so "/" starts the game)
  assets/<chunks>.js|css|wasm    transitive chunk closure of player.html (no editor entry, no editor-only chunks)
  assets/registry.json           the source registry filtered to the shipped assets (generated, source untouched)
  assets/game-settings.json      Game Settings (Starting Map)
  assets/<Project|Engine Content>/...   levels, meshes, materials, textures, prefabs, particles, audio, skyboxes, controllers
  characters/<id>.json  characters/prefabs/<prefabId>.json  animations/<id>.json
  vendor/draco|basis|meshopt/    decoders the engine fetches by fixed URL
  assets/fonts/                  3D text font
  Play.bat, play-server.mjs        Windows launcher: local static server, then opens the game
  package-manifest.json          entries, counts, totals, and for every file: path, bytes, sha256, kind, reason
```

Serve the folder from the **site root** (the player uses root-absolute `/assets`, `/characters`, `/animations`, `/vendor` URLs). On Windows, double-click **Play.bat**. It starts `play-server.mjs` on `127.0.0.1` (port 8080, or the next free port) and opens the game. Node.js must be installed. Any other static HTTP server also works; no dev API is needed or shipped.

## Commands

```
npm run build
npm run package:game -- --dry-run                         report only, writes nothing
npm run package:game                                      Starting Map -> dist-game/
npm run package:game -- --entry test-room --entry ragdoll-test-room --out dist-game
npm run package:game -- --include <assetId|level>         content loaded without a static reference (repeatable)
npm run package:game -- --include-folder "Project Content/Particles"
npm run package:game -- --json --report test-results/pkg.json
npm run package:game -- --allow-missing                   downgrade unresolved references to warnings
npm run package:verify -- --dir dist-game --compare dist  run the package; compare with the full build
npm run smoke:package                                     build, package, then start and play (see below)
```

Exit code 0 = ok, 1 = plan or verification errors (nothing written on a plan error), 2 = tool failure.

## Start-and-play smoke (2027-01-01)

`npm run smoke:package` builds the player once, packages each level into a temporary folder, serves it with the package's own `play-server.mjs` and plays it in a headless browser. Default levels: `gameplay-test` and `isometric-test`. Options: `--level <name>` (repeatable), `--gpu`, `--skip-build`, `--keep`. Project settings and content are not written.

Per level: Start screen; the first press only leaves the Start screen; movement and jump; look (mouse, or right-drag orbit in isometric); an enemy damages the player; shooting kills it and it ragdolls; player death; Enter restarts; no console errors, failed requests, dev API requests or requests outside the package. A level with no enemies fails. Report and screenshots: `test-results/package-smoke/`.

Test aids, applied from outside the game: pointer lock is stubbed (headless Chrome cannot capture the mouse), the player is healed and moved next to an enemy, first-person aim is set on it, and enemy AI is paused for the movement and look checks. It does not cover real mouse capture, `Play.bat`, audio, or frame rate.

Result 2027-01-01 (software WebGL, Windows): both levels PASS. `gameplay-test` 103 files, 53.0 MiB; `isometric-test` 95 files, 38.8 MiB. `package:verify --compare dist` on `gameplay-test` PASS (276 requests for 56 files).

## What decides inclusion

Entry levels (`--entry`, else Game Settings Starting Map) and the built-in Play controllers are the roots. Default packaging copies project Game Settings unchanged, so `/` starts the Starting Map. When `--entry` is given, the packaged `game-settings.json` Starting Map is set to the first entry so `/` starts that level; the project file is not written. The closure follows **hard** references only (the same key vocabulary as Find References); soft provenance links (`sourceTextureId`, `derivedFrom` ...) are not shipped. Characters pull in their clips, skyboxes their sky scenes. Every file records why it is in (`reason`, plus the chain from its root in `--json` output). Not shipped: editor previews (`meta.previewPath`), `dev/`, `assets/fixtures/`, `assets/meshes/originals/`, `.editor-local`, staging folders, dev APIs, provider keys, documentation files in the decoder folders. The player resolves asset URLs through `src/assets/publicAssetUrl.js` and does not import the editor `/api/assets` client.

Content that is loaded by a name at runtime with no stored reference (for example something spawned by a future script) must be added with `--include` or `--include-folder`. The tool cannot know it.

## Safety

- Source assets, the source registry, `public/` and `dist/` are only read. Copies go to the output folder.
- `--out` (and the editor destination) may be any safe folder on this PC. Drive roots, system folders, the home folder itself, `public/`, `src/`, `dist/`, `docs/`, `scripts/`, the active project, and similar source trees are refused. An existing non-empty output folder is replaced only when it contains a `package-manifest.json` from this tool, and only after the new package is fully written.
- Every path is checked (`checkPackagePath`): traversal (`..`), absolute and drive paths, NUL bytes, dev folders, credential-like names (`token`, `secret`, `.env`, `.pem`, `api_key` ...), staging, temp and log files are rejected. A reference that lands on one is an **error**, not a silent skip.
- A missing reference, a registry asset whose file is missing, an unknown `--include` and an empty `--include-folder` are errors. The report names the referencing asset and the key.

## Measured (2026-12-18, software WebGL, Windows)

| | files | size |
|---|---|---|
| Full production build `dist/` | 660 | 328.7 MB |
| Package: `test-room` + `ragdoll-test-room` | 61 | **75.0 MB (-77.2%)** |
| Package: `ragdoll-test-room` only (dry run) | 36 (19 asset files + 17 player code) | 25.5 MB (17.3 MB assets + 8.2 MB code) |

Left out of the two-level package: 431 of 462 registry assets (243.5 MB). Two packagings of the same project produce an identical `package-manifest.json` (sha256 compared).

## Verification performed

Automated, `npm run package:verify -- --dir dist-game --compare dist` (plain static HTTP server, real browser, **software WebGL, not a GPU check**), all PASS:

- Manifest: 61 files listed, present, sha256 match, nothing on disk that is not listed, no forbidden or editor files, no editor entry chunk.
- `ragdoll-test-room`, `test-room` and the site root (Starting Map): player boots, renders frames, zero failed requests, zero console errors, zero exceptions.
- Equivalence to the full build served the same way: identical content URL set, actor count (14 / 18), draw calls (101 / 1) and triangle count (126,788 / 1). The one difference is that the full build also fetches the 5 prefab documents no level references; the player prefetches every prefab in the registry, and the package registry lists only reachable ones.
- Unit tests: `src/tests/gamePackaging.test.js` and `src/tests/packagePlayLauncher.test.js` (package copies Play.bat; the local server serves `/` and refuses paths outside the folder).

(`test-room` reports 1 draw call and 1 triangle in `renderer.info` after boot, in the full build as well; `info.render` reflects the last render call of the frame, a full-screen post-processing pass. It is an equal-to-baseline figure, not evidence of scene complexity.)

Since 2027-01-01 the comparison excuses unused prefabs by registry kind, so the starter pieces in `Engine Content/Modular Pieces` no longer fail it. It also reads the whole resource log (the browser keeps 250 entries by default) and waits until requests stop.

## Measured (2027-01-01, Windows)

- Editor Package Game: about 7 s.
- Start screen on an RTX 5070 Ti laptop: about 4.6 s (`gameplay-test`), 2.8–3.4 s (`isometric-test`). In a 4.9 s profiled cold start, about 2.6 s was waiting for shader programs to link.
- `gameplay-test` fetches some material and character documents many times (one material 81 times). The extra bytes are small (46.2 MB against 45.6 MB unique).

## Not verified / manual checks

- Hardware GPU rendering and frame rate of a package.
- Audio playback and video in a package; levels other than the two above (run `package:verify --level <name>` for any other).
- Editor Play against the packaged player: both run the shared `GameRuntime`, but the editor resolves assets through the dev API and the package through `createStaticAssetResolver`. Equivalence was measured against the full build served statically, not against editor Play.
- Hosting under a sub-path (`https://host/game/`): the player's URLs are root-absolute.
- Content spawned by name with no stored reference needs `--include`.
