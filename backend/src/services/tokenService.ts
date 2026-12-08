import type Coingecko from '@coingecko/coingecko-typescript'
import { InMemoryTtlCache, LIVE_DATA_TTL_SECONDS, SECURITY_METADATA_TTL_SECONDS, type CachedValue } from '../middleware/cache.js'
import { scoreTokenRisk, type RiskLevel } from './riskScorer.js'

export interface TokenSecuritySummary {
  mintAddress: string
  name: string
  symbol: string
  poolLiquidityUsd: number | null
  poolAgeHours: number | null
  mintAuthority: 'revoked' | 'active' | 'unknown'
  freezeAuthority: 'revoked' | 'active' | 'unknown'
  top10HolderPct: number | null
  buySellRatio: number | null
  riskLevel: RiskLevel
  reasons: string[]
}

type CoinGeckoClient = Coingecko
const infoCache = new InMemoryTtlCache()
const holderCache = new InMemoryTtlCache()
const poolCache = new InMemoryTtlCache()
const tradeCache = new InMemoryTtlCache()

export class TokenDataUnavailableError extends Error {
  constructor() {
    super('Required token security data is currently unavailable.')
    this.name = 'TokenDataUnavailableError'
  }
}

function positiveNumber(value: unknown): number | null {
  const numeric = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : null
}

function authorityStatus(value: string | null | undefined): TokenSecuritySummary['mintAuthority'] {
  if (value == null || value.trim() === '') return 'revoked'
  if (/^(unknown|n\/a)$/i.test(value.trim())) return 'unknown'
  return 'active'
}

function top10Percentage(value: string | undefined): number | null {
  return positiveNumber(value)
}

function buySellRatio(trades: Array<{ attributes: { kind: string } }>): number | null {
  const buys = trades.filter((trade) => trade.attributes.kind.toLowerCase() === 'buy').length
  const sells = trades.filter((trade) => trade.attributes.kind.toLowerCase() === 'sell').length
  if (sells === 0) return buys === 0 ? null : Number.POSITIVE_INFINITY
  return buys / sells
}

export async function getTokenSecurity(
  mintAddress: string,
  client: CoinGeckoClient,
): Promise<CachedValue<TokenSecuritySummary>> {
  const [info, holders, pools] = await Promise.all([
    infoCache.getOrLoad(`token-info:${mintAddress}`, SECURITY_METADATA_TTL_SECONDS, () =>
      client.onchain.networks.tokens.info.get(mintAddress, { network: 'solana' })),
    holderCache.getOrLoad(`token-holders:${mintAddress}`, SECURITY_METADATA_TTL_SECONDS, () =>
      client.onchain.networks.tokens.topHolders.get(mintAddress, { network: 'solana', holders: '40' })),
    poolCache.getOrLoad(`token-pools:${mintAddress}`, LIVE_DATA_TTL_SECONDS, () =>
      client.onchain.networks.tokens.pools.get(mintAddress, { network: 'solana' })),
  ])

  const attributes = info.value.data.attributes
  if (!attributes.name || !attributes.symbol) throw new TokenDataUnavailableError()

  const poolRecords = pools.value.data
  const topPool = poolRecords
    .map((pool) => ({
      liquidity: positiveNumber(pool.attributes.reserve_in_usd),
      createdAt: Date.parse(pool.attributes.pool_created_at),
    }))
    .sort((a, b) => (b.liquidity ?? -1) - (a.liquidity ?? -1))[0]
  const topPoolAddress = poolRecords
    .slice()
    .sort((a, b) => (positiveNumber(b.attributes.reserve_in_usd) ?? -1) - (positiveNumber(a.attributes.reserve_in_usd) ?? -1))[0]
    ?.attributes.address
  const trades = topPoolAddress
    ? await tradeCache.getOrLoad(`token-trades:${topPoolAddress}`, 15, () =>
        client.onchain.networks.pools.trades.get(topPoolAddress, { network: 'solana', per_page: 100, trading_period: '1d' }))
    : undefined
  const poolLiquidityUsd = topPool?.liquidity ?? (poolRecords.length === 0 ? 0 : null)
  const poolAgeHours = topPool && Number.isFinite(topPool.createdAt)
    ? Math.max(0, (Date.now() - topPool.createdAt) / 3_600_000)
    : null
  const concentration = top10Percentage(attributes.holders.distribution_percentage?.top_10)
  const holdersConcentration = concentration ?? top10Percentage(holders.value.data.attributes.holders
    .filter((holder) => holder.rank <= 10)
    .reduce((sum, holder) => sum + (positiveNumber(holder.percentage) ?? 0), 0)
    .toString())
  const mintAuthority = authorityStatus(attributes.mint_authority)
  const freezeAuthority = authorityStatus(attributes.freeze_authority)
  const honeypot = attributes.is_honeypot === true
    ? true
    : attributes.is_honeypot === false
      ? false
      : 'unknown'
  const ratio = buySellRatio(trades?.value.data ?? [])
  const assessment = scoreTokenRisk({
    honeypot,
    liquidityUsd: poolLiquidityUsd,
    top10HolderPct: holdersConcentration,
    mintAuthority,
    freezeAuthority,
  })
  const reasons = [...assessment.reasons]
  if (poolAgeHours === null) reasons.push('Pool age data is unavailable.')
  if (ratio === null) reasons.push('Recent buy/sell ratio is unavailable because no trades were returned.')
  else if (!Number.isFinite(ratio)) reasons.push('Recent trades contain buys but no sells.')

  return {
    value: {
      mintAddress,
      name: attributes.name,
      symbol: attributes.symbol,
      poolLiquidityUsd,
      poolAgeHours,
      mintAuthority,
      freezeAuthority,
      top10HolderPct: holdersConcentration,
      buySellRatio: ratio !== null && Number.isFinite(ratio) ? ratio : null,
      riskLevel: assessment.riskLevel,
      reasons,
    },
    cachedAt: pools.cachedAt,
    ttlSeconds: LIVE_DATA_TTL_SECONDS,
  }
}
