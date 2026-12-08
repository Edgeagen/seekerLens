import { describe, expect, it, vi } from 'vitest'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { WebSocket, WebSocketServer } from 'ws'
import { isSupportedSubscription, normalizeRestEvents, reconnectDelay, registerPriceRelay } from './priceRelay.js'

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

  it('normalizes both REST response contracts into CoinGecko C1/G1 stream events', () => {
    expect(normalizeRestEvents('CGSimplePrice', { bitcoin: { usd: 12, usd_24h_change: 2 } })).toEqual([
      { c: 'C1', i: 'bitcoin', p: 12, pp: 2, m: undefined, v: undefined, t: undefined },
    ])
    expect(normalizeRestEvents('OnchainSimpleTokenPrice', { data: { attributes: {
      token_prices: { Mint: '2' }, h24_price_change_percentage: { Mint: '1' },
      total_reserve_in_usd: { Mint: '5000' },
    } } })).toEqual([
      { c: 'G1', i: 'solana:Mint', p: '2', pp: '1', r: '5000', tr: '5000', t: undefined },
    ])
  })
})

it('emits actual REST fallback data while the upstream stream is unavailable', async () => {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected TCP server address')
  const relay = registerPriceRelay(server, 'test-key', async () => ({ 'usd-coin': { usd: 1 } }), {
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
  expect(JSON.parse(fallbackRaw.toString())).toMatchObject({ c: 'C1', i: 'usd-coin', p: 1 })
  client.close()
  await relay.close()
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

it('authenticates upstream, forwards subscriptions, and replays them after reconnect', async () => {
  const upstreamHttp = createServer()
  const upstreamWss = new WebSocketServer({ server: upstreamHttp })
  upstreamHttp.listen(0, '127.0.0.1')
  await once(upstreamHttp, 'listening')
  const upstreamAddress = upstreamHttp.address()
  if (!upstreamAddress || typeof upstreamAddress === 'string') throw new Error('Expected upstream address')

  const relayHttp = createServer()
  relayHttp.listen(0, '127.0.0.1')
  await once(relayHttp, 'listening')
  const relayAddress = relayHttp.address()
  if (!relayAddress || typeof relayAddress === 'string') throw new Error('Expected relay address')

  const connections: Array<{ socket: WebSocket; key: string | undefined; messages: string[] }> = []
  upstreamWss.on('connection', (socket, request) => {
    const connection = { socket, key: request.headers['x-cg-pro-api-key'] as string | undefined, messages: [] as string[] }
    connections.push(connection)
    socket.on('message', (message) => connection.messages.push(message.toString()))
  })
  const relay = registerPriceRelay(relayHttp, 'sentinel-test-key', async () => ({}), {
    upstreamUrl: `ws://127.0.0.1:${upstreamAddress.port}`,
    fallbackIntervalMs: 10_000,
  })
  const upstreamConnected = once(upstreamWss, 'connection')
  const client = new WebSocket(`ws://127.0.0.1:${relayAddress.port}/ws/prices`)
  await once(client, 'open')
  await upstreamConnected
  expect(connections[0].key).toBe('sentinel-test-key')

  const subscribe = JSON.stringify({ command: 'subscribe', identifier: JSON.stringify({ channel: 'CGSimplePrice' }) })
  const setTokens = JSON.stringify({ command: 'message', identifier: JSON.stringify({ channel: 'CGSimplePrice' }), data: JSON.stringify({ coin_id: ['bitcoin'], action: 'set_tokens' }) })
  client.send(subscribe)
  client.send(setTokens)
  await vi.waitFor(() => expect(connections[0].messages).toEqual([subscribe, setTokens]))

  const reconnected = once(upstreamWss, 'connection')
  connections[0].socket.terminate()
  await reconnected
  await vi.waitFor(() => expect(connections[1].messages).toEqual([subscribe, setTokens]), { timeout: 2_000 })
  expect(connections[1].key).toBe('sentinel-test-key')
  client.close()
  await relay.close()
  await new Promise<void>((resolve) => relayHttp.close(() => resolve()))
  await new Promise<void>((resolve) => upstreamWss.close(() => upstreamHttp.close(() => resolve())))
})
