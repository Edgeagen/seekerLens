import type Coingecko from '@coingecko/coingecko-typescript'
import { describe, expect, it, vi } from 'vitest'
import { getRwaComparison, RwaDataUnavailableError, RwaNotFoundError } from './rwaService.js'

function mockClient(overrides: Record<string, unknown> = {}) {
  const client = {
    rwas: {
      getList: vi.fn().mockResolvedValue([
        { id: 'test-rwa-unique', symbol: 'TST', asset_type: 'stock', name: 'Test Asset' },
      ]),
      getMarkets: vi.fn().mockResolvedValue([
        { id: 'test-rwa-unique', tokenized_market_data: { current_price: 100 } },
      ]),
      getID: vi.fn().mockResolvedValue({
        id: 'test-rwa-unique',
        symbol: 'TST',
        name: 'Test Asset',
        tokenized_market_data: { current_price: 100 },
        tokens: [{ platforms: { solana: 'TestMintAddress123' } }],
      }),
    },
    onchain: {
      simple: { networks: { tokenPrice: { getAddresses: vi.fn().mockResolvedValue({
        data: { attributes: { token_prices: { TestMintAddress123: '110' } } },
      }) } } },
      networks: { tokens: { pools: { get: vi.fn().mockResolvedValue({ data: [
        { attributes: { reserve_in_usd: '250' } },
        { attributes: { reserve_in_usd: '900' } },
      ] }) } } },
    },
    ...overrides,
  }
  return client as unknown as Coingecko
}

describe('getRwaComparison', () => {
  it('combines reference, Solana price, and deepest pool into a cached comparison', async () => {
    const client = mockClient()
    const result = await getRwaComparison('test-rwa-unique', client)

    expect(result.value).toMatchObject({
      assetSymbol: 'TST',
      assetName: 'Test Asset',
      mintAddress: 'TestMintAddress123',
      onchainPriceUsd: 110,
      referencePriceUsd: 100,
      spreadPct: 10,
      topPoolLiquidityUsd: 900,
      marketStatus: 'available',
    })
    expect(result.ttlSeconds).toBe(20)
    expect(Number.isNaN(Date.parse(result.cachedAt))).toBe(false)
  })

  it.each(['NVDA', 'AAPL', 'XAUT', 'SPY'])('resolves the %s alias from CoinGecko RWA metadata', async (alias) => {
    const client = mockClient({
      rwas: {
        getList: vi.fn().mockResolvedValue([
          { id: `test-${alias.toLowerCase()}`, symbol: alias, asset_type: 'stock', name: `${alias} Asset` },
        ]),
        getMarkets: vi.fn().mockResolvedValue([
          { id: `test-${alias.toLowerCase()}`, tokenized_market_data: { current_price: 100 } },
        ]),
        getID: vi.fn().mockResolvedValue({
          id: `test-${alias.toLowerCase()}`,
          symbol: alias,
          name: `${alias} Asset`,
          tokenized_market_data: { current_price: 100 },
          tokens: [{ platforms: { solana: `Mint-${alias}` } }],
        }),
      },
      onchain: {
        simple: { networks: { tokenPrice: { getAddresses: vi.fn().mockResolvedValue({
          data: { attributes: { token_prices: { [`Mint-${alias}`]: '110' } } },
        }) } } },
        networks: { tokens: { pools: { get: vi.fn().mockResolvedValue({ data: [
          { attributes: { reserve_in_usd: '900' } },
        ] }) } } },
      },
    })
    const result = await getRwaComparison(alias, client)
    expect(result.value.assetSymbol).toBe(alias)
    expect(result.value.mintAddress).toBe(`Mint-${alias}`)
    expect(result.value.referencePriceUsd).toBe(100)
    expect(result.value.onchainPriceUsd).toBe(110)
  })

  it('rejects unknown identifiers and missing comparison data', async () => {
    await expect(getRwaComparison('does-not-exist', mockClient())).rejects.toBeInstanceOf(RwaNotFoundError)
    const noToken = mockClient({
      rwas: {
        getList: vi.fn().mockResolvedValue([
          { id: 'test-rwa-missing-token', symbol: 'TMT', name: 'No Mint', asset_type: 'stock' },
        ]),
        getMarkets: vi.fn().mockResolvedValue([]),
        getID: vi.fn().mockResolvedValue({
          id: 'test-rwa-missing-token', symbol: 'TMT', name: 'No Mint',
          tokenized_market_data: { current_price: 1 }, tokens: [],
        }),
      },
    })
    await expect(getRwaComparison('test-rwa-missing-token', noToken)).rejects.toBeInstanceOf(RwaDataUnavailableError)
  })
})
