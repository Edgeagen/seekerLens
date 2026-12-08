import type { Server } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'

export const UPSTREAM_PRICE_URL = 'wss://stream.coingecko.com/v1'
const ALLOWED_CHANNELS = new Set(['CGSimplePrice', 'OnchainSimpleTokenPrice'])

export function reconnectDelay(attempt: number): number {
  return Math.min(30_000, 500 * 2 ** Math.max(0, attempt - 1))
}

export function isSupportedSubscription(message: string): boolean {
  try {
    const value: unknown = JSON.parse(message)
    if (typeof value !== 'object' || value === null || !('command' in value)) return false
    if (value.command === 'subscribe' && 'identifier' in value && typeof value.identifier === 'string') {
      const identifier: unknown = JSON.parse(value.identifier)
      return typeof identifier === 'object' && identifier !== null && 'channel' in identifier &&
        typeof identifier.channel === 'string' && ALLOWED_CHANNELS.has(identifier.channel)
    }
    if (value.command === 'message' && 'identifier' in value && typeof value.identifier === 'string' && 'data' in value) {
      const identifier: unknown = JSON.parse(value.identifier)
      return typeof identifier === 'object' && identifier !== null && 'channel' in identifier &&
        typeof identifier.channel === 'string' && ALLOWED_CHANNELS.has(identifier.channel)
    }
    return false
  } catch {
    return false
  }
}

export function registerPriceRelay(
  server: Server,
  apiKey: string,
  restFallback: (message: string) => Promise<unknown>,
  options: { upstreamUrl?: string; fallbackIntervalMs?: number } = {},
) {
  const clients = new Set<WebSocket>()
  const wss = new WebSocketServer({ noServer: true })
  const upgrade = (request: import('node:http').IncomingMessage, socket: import('node:stream').Duplex, head: Buffer) => {
    if (new URL(request.url ?? '/', 'http://localhost').pathname !== '/ws/prices') return
    wss.handleUpgrade(request, socket, head, (client) => wss.emit('connection', client, request))
  }
  server.on('upgrade', upgrade)
  wss.on('connection', (client) => {
    clients.add(client)
    let upstream: WebSocket | undefined
    let retryTimer: NodeJS.Timeout | undefined
    let fallbackTimer: NodeJS.Timeout | undefined
    let attempt = 0
    let closed = false
    const subscriptions: string[] = []

    const startFallback = () => {
      if (fallbackTimer) return
      client.send(JSON.stringify({ type: 'stream_status', status: 'rest_fallback' }))
      const poll = async () => {
        for (const subscription of subscriptions) {
          try {
            const data = await restFallback(subscription)
            if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'rest_fallback', data }))
          } catch {
            if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'stream_status', status: 'rest_fallback_error' }))
          }
        }
      }
      void poll()
      fallbackTimer = setInterval(() => { void poll() }, options.fallbackIntervalMs ?? 15_000)
    }
    const connect = () => {
      if (closed) return
      upstream = new WebSocket(options.upstreamUrl ?? UPSTREAM_PRICE_URL, { headers: { 'x-cg-pro-api-key': apiKey } })
      upstream.on('open', () => {
        attempt = 0
        if (fallbackTimer) clearInterval(fallbackTimer)
        fallbackTimer = undefined
        for (const subscription of subscriptions) upstream?.send(subscription)
      })
      upstream.on('message', (data) => {
        if (client.readyState === WebSocket.OPEN) client.send(data.toString())
      })
      upstream.on('close', () => {
        if (closed) return
        startFallback()
        attempt += 1
        retryTimer = setTimeout(connect, reconnectDelay(attempt))
      })
      upstream.on('error', () => upstream?.close())
    }
    connect()

    client.on('message', (data) => {
      const message = data.toString()
      if (!isSupportedSubscription(message)) {
        client.send(JSON.stringify({ type: 'error', code: 'UNSUPPORTED_SUBSCRIPTION' }))
        return
      }
      const parsed = JSON.parse(message) as { command: string }
      if (parsed.command === 'message') subscriptions.push(message)
      if (upstream?.readyState === WebSocket.OPEN) upstream.send(message)
    })
    client.on('close', () => {
      closed = true
      clients.delete(client)
      if (retryTimer) clearTimeout(retryTimer)
      if (fallbackTimer) clearInterval(fallbackTimer)
      upstream?.close()
    })
  })

  return {
    close: async () => {
      server.off('upgrade', upgrade)
      for (const client of clients) client.close(1001, 'Server shutting down')
      await new Promise<void>((resolve) => wss.close(() => resolve()))
    },
  }
}
