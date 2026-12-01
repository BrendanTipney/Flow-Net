# Flow-Net

A map of flow arts moves. Each node is a move, each edge a transition.
Live at https://brendantipney.github.io/Flow-Net/ and specified in `docs/spec.md`.

## What's here

- `seed/<prop>/`: the move data as YAML (vocabulary, families, transition templates, clips)
- `src/lib/model/`: the rule engine that validates the seed and expands it into variants and transitions
- `src/routes/`, `src/lib/components/`: the SvelteKit app (animated graph view, list view, clip player and editor)
- `scripts/expand.ts`: prints the size of the graph

## Commands

Requires Node 22.18 or later.

```
npm install
npm run dev                          # local dev server
npm run expand                       # validate the seed and print graph size
npm run expand -- rope-dart --list   # also list every variant and its exits
npm test                             # model tests
npm run check                        # type and Svelte checks
npm run build                        # static site into dist/
```

Every push to `main` runs the tests and publishes the site to GitHub Pages
(`.github/workflows/pages.yml`).

## Editing clips

Clips live in `seed/rope-dart/media.yaml`. On the site, "Edit clip" lets you
trim a clip's loop. Until accounts arrive (Phase 2) the trim is saved in your
browser only; the editor shows the `start` / `end` lines to paste into
`media.yaml` to make it permanent.
