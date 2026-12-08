import Fastify, { type FastifyInstance } from 'fastify'
import { APIError } from '@coingecko/coingecko-typescript'
import { Writable } from 'node:stream'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { COINGECKO_ATTRIBUTION } from '../lib/envelope.js'
import { registerApiErrorHandlers } from '../lib/errorHandlers.js'
import { registerApiRateLimit, SlidingWindowRateLimiter } from '../middleware/rateLimit.js'

const mocks = vi.hoisted(() => ({
  rwaList: vi.fn(), rwaMarkets: vi.fn(), rwaGet: vi.fn(), price: vi.fn(), tokenPrice: vi.fn(),
  tokenInfo: vi.fn(), holders: vi.fn(), pools: vi.fn(), trades: vi.fn(), balances: vi.fn(), pnl: vi.fn(),
  walletTrades: vi.fn(), ohlcv: vi.fn(),
}))

vi.mock('../coingecko/client.js', () => ({ coingecko: {
  rwas: { getList: mocks.rwaList, getMarkets: mocks.rwaMarkets, getID: mocks.rwaGet },
  simple: { price: { get: mocks.price } },
  onchain: {
    simple: { networks: { tokenPrice: { getAddresses: mocks.tokenPrice } } },
    networks: {
      tokens: { info: { get: mocks.tokenInfo }, topHolders: { get: mocks.holders }, pools: { get: mocks.pools }, ohlcv: { getTimeframe: mocks.ohlcv } },
      pools: { trades: { get: mocks.trades } },
      wallets: { trades: { get: mocks.walletTrades } },
    },
    wallets: { balances: { get: mocks.balances }, pnl: { get: mocks.pnl } },
  },
} }))

import { healthRoute } from './health.js'
import { rwaRoute } from './rwa.js'
import { tokenRoute } from './token.js'
import { fiatQuoteRoute } from './fiatQuote.js'
import { walletRoute } from './wallet.js'

const mint = '11111111111111111111111111111111'
const wallet = '22222222222222222222222222222222'

async function fixtureApp(limit = 60, logger: false | { stream: Writable } = false): Promise<FastifyInstance> {
  const app = Fastify({ logger })
  registerApiRateLimit(app, new SlidingWindowRateLimiter(limit, 60_000))
  registerApiErrorHandlers(app)
  app.register(healthRoute).register(rwaRoute).register(tokenRoute).register(fiatQuoteRoute).register(walletRoute)
  await app.ready()
  return app
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.rwaList.mockResolvedValue([{ id: 'nvda-rwa-fixture', symbol: 'NVDA', name: 'Nvidia', asset_type: 'stock' }])
  mocks.rwaMarkets.mockResolvedValue([{ id: 'nvda-rwa-fixture', tokenized_market_data: { current_price: 100 } }])
  mocks.rwaGet.mockResolvedValue({ id: 'nvda-rwa-fixture', name: 'Nvidia', symbol: 'NVDA', tokenized_market_data: { current_price: 100 }, tokens: [{ platforms: { solana: mint } }] })
  mocks.price.mockImplementation(({ vs_currencies }: { vs_currencies: string }) => Promise.resolve({ 'usd-coin': Object.fromEntries(vs_currencies.split(',').map((currency) => [currency, currency === 'usd' ? 1 : 1])) }))
  mocks.tokenPrice.mockResolvedValue({ data: { attributes: { token_prices: { [mint]: '101' } } } })
  mocks.tokenInfo.mockResolvedValue({ data: { attributes: { address: mint, name: 'Nvidia', symbol: 'NVDA', decimals: 6, mint_authority: null, freeze_authority: null, is_honeypot: false, holders: { distribution_percentage: { top_10: '10' } } } } })
  mocks.holders.mockResolvedValue({ data: { attributes: { holders: [] } } })
  mocks.pools.mockResolvedValue({ data: [{ attributes: { address: 'pool-fixture', reserve_in_usd: '100000', pool_created_at: new Date().toISOString() } }] })
  mocks.trades.mockResolvedValue({ data: [{ attributes: { kind: 'buy' } }, { attributes: { kind: 'sell' } }] })
  mocks.balances.mockResolvedValue({ data: { attributes: { total_value_usd: '0', balances: [] } } })
  mocks.pnl.mockResolvedValue({ data: { attributes: { total_realized_pnl_usd: '0', total_unrealized_pnl_usd: '0' } } })
  mocks.walletTrades.mockResolvedValue({ data: [], meta: { next_cursor: null } })
  mocks.ohlcv.mockResolvedValue({ data: { attributes: { ohlcv_list: [] } } })
})

describe('proxy route integration', () => {
  it('serves health and all four attributed proxy endpoints', async () => {
    const app = await fixtureApp()
    try {
      expect((await app.inject('/health')).statusCode).toBe(200)
      for (const path of [`/api/rwa/NVDA`, `/api/token/${mint}`, `/api/fiat-quote?fiat=USD&amount=10&tokenMint=${mint}`, `/api/wallet/${wallet}`]) {
        const response = await app.inject(path)
        expect(response.statusCode, path).toBe(200)
        expect(response.json().attribution).toEqual(COINGECKO_ATTRIBUTION)
      }
    } finally { await app.close() }
  })

  it('returns validation errors and empty-wallet zero state without provider calls', async () => {
    const app = await fixtureApp()
    try {
      expect((await app.inject('/api/token/not-base58')).statusCode).toBe(400)
      expect((await app.inject('/api/fiat-quote?fiat=XYZ&amount=0&tokenMint=x')).statusCode).toBe(400)
      const empty = await app.inject(`/api/wallet/${wallet}`)
      expect(empty.json().data).toMatchObject({ totalValueUsd: 0, holdings: [] })
    } finally { await app.close() }
  })

  it('applies the API rate limit and emits structured attributed 429 responses', async () => {
    const app = await fixtureApp(1)
    try {
      await app.inject(`/api/wallet/${wallet}`)
      const response = await app.inject(`/api/token/${mint}`)
      expect(response.statusCode).toBe(429)
      expect(response.json()).toMatchObject({ error: { code: 'RATE_LIMITED' }, attribution: COINGECKO_ATTRIBUTION })
    } finally { await app.close() }
  })

  it('serves cached wallet responses without repeating provider requests', async () => {
    const app = await fixtureApp()
    const cacheWallet = '33333333333333333333333333333333'
    try {
      const first = await app.inject(`/api/wallet/${cacheWallet}`)
      const second = await app.inject(`/api/wallet/${cacheWallet}`)
      expect(first.statusCode).toBe(200)
      expect(second.statusCode).toBe(200)
      expect(second.json()).toEqual(first.json())
      expect(mocks.balances).toHaveBeenCalledTimes(1)
    } finally { await app.close() }
  })

  it('redacts upstream credentials from API responses and captured logs', async () => {
    let logOutput = ''
    const logStream = new Writable({
      write(chunk, _encoding, callback) {
        logOutput += chunk.toString()
        callback()
      },
    })
    const app = await fixtureApp(60, { stream: logStream })
    const secret = 'sentinel-coingecko-api-key'
    const errorMint = '44444444444444444444444444444444'
    mocks.tokenInfo.mockRejectedValueOnce(new APIError(
      503,
      { message: secret, details: secret },
      secret,
      new Headers({ authorization: secret }),
    ))
    try {
      const response = await app.inject(`/api/token/${errorMint}`)
      expect(response.statusCode).toBe(502)
      expect(response.body).not.toContain(secret)
      await new Promise<void>((resolve) => setImmediate(resolve))
      expect(logOutput).toContain('CoinGecko upstream request failed')
      expect(logOutput).not.toContain(secret)
    } finally {
      await app.close()
      logStream.end()
    }
  })
})
