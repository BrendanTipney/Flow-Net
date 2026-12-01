# Flow-Net

A network of flow arts moves. Each node is a move, each edge a transition.
See `docs/spec.md` for the full spec.

## Phase 0: data model sandbox

Seed data lives in `seed/<prop>/` as YAML:

- `prop.yaml`: the attribute vocabulary
- `families/*.yaml`: move families, their attribute spaces and constraints
- `templates/*.yaml`: transition templates

Requires Node 22.18 or later (runs TypeScript directly).

```
npm install
npm run expand                       # validate and expand rope dart, print graph size
npm run expand -- rope-dart --list   # also list every variant and its exits
npm test
npm run typecheck
```

The expanded graph is written to `build/<prop>.graph.json`.

## Explorer site

`npm run build:site` builds a single-page explorer into `build/site/index.html`
(open it straight in a browser). Every push to `main` publishes it to GitHub
Pages at https://brendantipney.github.io/Flow-Net/ via
`.github/workflows/pages.yml`.
