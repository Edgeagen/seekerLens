# Backend Proxy

Server-side CoinGecko Analyst API proxy. CoinGecko credentials stay in the backend; never add them to `mobile/`, `landing/`, or an `EXPO_PUBLIC_*` variable.

## Run locally

1. From `backend/`, copy `../.env.example` to `.env` and replace the placeholder with a real Analyst API key.
2. From `backend/`, install dependencies with `npm install`.
3. Start the server with `npm run dev`.
4. Request `http://localhost:8787/health`.

The server exits with a generic configuration error when the key is missing or still set to the example placeholder. It never prints the key. The health response includes `status`, an ISO `timestamp`, and `network: "solana"`.

The CoinGecko SDK is initialized with the Pro environment and is kept server-side for subsequent API routes. See [`../docs/coingecko-endpoints.md`](../docs/coingecko-endpoints.md) for the endpoint plan.
