# Companion Static Landing Page

Planned static companion site, scannable QR test board, and `/privacy` route (`Phase 7`, Issue `#28`).

The shared design tokens live in `../mobile/shared/design-tokens.json`. Landing styles consume the generated `styles/tokens.css` variables through `styles/primitives.css`. After changing the canonical token file, regenerate and verify the CSS with `node ../scripts/generate-design-tokens.mjs` and `node ../scripts/generate-design-tokens.mjs --check`.
