import { describe, expect, it } from 'vitest'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { WebSocket, WebSocketServer } from 'ws'
import { isSupportedSubscription, reconnectDelay, registerPriceRelay } from './priceRelay.js'

describe('price relay protocol helpers', () => {
  it('accepts CoinGecko subscribe and data messages for supported channels only', () => {
    expect(isSupportedSubscription(JSON.stringify({ command: 'subscribe', identifier: '{"channel":"CGSimplePrice"}' }))).toBe(true)
    expect(isSupportedSubscription(JSON.stringify({ command: 'message', identifier: '{"channel":"OnchainSimpleTokenPrice"}', data: '{"action":"set_tokens"}' }))).toBe(true)
    expect(isSupportedSubscription(JSON.stringify({ command: 'subscribe', identifier: '{"channel":"OnchainTrade"}' }))).toBe(false)
    expect(isSupportedSubscription('{bad json')).toBe(false)
  })

  it('uses bounded exponential reconnect delays', () => {
    expect(reconnectDelay(1)).toBe(500)
    expect(reconnectDelay(2)).toBe(1_000)
    expect(reconnectDelay(20)).toBe(30_000)
  })
})

it('emits actual REST fallback data while the upstream stream is unavailable', async () => {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected TCP server address')
  const relay = registerPriceRelay(server, 'test-key', async () => ({ price: 1 }), {
    upstreamUrl: `ws://127.0.0.1:${address.port + 1}`,
    fallbackIntervalMs: 100,
  })
  const client = new WebSocket(`ws://127.0.0.1:${address.port}/ws/prices`)
  await once(client, 'open')
  const message = once(client, 'message')
  client.send(JSON.stringify({
    command: 'message',
    identifier: JSON.stringify({ channel: 'CGSimplePrice' }),
    data: JSON.stringify({ coin_id: ['usd-coin'], action: 'set_tokens' }),
  }))
  const [raw] = await message
  expect(JSON.parse(raw.toString())).toMatchObject({ type: 'stream_status', status: 'rest_fallback' })
  const fallback = once(client, 'message')
  const [fallbackRaw] = await fallback
  expect(JSON.parse(fallbackRaw.toString())).toMatchObject({ type: 'rest_fallback', data: { price: 1 } })
  client.close()
  await relay.close()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})
