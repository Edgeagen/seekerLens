# SeekerLens

Native Android application for **Solana Mobile Seeker** paired with a controlled **CoinGecko Analyst API** backend proxy and a static companion QR test-board landing page.

## Repository Layout

- [`mobile/`](./mobile) — Native Android app scaffolded via `npx solana-mobile@latest create`
- [`backend/`](./backend) — Controlled backend proxy using the official CoinGecko TypeScript SDK
- [`landing/`](./landing) — Static companion landing page, scannable QR test board, and `/privacy`
- [`docs/`](./docs) — CoinGecko endpoint notes, screenshots, and architecture docs
- [`.env.example`](./.env.example) — Placeholder environment configuration (never commit real secrets)

## Setup Status

Currently completing Phase 0 baseline scaffolding. Full setup, CoinGecko API breakdown, Solana Mobile integration guide, and GitHub Release APK links will be completed in Step 7.3 (`#30`).

---
*Market and onchain data powered by [CoinGecko API](https://www.coingecko.com).*
