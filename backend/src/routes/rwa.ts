import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { coingecko } from '../coingecko/client.js'
import { createApiErrorEnvelope, createSuccessEnvelope } from '../lib/envelope.js'
import { RwaDataUnavailableError, RwaNotFoundError, getRwaComparison } from '../services/rwaService.js'

const paramsSchema = z.object({ id: z.string().trim().min(1).max(100) })

export const rwaRoute: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { id: string } }>('/api/rwa/:id', async (request, reply) => {
    const parsed = paramsSchema.safeParse(request.params)
    if (!parsed.success) {
      return reply.code(400).send(createApiErrorEnvelope('INVALID_REQUEST', 'The RWA identifier is invalid.'))
    }

    try {
      const value = await getRwaComparison(parsed.data.id, coingecko)
      return createSuccessEnvelope(value)
    } catch (error) {
      if (error instanceof RwaNotFoundError) {
        return reply.code(404).send(createApiErrorEnvelope('NOT_FOUND', 'The requested RWA was not found.'))
      }
      if (error instanceof RwaDataUnavailableError) {
        return reply.code(502).send(createApiErrorEnvelope('MARKET_DATA_UNAVAILABLE', error.message))
      }
      throw error
    }
  })
}
