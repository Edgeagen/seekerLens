import { afterEach, describe, expect, it, vi } from 'vitest'
import { getFiatQuote, getHealth, getRwa, ProxyApiError, requestProxy, warmUpProxy } from './client'

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('mobile backend proxy client', () => {
  it('requests typed health and data endpoints using the configured backend URL', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ status: 'ok', timestamp: 'now', network: 'solana' }))
    await expect(getHealth({ fetchImpl })).resolves.toMatchObject({ status: 'ok', network: 'solana' })

    const requestedUrls: string[] = []
    const rwaFetch: typeof fetch = async (input) => {
      requestedUrls.push(String(input))
      return jsonResponse({ data: {}, cachedAt: 'now', ttlSeconds: 20, network: 'solana', attribution: {} })
    }
    await getRwa('tokenized stock', { fetchImpl: rwaFetch })
    expect(requestedUrls[0]).toMatch(/\/api\/rwa\/tokenized%20stock$/)

    const quoteFetch: typeof fetch = async (input) => {
      requestedUrls.push(String(input))
      return jsonResponse({ data: {}, cachedAt: 'now', ttlSeconds: 20, network: 'solana', attribution: {} })
    }
    await getFiatQuote('NGN', 2500, 'mint', { fetchImpl: quoteFetch })
    expect(requestedUrls[1]).toMatch(/\/api\/fiat-quote\?fiat=NGN&amount=2500&tokenMint=mint$/)
  })

  it('retries transient failures with a bounded attempt count', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(jsonResponse({ status: 'ok', timestamp: 'now', network: 'solana' }))
    await expect(getHealth({ fetchImpl, retries: 1, retryDelayMs: 0 })).resolves.toMatchObject({ status: 'ok' })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('does not retry client errors and returns the structured backend error', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ error: { code: 'INVALID_MINT', message: 'Invalid mint.' } }, 400),
    )
    await expect(requestProxy('api/token/invalid', { fetchImpl, retries: 3, retryDelayMs: 0 })).rejects.toMatchObject<
      Partial<ProxyApiError>
    >({ code: 'INVALID_MINT', statusCode: 400 })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('times out a hung request and bounds retry attempts', async () => {
    vi.useFakeTimers()
    const fetchImpl: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
      })
    const pending = requestProxy('health', { fetchImpl, timeoutMs: 50, retries: 1, retryDelayMs: 0 })
    const rejected = expect(pending).rejects.toMatchObject({ code: 'TIMEOUT' })
    await vi.advanceTimersByTimeAsync(150)
    await rejected
  })

  it('keeps startup warm-up silent and retries once before reporting availability', async () => {
    const fetchImpl = vi
      .fn()
      .mockRejectedValueOnce(new Error('backend waking'))
      .mockResolvedValueOnce(jsonResponse({ status: 'ok', timestamp: 'now', network: 'solana' }))
    await expect(warmUpProxy({ fetchImpl, retries: 1, retryDelayMs: 0 })).resolves.toBe(true)
    expect(fetchImpl).toHaveBeenCalledTimes(2)

    const unavailable = vi.fn(async () => jsonResponse({ status: 'unavailable' }, 503))
    await expect(warmUpProxy({ fetchImpl: unavailable, retries: 0 })).resolves.toBe(false)
  })
})
