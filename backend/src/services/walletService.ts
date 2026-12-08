import type Coingecko from '@coingecko/coingecko-typescript'
import { InMemoryTtlCache, LIVE_DATA_TTL_SECONDS, SECURITY_METADATA_TTL_SECONDS, type CachedValue } from '../middleware/cache.js'
import type { FiatCurrency } from './fiatQuoteService.js'

export interface WalletPortfolio {
  walletAddress: string
  totalValueUsd: number
  totalValueFiat: number
  fiatCurrency: FiatCurrency
  realisedPnlUsd: number
  unrealisedPnlUsd: number
  topMovers: Array<{ address: string; symbol: string; changePct24h: number }>
  holdings: Array<{
    address: string
    name: string
    symbol: string
    balance: string
    valueUsd: number
    valueFiat: number
    priceUsd: number | null
    changePct24h: number | null
    liquidityUsd: number
    liquidityStatus: 'ELIGIBLE' | 'CAUTION' | 'BLOCKED'
  }>
}

type CoinGeckoClient = Coingecko
const cache = new InMemoryTtlCache()

function num(value: string | null | undefined): number {
  const result = Number(value)
  return Number.isFinite(result) ? result : 0
}

function liquidityStatus(reserve: number): 'ELIGIBLE' | 'CAUTION' | 'BLOCKED' {
  if (reserve < 10_000) return 'BLOCKED'
  if (reserve < 25_000) return 'CAUTION'
  return 'ELIGIBLE'
}

export async function getWalletPortfolio(
  address: string,
  fiat: FiatCurrency,
  client: CoinGeckoClient,
): Promise<CachedValue<WalletPortfolio>> {
  return cache.getOrLoad(`wallet:${address}:${fiat}`, LIVE_DATA_TTL_SECONDS, async () => {
    const [balances, pnl, trades, fiatPrice] = await Promise.all([
      client.onchain.wallets.balances.get(address, { networks: 'solana', per_page: 100 }),
      client.onchain.wallets.pnl.get(address, { networks: 'solana' }),
      client.onchain.networks.wallets.trades.get(address, { network: 'solana', per_page: 100 }),
      client.simple.price.get({ ids: 'usd-coin', vs_currencies: `${fiat.toLowerCase()},usd` }),
    ])
    const attrs = balances.data.attributes
    const fx = (fiatPrice['usd-coin'] as Record<string, unknown> | undefined)?.[fiat.toLowerCase()]
    const fiatPerUsd = fiat === 'USD' ? 1 : num(String(fx))
    if (!(fiatPerUsd > 0)) throw new Error('Fiat conversion data is unavailable.')
    const holdings = attrs.balances.map((holding) => {
      const valueUsd = num(holding.value_usd)
      const liquidityUsd = num(holding.total_reserve_in_usd)
      const change = holding.h24_price_change_percentage === null ? null : num(holding.h24_price_change_percentage)
      return {
        address: holding.address,
        name: holding.name,
        symbol: holding.symbol,
        balance: holding.balance ?? '0',
        valueUsd,
        valueFiat: valueUsd * fiatPerUsd,
        priceUsd: holding.price_usd === null ? null : num(holding.price_usd),
        changePct24h: holding.h24_price_change_percentage === null ? null : change,
        liquidityUsd,
        liquidityStatus: liquidityStatus(liquidityUsd),
      }
    })
    const pnlAttrs = pnl.data.attributes
    const totalValueUsd = num(attrs.total_value_usd)
    const tradeMints = new Set(trades.data.map((trade) => trade.attributes.from_token_address.toLowerCase()))
    const moverCandidates = holdings
      .filter((holding) => tradeMints.has(holding.address.toLowerCase()) || holding.changePct24h !== null)
      .sort((a, b) => b.valueUsd - a.valueUsd)
      .slice(0, 5)
    const ohlcv = await Promise.all(moverCandidates.map(async (holding) => {
      try {
        const response = await client.onchain.networks.tokens.ohlcv.getTimeframe('hour', {
          network: 'solana', token_address: holding.address, aggregate: '24', currency: 'usd',
        })
        const candles = response.data.attributes.ohlcv_list
        const first = candles[0]
        const last = candles.at(-1)
        if (!first || !last || first[1] <= 0) return null
        return { address: holding.address, symbol: holding.symbol, changePct24h: ((last[4] - first[1]) / first[1]) * 100 }
      } catch {
        return holding.changePct24h === null ? null : {
          address: holding.address, symbol: holding.symbol, changePct24h: holding.changePct24h,
        }
      }
    }))
    const topMovers = ohlcv.filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => Math.abs(b.changePct24h) - Math.abs(a.changePct24h))
    return {
      walletAddress: address,
      totalValueUsd,
      totalValueFiat: totalValueUsd * fiatPerUsd,
      fiatCurrency: fiat,
      realisedPnlUsd: num(pnlAttrs.total_realized_pnl_usd),
      unrealisedPnlUsd: num(pnlAttrs.total_unrealized_pnl_usd),
      topMovers,
      holdings,
    }
  })
}
