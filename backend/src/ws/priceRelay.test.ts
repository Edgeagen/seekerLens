import { describe, expect, it } from 'vitest'
import { isSupportedSubscription, reconnectDelay } from './priceRelay.js'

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
