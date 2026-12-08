import Fastify from 'fastify'
import './coingecko/client.js'
import { env } from './config.js'
import { healthRoute } from './routes/health.js'

const app = Fastify({ logger: true })

await app.register(healthRoute)

try {
  await app.listen({ host: '0.0.0.0', port: env.PORT })
} catch (error) {
  app.log.error(error, 'Backend failed to start')
  process.exitCode = 1
  await app.close()
}
