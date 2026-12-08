import type Coingecko from '@coingecko/coingecko-typescript'
import { describe, expect, it, vi } from 'vitest'
import { getTokenSecurity } from './tokenService.js'

function clientFor(mint: string) {
  return {
    onchain: {
      networks: {
        tokens: {
          info: { get: vi.fn().mockResolvedValue({ data: { attributes: {
            address: mint, name: 'Sample Token', symbol: 'SMP', mint_authority: null,
            freeze_authority: 'authority-address', is_honeypot: false,
            holders: { distribution_percentage: { top_10: '35' } },
          } } }) },
          topHolders: { get: vi.fn().mockResolvedValue({ data: { attributes: { holders: [] } } }) },
          pools: { get: vi.fn().mockResolvedValue({ data: [{ attributes: {
            address: 'pool-address', reserve_in_usd: '20000', pool_created_at: new Date(Date.now() - 3_600_000).toISOString(),
          } }] }) },
        },
        pools: { trades: { get: vi.fn().mockResolvedValue({ data: [
          { attributes: { kind: 'buy' } },
          { attributes: { kind: 'buy' } },
          { attributes: { kind: 'sell' } },
        ] }) } },
      },
    },
  } as unknown as Coingecko
}

describe('getTokenSecurity', () => {
  it('aggregates authorities, concentration, highest-liquidity pool and top-pool trade ratio', async () => {
    const mint = 'TokenServiceTestMint111111111111111111111111'
    const result = await getTokenSecurity(mint, clientFor(mint))
    expect(result.value).toMatchObject({
      mintAddress: mint,
      symbol: 'SMP',
      poolLiquidityUsd: 20_000,
      mintAuthority: 'revoked',
      freezeAuthority: 'active',
      top10HolderPct: 35,
      buySellRatio: 2,
      riskLevel: 'MEDIUM',
    })
    expect(result.value.reasons).toContain('The token freeze authority is still active.')
    expect(result.ttlSeconds).toBe(20)
  })

  it('returns zero liquidity and a cautious assessment when no pools or trades exist', async () => {
    const mint = 'TokenServiceNoPools111111111111111111111111'
    const client = clientFor(mint)
    const tokenApi = client.onchain.networks.tokens
    vi.mocked(tokenApi.pools.get).mockResolvedValue({ data: [] } as never)
    const result = await getTokenSecurity(mint, client)
    expect(result.value.poolLiquidityUsd).toBe(0)
    expect(result.value.buySellRatio).toBeNull()
    expect(result.value.riskLevel).toBe('HIGH')
    expect(result.value.reasons).toContain('Recent buy/sell ratio is unavailable because no trades were returned.')
  })
})
