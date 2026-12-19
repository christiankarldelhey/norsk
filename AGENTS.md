# Agent instructions for Norsk

Before making changes, read:

1. `PROJECT_STATUS.md` for current project state and handoff context.
2. `README.md` for commands, deployment and data pipeline details.
3. `CONTEXT.md` for canonical domain vocabulary.

Important constraints:

- This repository is the canonical Norsk project. The old `youtubeproject` repository is legacy.
- The app is a static Vue 3 + TypeScript + Vite application using Composition API with `<script setup>`.
- Do not expose or commit secrets. `GEMINI_API_KEY` is local-only; `VITE_CARTO_API_KEY` is configured in GitHub Actions.
- Verify application changes with `npm run build`.
- Verify data or pipeline changes with `npm run validate:listings` and `npm run build`.
- Be careful with `npm run update:listings`: it can commit and push data JSON automatically unless run with `--no-commit` or `--no-push`.
