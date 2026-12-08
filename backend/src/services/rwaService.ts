import type Coingecko from '@coingecko/coingecko-typescript'
import { InMemoryTtlCache, LIVE_DATA_TTL_SECONDS, type CachedValue } from '../middleware/cache.js'
import { normalizeRwaId, RWA_ALIASES, isRwaAlias } from '../data/rwaRegistry.js'

export interface RwaComparison {
  assetSymbol: string
  assetName: string
  mintAddress: string
  onchainPriceUsd: number
  referencePriceUsd: number
  spreadPct: number
  topPoolLiquidityUsd: number
  marketStatus: 'available'
}

type CoinGeckoClient = Coingecko
const cache = new InMemoryTtlCache()

export class RwaNotFoundError extends Error {
  constructor() {
    super('RWA was not found or has no supported Solana token.')
    this.name = 'RwaNotFoundError'
  }
}

export class RwaDataUnavailableError extends Error {
  constructor() {
    super('Required RWA market data is currently unavailable.')
    this.name = 'RwaDataUnavailableError'
  }
}

function requiredNumber(value: unknown): number | undefined {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) && number > 0 ? number : undefined
}

export async function getRwaComparison(
  requestedId: string,
  client: CoinGeckoClient,
): Promise<CachedValue<RwaComparison>> {
  const normalized = normalizeRwaId(requestedId)
  if (!isRwaAlias(normalized) && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(requestedId)) {
    throw new RwaNotFoundError()
  }

  const lookupKey = isRwaAlias(normalized) ? RWA_ALIASES[normalized] : requestedId.trim()
  const cached = await cache.getOrLoad(`rwa:${lookupKey.toLowerCase()}`, LIVE_DATA_TTL_SECONDS, async () => {
    const [list, markets] = await Promise.all([client.rwas.getList(), client.rwas.getMarkets()])
    const listed = list.find((item) =>
      isRwaAlias(normalized)
        ? item.symbol.toUpperCase() === normalized
        : item.id.toLowerCase() === lookupKey.toLowerCase(),
    )
    if (!listed) throw new RwaNotFoundError()

    const [details] = await Promise.all([
      client.rwas.getID(listed.id, { tokens: true, tokenized_market_data: true }),
    ])
    const market = markets.find((item) => item.id === listed.id)
    const referencePriceUsd = requiredNumber(
      details.tokenized_market_data?.current_price ?? market?.tokenized_market_data.current_price,
    )
    const token = details.tokens?.find((candidate) => {
      const mint = candidate.platforms?.solana
      return typeof mint === 'string' && mint.length > 0
    })
    const mintAddress = token?.platforms?.solana
    if (!referencePriceUsd || !mintAddress) throw new RwaDataUnavailableError()

    const [prices, pools] = await Promise.all([
      client.onchain.simple.networks.tokenPrice.getAddresses(mintAddress, {
        network: 'solana',
        include_total_reserve_in_usd: true,
      }),
      client.onchain.networks.tokens.pools.get(mintAddress, { network: 'solana' }),
    ])

    const priceMap = prices.data.attributes.token_prices
    const onchainPriceUsd = requiredNumber(priceMap[mintAddress] ?? priceMap[mintAddress.toLowerCase()])
    const poolLiquidity = pools.data
      .map((pool) => requiredNumber(pool.attributes.reserve_in_usd))
      .filter((value): value is number => value !== undefined)
      .sort((a, b) => b - a)[0]
    if (!onchainPriceUsd || poolLiquidity === undefined) throw new RwaDataUnavailableError()

    return {
      assetSymbol: details.symbol || listed.symbol,
      assetName: details.name || listed.name,
      mintAddress,
      onchainPriceUsd,
      referencePriceUsd,
      spreadPct: ((onchainPriceUsd - referencePriceUsd) / referencePriceUsd) * 100,
      topPoolLiquidityUsd: poolLiquidity,
      marketStatus: 'available' as const,
    }
  })

  return cached
}
