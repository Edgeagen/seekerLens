import Fastify from 'fastify'
import { coingecko } from './coingecko/client.js'
import { env } from './config.js'
import { registerApiErrorHandlers } from './lib/errorHandlers.js'
import { registerApiRateLimit } from './middleware/rateLimit.js'
import { healthRoute } from './routes/health.js'
import { rwaRoute } from './routes/rwa.js'
import { tokenRoute } from './routes/token.js'
import { fiatQuoteRoute } from './routes/fiatQuote.js'
import { walletRoute } from './routes/wallet.js'
import { registerPriceRelay } from './ws/priceRelay.js'

const app = Fastify({ logger: true })
const priceRelay = registerPriceRelay(app.server, env.COINGECKO_API_KEY, async (raw) => {
  const message = JSON.parse(raw) as { command?: string; identifier?: string; data?: string }
  if (message.command !== 'message' || !message.identifier || !message.data) return null
  const identifier = JSON.parse(message.identifier) as { channel?: string }
  const data = JSON.parse(message.data) as Record<string, unknown>
  if (identifier.channel === 'CGSimplePrice' && Array.isArray(data.coin_id)) {
    return coingecko.simple.price.get({
      ids: data.coin_id.join(','),
      vs_currencies: Array.isArray(data.vs_currencies) ? data.vs_currencies.join(',') : 'usd',
      include_24hr_change: true,
      include_last_updated_at: true,
    })
  }
  if (identifier.channel === 'OnchainSimpleTokenPrice' && Array.isArray(data['network_id:token_addresses'])) {
    const addresses = (data['network_id:token_addresses'] as string[])
      .map((item) => item.split(':').at(-1))
      .filter((item): item is string => Boolean(item))
    return coingecko.onchain.simple.networks.tokenPrice.getAddresses(addresses.join(','), {
      network: 'solana', include_24hr_price_change: true, include_total_reserve_in_usd: true,
    })
  }
  return null
})
app.addHook('onClose', async () => priceRelay.close())

registerApiRateLimit(app)

registerApiErrorHandlers(app)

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
