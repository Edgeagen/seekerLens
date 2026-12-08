import type Coingecko from '@coingecko/coingecko-typescript'
import { InMemoryTtlCache, LIVE_DATA_TTL_SECONDS } from '../middleware/cache.js'

export const SUPPORTED_FIAT = ['USD', 'NGN', 'EUR', 'GBP', 'PHP', 'MYR', 'CAD'] as const
export type FiatCurrency = (typeof SUPPORTED_FIAT)[number]
export type LiquidityStatus = 'ELIGIBLE' | 'CAUTION' | 'BLOCKED'

export interface FiatQuote {
  fiat: FiatCurrency
  amount: number
  usdcEquivalent: number
  tokenMint: string
  tokenPriceUsd: number
  tokenDecimals: number
  requiredTokenAmountUi: number
  requiredTokenAmountBase: string
  poolLiquidityUsd: number
  liquidityStatus: LiquidityStatus
  reason: string | null
  quotedAt: string
}

type CoinGeckoClient = Coingecko
const rateCache = new InMemoryTtlCache()
const priceCache = new InMemoryTtlCache()
const poolCache = new InMemoryTtlCache()
const tokenInfoCache = new InMemoryTtlCache()

export class FiatQuoteDataUnavailableError extends Error {
  constructor() {
    super('Required quote or liquidity data is currently unavailable.')
    this.name = 'FiatQuoteDataUnavailableError'
  }
}

function positive(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) && n > 0 ? n : undefined
}

function ceilBaseUnits(uiAmount: number, decimals: number): string {
  const scale = 10 ** decimals
  return BigInt(Math.ceil(uiAmount * scale - Number.EPSILON)).toString()
}

function assessLiquidity(quoteUsd: number, reserveUsd: number): { status: LiquidityStatus; reason: string | null } {
  const share = quoteUsd / reserveUsd
  if (reserveUsd < 10_000) return { status: 'BLOCKED', reason: 'The token pool has less than $10,000 in liquidity.' }
  if (share > 0.05) return { status: 'BLOCKED', reason: 'This quote exceeds 5% of the pool liquidity.' }
  if (share > 0.025) return { status: 'CAUTION', reason: 'This quote exceeds 2.5% of the pool liquidity and may have material slippage.' }
  return { status: 'ELIGIBLE', reason: null }
}

export async function createFiatQuote(
  fiat: FiatCurrency,
  amount: number,
  tokenMint: string,
  client: CoinGeckoClient,
): Promise<FiatQuote> {
  const currency = fiat.toLowerCase()
  const [rates, tokenPrice, pools, tokenInfo] = await Promise.all([
    rateCache.getOrLoad(`usdc-rates:${currency}`, LIVE_DATA_TTL_SECONDS, () =>
      client.simple.price.get({ ids: 'usd-coin', vs_currencies: `${currency},usd` })),
    priceCache.getOrLoad(`token-price:${tokenMint}`, LIVE_DATA_TTL_SECONDS, () =>
      client.onchain.simple.networks.tokenPrice.getAddresses(tokenMint, { network: 'solana' })),
    poolCache.getOrLoad(`token-pools:${tokenMint}`, LIVE_DATA_TTL_SECONDS, () =>
      client.onchain.networks.tokens.pools.get(tokenMint, { network: 'solana' })),
    tokenInfoCache.getOrLoad(`token-info:${tokenMint}`, 300, () =>
      client.onchain.networks.tokens.info.get(tokenMint, { network: 'solana' })),
  ])

  const usdcRates = rates.value['usd-coin'] as Record<string, unknown> | undefined
  const fiatPerUsdc = positive(usdcRates?.[currency])
  const usdcUsd = positive(usdcRates?.usd)
  const tokenPriceUsd = positive(tokenPrice.value.data.attributes.token_prices[tokenMint]
    ?? tokenPrice.value.data.attributes.token_prices[tokenMint.toLowerCase()])
  const decimals = tokenInfo.value.data.attributes.decimals
  const reserves = pools.value.data.map((pool) => positive(pool.attributes.reserve_in_usd)).filter((n): n is number => n !== undefined)
  const poolLiquidityUsd = reserves.length ? Math.max(...reserves) : 0
  if (!fiatPerUsdc || !usdcUsd || !tokenPriceUsd || !Number.isInteger(decimals) || decimals < 0 || decimals > 30) {
    throw new FiatQuoteDataUnavailableError()
  }

  const usdcEquivalent = amount / fiatPerUsdc
  const requiredTokenAmountUi = usdcEquivalent * usdcUsd / tokenPriceUsd
  const liquidity = assessLiquidity(usdcEquivalent * usdcUsd, poolLiquidityUsd)
  return {
    fiat,
    amount,
    usdcEquivalent,
    tokenMint,
    tokenPriceUsd,
    tokenDecimals: decimals,
    requiredTokenAmountUi,
    requiredTokenAmountBase: ceilBaseUnits(requiredTokenAmountUi, decimals),
    poolLiquidityUsd,
    liquidityStatus: liquidity.status,
    reason: liquidity.reason,
    quotedAt: new Date().toISOString(),
  }
}

