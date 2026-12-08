export interface HealthResponse {
  status: 'ok'
  timestamp: string
  network: 'solana'
}

export interface ApiSuccess<T> {
  data: T
  cachedAt: string
  ttlSeconds: number
  network: 'solana'
  attribution: {
    text: 'Data powered by CoinGecko API'
    url: 'https://www.coingecko.com'
  }
}

export interface ApiError {
  error: { code: string; message: string }
  network: 'solana'
  attribution: {
    text: 'Data powered by CoinGecko API'
    url: 'https://www.coingecko.com'
  }
}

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
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH'
  reasons: string[]
}

export type FiatCurrency = 'USD' | 'NGN' | 'EUR' | 'GBP' | 'PHP' | 'MYR' | 'CAD'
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

export interface WalletPortfolio {
  walletAddress: string
  totalValueUsd: number
  totalValueFiat: number
  fiatCurrency: FiatCurrency
  realisedPnlUsd: number
  unrealisedPnlUsd: number
  topMovers: { address: string; symbol: string; changePct24h: number }[]
  holdings: {
    address: string
    name: string
    symbol: string
    balance: string
    valueUsd: number
    valueFiat: number
    priceUsd: number | null
    changePct24h: number | null
    liquidityUsd: number
    liquidityStatus: LiquidityStatus
  }[]
}
