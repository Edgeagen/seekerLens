# CoinGecko Analyst API & WebSocket Reference (`solana`)

Verified via CoinGecko Docs MCP (`https://docs.coingecko.com/mcp`) and `@coingecko/coingecko-typescript` SDK documentation during Step 0.2 (`#2`).

> **Security Rule:** Never embed `COINGECKO_API_KEY` or direct `pro-api.coingecko.com` calls in `mobile/` or `landing/`. All CoinGecko REST & WebSocket calls run exclusively inside `backend/`.
>
> **Attribution Rule:** Every UI screen, HUD card, quote, notification, widget, and landing section displaying CoinGecko data must include attribution (`Data powered by CoinGecko API` / `Powered by CoinGecko API` linking to `https://www.coingecko.com`).

## Authentication & Base URLs

- **Paid REST Base URL:** `https://pro-api.coingecko.com/api/v3` (`x-cg-pro-api-key` header via `@coingecko/coingecko-typescript` `proAPIKey` + `environment: 'pro'`)
- **Paid WebSocket URL:** `wss://stream.coingecko.com/v1` (`x-cg-pro-api-key` header)
- **Solana Network ID:** `solana`

## Verified Analyst Endpoints & Key Response Fields

### 1. Real World Assets (RWAs)
- `GET /rwas/list` (`client.rwas.getList`) — Supported RWA IDs, symbols, names.
- `GET /rwas/markets` (`client.rwas.getMarkets`) — RWA market list (`ids`, `symbols`, `asset_type`).
- `GET /rwas/{id}` (`client.rwas.getID(id, { tokens: true, tokenized_market_data: true })`)
  - Key fields: `id`, `symbol`, `name`, `asset_type`, `last_updated`, `tokens[].id`, `tokens[].platforms` (`solana` mint address), `tokens[].issuer_details`, `tokenized_market_data.current_price`, `price_change_percentage_24h`.

### 2. Solana Token Security & Market Data
- `GET /onchain/networks/solana/tokens/{address}/info` (`client.onchain.networks.tokens.info.get(address, { network: 'solana' })`)
  - Key `data.attributes` fields: `address`, `name`, `symbol`, `decimals`, `coingecko_coin_id`, `gt_score`, `gt_score_details`, `gt_verified`, `holders.count`, `holders.distribution_percentage` (`top_10`, `11_20`, `21_40`, `rest`), `mint_authority`, `freeze_authority`, `is_honeypot`, `is_nsfw`, `developer_holding_percentage`, `launchpad_details`.
- `GET /onchain/networks/solana/tokens/{address}/top_holders` *(Analyst+)* (`client.onchain.networks.tokens.topHolders.get(address, { network: 'solana', holders: '40' })`)
  - Key `data.attributes.holders[]` fields: `rank`, `address`, `label`, `amount`, `percentage`, `value`, `explorer_url`.
- `GET /onchain/networks/solana/tokens/{token_address}/pools` (`client.onchain.networks.tokens.pools.get(token_address, { network: 'solana' })`)
  - Key `data[].attributes` fields: `address`, `name`, `pool_created_at`, `base_token_price_usd`, `token_price_usd`, `reserve_in_usd`, `fdv_usd`, `market_cap_usd`, `volume_usd.h24`, `transactions.h24` (`buys`, `sells`, `buyers`, `sellers`), `price_change_percentage.h24`.
- `GET /onchain/networks/solana/pools/{pool_address}/trades` (`client.onchain.networks.pools.trades.get(...)`) & `GET /onchain/networks/solana/tokens/{token_address}/trades` *(Analyst+)* (`client.onchain.networks.tokens.trades.get(...)`)
  - Key `data[].attributes` fields: `tx_hash`, `block_timestamp`, `kind` (`buy` | `sell`), `volume_in_usd`, `from_token_amount`, `to_token_amount`, `is_anomalous`.

### 3. Fiat & Onchain Token Pricing
- `GET /simple/price` (`client.simple.price.get({ ids, vs_currencies })`)
  - Supports fiat currencies `usd`, `ngn`, `eur`, `gbp`, `php`, `myr`, `cad` (`include_last_updated_at: true`, `include_24hr_change: true`).
- `GET /onchain/simple/networks/solana/token_price/{addresses}` (`client.onchain.simple.networks.tokenPrice.getAddresses(addresses, { network: 'solana' })`)
  - Supports up to 100 contract addresses per request (Analyst+); returns USD token prices and optional `total_reserve_in_usd`, `h24_vol`, `h24_price_change`.

### 4. Wallet Portfolio, PnL, Trades & OHLCV *(Analyst+)*
- `GET /onchain/wallets/{address}/balances?networks=solana` (`client.onchain.wallets.balances.get(address, { networks: 'solana' })`)
  - Key `data.attributes` fields: `total_value_usd`, `total_holdings`, `balances[]` (`address`, `token_type`, `symbol`, `decimals`, `balance_raw`, `balance`, `price_usd`, `value_usd`, `h24_price_change_percentage`, `total_reserve_in_usd`). Note: Solana and EVM networks must be queried in separate calls.
- `GET /onchain/wallets/{address}/pnl?networks=solana` (`client.onchain.wallets.pnl.get(address, { networks: 'solana' })`)
  - Key `data.attributes` fields: `total_realized_pnl_usd`, `total_unrealized_pnl_usd`, `total_tokens`, `token_stats[]` (`address`, `symbol`, `realized_pnl_usd`, `unrealized_pnl_usd`, `total_buy_count`, `total_sell_count`).
- `GET /onchain/networks/solana/wallets/{address}/trades` (`client.onchain.networks.wallets.trades.get(address, { network: 'solana' })`)
- `GET /onchain/networks/solana/tokens/{token_address}/ohlcv/{timeframe}` (`client.onchain.networks.tokens.ohlcv.getTimeframe(timeframe, { network: 'solana', token_address })`)
  - `ohlcv_list` tuple: `[timestamp, open, high, low, close, volume]`.

### 5. WebSocket Streaming Channels (`wss://stream.coingecko.com/v1`)
- `CGSimplePrice` (`C1`) — Live aggregated coin prices
- `OnchainSimpleTokenPrice` (`G1`) — Live onchain token prices (`solana:<mint>`)
- `OnchainTrade` (`G2`) — Live pool trades
- `OnchainOHLCV` (`G3`) — Live OHLCV candles
- `OnchainPoolStats` (`G5`) — Live rolling pool buy/sell stats
