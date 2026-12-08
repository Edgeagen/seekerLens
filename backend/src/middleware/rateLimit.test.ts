import Fastify from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'
import { registerApiRateLimit, SlidingWindowRateLimiter } from './rateLimit.js'

describe('SlidingWindowRateLimiter', () => {
  it('enforces the rolling limit and allows requests after the window resets', () => {
    const limiter = new SlidingWindowRateLimiter(2, 1_000)
    expect(limiter.check('client', 0)).toMatchObject({ allowed: true, remaining: 1 })
    expect(limiter.check('client', 500)).toMatchObject({ allowed: true, remaining: 0 })
    expect(limiter.check('client', 999)).toMatchObject({ allowed: false, retryAfterSeconds: 1 })
    expect(limiter.check('client', 1_000)).toMatchObject({ allowed: true, remaining: 0 })
  })
})

describe('API rate-limit hook', () => {
  const apps: ReturnType<typeof Fastify>[] = []
  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()))
  })

  it('limits /api routes while leaving health and other routes unaffected', async () => {
    const app = Fastify()
    apps.push(app)
    registerApiRateLimit(app, new SlidingWindowRateLimiter(1, 60_000))
    app.get('/api/data', async () => ({ ok: true }))
    app.get('/health', async () => ({ status: 'ok' }))

    expect((await app.inject('/api/data')).statusCode).toBe(200)
    const limited = await app.inject('/api/data')
    expect(limited.statusCode).toBe(429)
    expect(limited.headers['retry-after']).toBeDefined()
    expect(limited.json()).toMatchObject({ error: { code: 'RATE_LIMITED' }, network: 'solana' })
    expect((await app.inject('/health')).statusCode).toBe(200)
  })
})
