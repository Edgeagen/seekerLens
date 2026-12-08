import type { FastifyInstance } from 'fastify'
import { createApiErrorEnvelope } from '../lib/envelope.js'

export const API_RATE_LIMIT = 60
export const API_RATE_WINDOW_MS = 60_000

export interface RateLimitDecision {
  allowed: boolean
  limit: number
  remaining: number
  retryAfterSeconds: number
}

export class SlidingWindowRateLimiter {
  private readonly requestsByClient = new Map<string, number[]>()
  private checks = 0

  constructor(
    readonly limit = API_RATE_LIMIT,
    readonly windowMs = API_RATE_WINDOW_MS,
  ) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError('limit must be a positive integer')
    }
    if (!Number.isInteger(windowMs) || windowMs < 1) {
      throw new RangeError('windowMs must be a positive integer')
    }
  }

  check(clientId: string, now = Date.now()): RateLimitDecision {
    if (!clientId.trim()) throw new Error('clientId must not be empty')

    const cutoff = now - this.windowMs
    const recent = (this.requestsByClient.get(clientId) ?? []).filter((timestamp) => timestamp > cutoff)
    const oldest = recent[0]
    const retryAfterSeconds = oldest === undefined ? 0 : Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1_000))

    this.checks += 1
    if (this.checks % 128 === 0) this.pruneExpired(cutoff)

    if (recent.length >= this.limit) {
      this.requestsByClient.set(clientId, recent)
      return { allowed: false, limit: this.limit, remaining: 0, retryAfterSeconds }
    }

    recent.push(now)
    this.requestsByClient.set(clientId, recent)
    return {
      allowed: true,
      limit: this.limit,
      remaining: this.limit - recent.length,
      retryAfterSeconds: 0,
    }
  }

  private pruneExpired(cutoff: number) {
    for (const [clientId, timestamps] of this.requestsByClient) {
      const recent = timestamps.filter((timestamp) => timestamp > cutoff)
      if (recent.length === 0) this.requestsByClient.delete(clientId)
      else this.requestsByClient.set(clientId, recent)
    }
  }
}

export function registerApiRateLimit(
  app: FastifyInstance,
  limiter = new SlidingWindowRateLimiter(),
) {
  app.addHook('onRequest', async (request, reply) => {
    if (!request.url.startsWith('/api/')) return

    const decision = limiter.check(request.ip)
    reply.header('RateLimit-Limit', decision.limit)
    reply.header('RateLimit-Remaining', decision.remaining)

    if (decision.allowed) return

    reply.header('Retry-After', decision.retryAfterSeconds)
    return reply.code(429).send(
      createApiErrorEnvelope('RATE_LIMITED', 'Too many requests. Try again shortly.'),
    )
  })
}
