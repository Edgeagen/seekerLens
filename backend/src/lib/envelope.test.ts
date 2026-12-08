import { APIError } from '@coingecko/coingecko-typescript'
import { describe, expect, it } from 'vitest'
import {
  COINGECKO_ATTRIBUTION,
  createApiErrorEnvelope,
  createSuccessEnvelope,
  normalizeUpstreamError,
} from './envelope.js'

describe('API envelopes', () => {
  it('includes cache metadata only in success responses', () => {
    expect(createSuccessEnvelope({
      value: { price: 1 },
      cachedAt: '2026-12-08T00:00:00.000Z',
      ttlSeconds: 20,
    })).toEqual({
      data: { price: 1 },
      cachedAt: '2026-12-08T00:00:00.000Z',
      ttlSeconds: 20,
      network: 'solana',
      attribution: COINGECKO_ATTRIBUTION,
    })
    expect(createApiErrorEnvelope('BAD_REQUEST', 'Invalid request.')).toEqual({
      error: { code: 'BAD_REQUEST', message: 'Invalid request.' },
      network: 'solana',
      attribution: COINGECKO_ATTRIBUTION,
    })
  })

  it.each([
    [404, 404, 'UPSTREAM_NOT_FOUND'],
    [429, 429, 'UPSTREAM_RATE_LIMITED'],
    [503, 502, 'UPSTREAM_ERROR'],
  ])('normalizes upstream status %i safely', (upstreamStatus, expectedStatus, expectedCode) => {
    const secret = 'do-not-leak-api-key'
    const error = new APIError(
      upstreamStatus,
      { message: secret, details: secret },
      secret,
      new Headers({ authorization: secret }),
    )

    const result = normalizeUpstreamError(error)
    expect(result.statusCode).toBe(expectedStatus)
    expect(result.body.error.code).toBe(expectedCode)
    expect(JSON.stringify(result)).not.toContain(secret)
  })
})
