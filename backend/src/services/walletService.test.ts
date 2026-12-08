import type Coingecko from '@coingecko/coingecko-typescript'
import { describe, expect, it, vi } from 'vitest'
import { getWalletPortfolio } from './walletService.js'

function clientFor(address: string, empty = false) {
  return {
    onchain: {
      wallets: {
        balances: { get: vi.fn().mockResolvedValue({ data: { attributes: {
          total_value_usd: empty ? '0' : '100', balances: empty ? [] : [{
            address: 'mint', name: 'Asset', symbol: 'AST', balance: '2', value_usd: '100',
            price_usd: '50', h24_price_change_percentage: '4', total_reserve_in_usd: '50000',
          }],
        } } }) },
        pnl: { get: vi.fn().mockResolvedValue({ data: { attributes: {
          total_realized_pnl_usd: '10', total_unrealized_pnl_usd: '5',
        } } }) },
      },
      networks: {
        wallets: { trades: { get: vi.fn().mockResolvedValue({ data: [], meta: { next_cursor: null } }) } },
        tokens: { ohlcv: { getTimeframe: vi.fn().mockResolvedValue({ data: { attributes: {
          ohlcv_list: [[1, 10, 12, 9, 11, 100], [2, 11, 13, 10, 12, 100]],
        } } }) } },
      },
    },
    simple: { price: { get: vi.fn().mockResolvedValue({ 'usd-coin': { usd: 1, eur: 0.9 } }) } },
  } as unknown as Coingecko
}

describe('getWalletPortfolio', () => {
  it('aggregates holdings, fiat totals, PnL and OHLCV movers', async () => {
    const result = await getWalletPortfolio('Wallet1111111111111111111111111111111', 'EUR', clientFor('wallet'))
    expect(result.value).toMatchObject({
      totalValueUsd: 100, totalValueFiat: 90, fiatCurrency: 'EUR',
      realisedPnlUsd: 10, unrealisedPnlUsd: 5,
      holdings: [{ symbol: 'AST', liquidityStatus: 'ELIGIBLE', valueFiat: 90 }],
      topMovers: [{ symbol: 'AST', changePct24h: 20 }],
    })
  })

  it('returns a structured zero state for empty wallets', async () => {
    const result = await getWalletPortfolio('Wallet2222222222222222222222222222222', 'USD', clientFor('wallet', true))
    expect(result.value).toMatchObject({ totalValueUsd: 0, totalValueFiat: 0, holdings: [], topMovers: [] })
  })
})
