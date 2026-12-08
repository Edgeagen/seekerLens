import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { coingecko } from '../coingecko/client.js'
import { createApiErrorEnvelope, createSuccessEnvelope } from '../lib/envelope.js'
import { LIVE_DATA_TTL_SECONDS } from '../middleware/cache.js'
import { SUPPORTED_FIAT, type FiatCurrency } from '../services/fiatQuoteService.js'
import { getWalletPortfolio } from '../services/walletService.js'

const addressSchema = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/)
const querySchema = z.object({ fiat: z.enum(SUPPORTED_FIAT).default('USD') })

export const walletRoute: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { address: string }; Querystring: { fiat?: FiatCurrency } }>('/api/wallet/:address', async (request, reply) => {
    const address = addressSchema.safeParse(request.params.address)
    const query = querySchema.safeParse(request.query)
    if (!address.success || !query.success) {
      return reply.code(400).send(createApiErrorEnvelope('INVALID_REQUEST', 'Provide a valid Solana wallet address and supported fiat currency.'))
    }
    try {
      return createSuccessEnvelope(await getWalletPortfolio(address.data, query.data.fiat, coingecko))
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'status' in error && error.status === 404) {
        return createSuccessEnvelope({
          value: { walletAddress: address.data, totalValueUsd: 0, totalValueFiat: 0, fiatCurrency: query.data.fiat,
            realisedPnlUsd: 0, unrealisedPnlUsd: 0, topMovers: [], holdings: [] },
          cachedAt: new Date().toISOString(), ttlSeconds: LIVE_DATA_TTL_SECONDS,
        })
      }
      throw error
    }
  })
}
