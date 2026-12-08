import { afterEach, describe, expect, it, vi } from 'vitest'
import { InMemoryTtlCache } from './cache.js'

afterEach(() => vi.useRealTimers())

describe('InMemoryTtlCache', () => {
  it('returns cached values until their TTL expires', async () => {
    vi.useFakeTimers()
    const cache = new InMemoryTtlCache()
    const loader = vi.fn(async () => ({ value: 1 }))

    const first = await cache.getOrLoad('price', 20, loader)
    const hit = await cache.getOrLoad('price', 20, loader)
    expect(hit).toBe(first)
    expect(loader).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(20_000)
    const refreshed = await cache.getOrLoad('price', 20, loader)
    expect(refreshed).not.toBe(first)
    expect(loader).toHaveBeenCalledTimes(2)
  })

  it('deduplicates concurrent misses and does not cache failures', async () => {
    const cache = new InMemoryTtlCache()
    let resolveLoader!: (value: string) => void
    const loader = vi.fn(() => new Promise<string>((resolve) => { resolveLoader = resolve }))
    const first = cache.getOrLoad('shared', 20, loader)
    const second = cache.getOrLoad('shared', 20, loader)
    await Promise.resolve()
    resolveLoader('result')
    expect(await first).toEqual(await second)
    expect(loader).toHaveBeenCalledTimes(1)

    const failing = vi.fn().mockRejectedValueOnce(new Error('failure')).mockResolvedValue('recovered')
    await expect(cache.getOrLoad('failure', 20, failing)).rejects.toThrow('failure')
    await expect(cache.getOrLoad('failure', 20, failing)).resolves.toMatchObject({ value: 'recovered' })
  })

  it('evicts least recently used entries and prunes expired entries', async () => {
    vi.useFakeTimers()
    const cache = new InMemoryTtlCache(2)
    await cache.getOrLoad('a', 20, async () => 'a')
    await cache.getOrLoad('b', 20, async () => 'b')
    await cache.getOrLoad('a', 20, async () => 'unused') // make a most recently used
    await cache.getOrLoad('c', 20, async () => 'c')
    expect(cache.size).toBe(2)
    const loadB = vi.fn(async () => 'new-b')
    await cache.getOrLoad('b', 20, loadB)
    expect(loadB).toHaveBeenCalledOnce()

    vi.advanceTimersByTime(20_000)
    await cache.getOrLoad('d', 20, async () => 'd')
    expect(cache.size).toBe(1)
  })
})
