# Asset management and Git LFS

Apply this workflow across the repository, including the public models and crowns and the client habitat data. Run commands from the repository root.

## What belongs where

| Asset | Location | Storage |
| --- | --- | --- |
| Editable hand-painted models | `assets/atelier/{animals,plants,trees}/<Key>.blend` | Git LFS |
| Layered art, lighting and source textures | `*.psd`, `*.exr`, `*.hdr`, `assets/textures/**` | Git LFS |
| Browser models | `client/public/models/atelier/<Key>.glb` and `<Key>.lite.glb` | Git |
| Overhead map | `client/public/crowns/atelier/<Key>.png` | Git |
| Heights and attachment points | `client/src/data/atelier.json` | Git |
| Builders, notes and other shipped artwork | `scripts/forest/`, `client/src/guide/`, `client/src/assets/` | Git |
| Templates, combined scenes, Blender backups and caches | `generated/` and ignored working files | Local only |

[.gitattributes](../.gitattributes) controls storage. Keep all browser dependencies available without LFS downloads. The current set has 66 animal, 14 plant and 14 tree sources, 188 GLBs and 14 crowns. Derive the expected set from `server/src/game/data/speciesData.json` plus `Sapling`. Trees include shrubs, plants include fungi and animals include insects. Keep only the current editable version of each species.

## Fetch only the sources you need

[.lfsconfig](../.lfsconfig) excludes `*.blend` from default downloads. A clone can build, play and run tests with small pointer files at those paths. An ordinary `git lfs pull` respects the exclusion. Before editing or staging LFS assets, install Git LFS once per machine and initialize it for your account.

```sh
brew install git-lfs
git lfs install
git lfs env
git lfs ls-files
```

The install example is for macOS. Check `FetchExclude` for local overrides. In `git lfs ls-files`, `*` indicates local content and `-` indicates a pointer. Choose **one** of these commands to fetch the required scope. An empty `--exclude` overrides the default for this invocation only.

```sh
git lfs pull --exclude="" --include="assets/atelier/animals/RedFox.blend"
git lfs pull --exclude="" --include="assets/atelier/animals/RedFox.blend,assets/atelier/trees/Oak.blend"
git lfs pull --exclude="" --include="assets/atelier/trees/**"
git lfs pull --exclude="" --include="assets/atelier/**"
```

Repeat the targeted pull after updating a source from upstream. Confirm the file contains the model before opening it. Leave the repository exclusion in place. Reserve the last command for full-library work.

## Review a model change

1. Follow [Blender modeling](../scripts/forest/AGENTS.md) to edit the source, export both variants and refresh affected crown images and metadata. Check [3D rendering](../client/src/components/forest/AGENTS.md) for visual verification.
2. Stage only affected sources, builders, GLBs, crowns, metadata and guide text together. Inspect unexpected binary churn, especially unrelated crowns. Keep obsolete copies and combined scenes out of the library.
3. Run `npm run test:forest` and the root checks. Verify the index stores a pointer for each changed Blender file and real bytes for the browser files. Substitute the affected key in this example.

```sh
git check-attr filter -- assets/atelier/animals/RedFox.blend client/public/models/atelier/RedFox.glb
git show :assets/atelier/animals/RedFox.blend | git lfs pointer --check --stdin
git lfs status
git diff --cached --stat
```

Expect `filter: lfs` on the source, `filter: unspecified` on the GLB and exit code zero from the pointer check. When pushing, let the Git LFS pre-push hook upload referenced objects. Resolve any upload errors before treating the push as complete.

Removing a tracked file changes the current tree. It does not reclaim remote LFS storage. Treat history rewrites, release deletion and remote object removal as separate operations requiring explicit authorization.
