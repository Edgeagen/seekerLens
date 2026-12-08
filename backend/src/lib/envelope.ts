import { APIError } from '@coingecko/coingecko-typescript'
import type { CachedValue } from '../middleware/cache.js'

export const NETWORK = 'solana' as const

export const COINGECKO_ATTRIBUTION = {
  text: 'Data powered by CoinGecko API',
  url: 'https://www.coingecko.com',
} as const

export interface ApiSuccessEnvelope<T> {
  data: T
  cachedAt: string
  ttlSeconds: number
  network: typeof NETWORK
  attribution: typeof COINGECKO_ATTRIBUTION
}

export interface ApiErrorEnvelope {
  error: {
    code: string
    message: string
  }
  network: typeof NETWORK
  attribution: typeof COINGECKO_ATTRIBUTION
}

export interface NormalizedUpstreamError {
  statusCode: 404 | 429 | 502
  body: ApiErrorEnvelope
}

export function createSuccessEnvelope<T>(cached: CachedValue<T>): ApiSuccessEnvelope<T> {
  return {
    data: cached.value,
    cachedAt: cached.cachedAt,
    ttlSeconds: cached.ttlSeconds,
    network: NETWORK,
    attribution: COINGECKO_ATTRIBUTION,
  }
}

export function createApiErrorEnvelope(code: string, message: string): ApiErrorEnvelope {
  return {
    error: { code, message },
    network: NETWORK,
    attribution: COINGECKO_ATTRIBUTION,
  }
}

export function normalizeUpstreamError(error: unknown): NormalizedUpstreamError {
  const status = error instanceof APIError ? error.status : undefined

  if (status === 404) {
    return {
      statusCode: 404,
      body: createApiErrorEnvelope('UPSTREAM_NOT_FOUND', 'The requested resource was not found.'),
    }
  }

  if (status === 429) {
    return {
      statusCode: 429,
      body: createApiErrorEnvelope('UPSTREAM_RATE_LIMITED', 'The data provider is rate limiting requests.'),
    }
  }

  return {
    statusCode: 502,
    body: createApiErrorEnvelope('UPSTREAM_ERROR', 'The data provider could not complete the request.'),
  }
}
