import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { coingecko } from '../coingecko/client.js'
import { createApiErrorEnvelope, createSuccessEnvelope } from '../lib/envelope.js'
import { FiatQuoteDataUnavailableError, createFiatQuote, SUPPORTED_FIAT } from '../services/fiatQuoteService.js'

const querySchema = z.object({
  fiat: z.enum(SUPPORTED_FIAT),
  amount: z.coerce.number().finite().positive(),
  tokenMint: z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/),
})

export const fiatQuoteRoute: FastifyPluginAsync = async (app) => {
  app.get('/api/fiat-quote', async (request, reply) => {
    const parsed = querySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.code(400).send(createApiErrorEnvelope('INVALID_REQUEST', 'Provide a supported fiat code, positive amount, and valid Solana token mint.'))
    }

    try {
      const value = await createFiatQuote(parsed.data.fiat, parsed.data.amount, parsed.data.tokenMint, coingecko)
      return createSuccessEnvelope({ value, cachedAt: value.quotedAt, ttlSeconds: 20 })
    } catch (error) {
      if (error instanceof FiatQuoteDataUnavailableError) {
        return reply.code(502).send(createApiErrorEnvelope('QUOTE_DATA_UNAVAILABLE', error.message))
      }
      throw error
    }
  })
}
