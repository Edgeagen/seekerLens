import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { coingecko } from '../coingecko/client.js'
import { createApiErrorEnvelope, createSuccessEnvelope } from '../lib/envelope.js'
import { getTokenSecurity, TokenDataUnavailableError } from '../services/tokenService.js'

const base58Mint = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)

export const tokenRoute: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { mint: string } }>('/api/token/:mint', async (request, reply) => {
    const parsed = base58Mint.safeParse(request.params.mint)
    if (!parsed.success) {
      return reply.code(400).send(createApiErrorEnvelope('INVALID_MINT', 'The Solana token mint address is invalid.'))
    }

    try {
      return createSuccessEnvelope(await getTokenSecurity(parsed.data, coingecko))
    } catch (error) {
      if (error instanceof TokenDataUnavailableError) {
        return reply.code(502).send(createApiErrorEnvelope('TOKEN_DATA_UNAVAILABLE', error.message))
      }
      throw error
    }
  })
}
