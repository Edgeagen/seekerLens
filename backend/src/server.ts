import Fastify from 'fastify'
import { APIError } from '@coingecko/coingecko-typescript'
import './coingecko/client.js'
import { env } from './config.js'
import { createApiErrorEnvelope, normalizeUpstreamError } from './lib/envelope.js'
import { registerApiRateLimit } from './middleware/rateLimit.js'
import { healthRoute } from './routes/health.js'
import { rwaRoute } from './routes/rwa.js'
import { tokenRoute } from './routes/token.js'
import { fiatQuoteRoute } from './routes/fiatQuote.js'
import { walletRoute } from './routes/wallet.js'

const app = Fastify({ logger: true })

registerApiRateLimit(app)

app.setErrorHandler((error, request, reply) => {
  const isApiRequest = request.url.startsWith('/api/')
  const errorName = error instanceof Error ? error.name : 'UnknownError'
  const errorStatusCode =
    typeof error === 'object' && error !== null && 'statusCode' in error &&
    typeof error.statusCode === 'number'
      ? error.statusCode
      : undefined

  if (isApiRequest && error instanceof APIError) {
    const normalized = normalizeUpstreamError(error)
    request.log.warn(
      { statusCode: normalized.statusCode, code: normalized.body.error.code },
      'CoinGecko upstream request failed',
    )
    return reply.code(normalized.statusCode).send(normalized.body)
  }

  const statusCode = isApiRequest && errorStatusCode && errorStatusCode >= 400 && errorStatusCode < 500
    ? errorStatusCode
    : 500
  const code = statusCode === 404
    ? 'NOT_FOUND'
    : statusCode === 400
      ? 'INVALID_REQUEST'
      : statusCode < 500
        ? 'REQUEST_ERROR'
        : 'INTERNAL_ERROR'
  const message = statusCode < 500
    ? statusCode === 404 ? 'The requested resource was not found.' : 'The request was invalid.'
    : 'The request could not be completed.'
  const body = isApiRequest
    ? createApiErrorEnvelope(code, message)
    : { statusCode: 500, error: 'Internal Server Error', message: 'Internal Server Error' }

  request.log.error({ errorName, statusCode }, 'Request failed')
  return reply.code(statusCode).send(body)
})

app.setNotFoundHandler((request, reply) => {
  if (request.url.startsWith('/api/')) {
    return reply.code(404).send(createApiErrorEnvelope('NOT_FOUND', 'The requested resource was not found.'))
  }
  return reply.code(404).send({ statusCode: 404, error: 'Not Found', message: 'Route not found' })
})

await app.register(healthRoute)
await app.register(rwaRoute)
await app.register(tokenRoute)
await app.register(fiatQuoteRoute)
await app.register(walletRoute)

try {
  await app.listen({ host: '0.0.0.0', port: env.PORT })
} catch (error) {
  app.log.error(error, 'Backend failed to start')
  process.exitCode = 1
  await app.close()
}
