export interface CachedValue<T> {
  value: T
  cachedAt: string
  ttlSeconds: number
}

interface CacheRecord {
  cached: CachedValue<unknown>
  expiresAt: number
}

export const LIVE_DATA_TTL_SECONDS = 20
export const SECURITY_METADATA_TTL_SECONDS = 300
export const DEFAULT_CACHE_MAX_ENTRIES = 1_000

export class InMemoryTtlCache {
  private readonly entries = new Map<string, CacheRecord>()
  private readonly inFlight = new Map<string, Promise<CachedValue<unknown>>>()

  constructor(private readonly maxEntries = DEFAULT_CACHE_MAX_ENTRIES) {
    if (!Number.isInteger(maxEntries) || maxEntries < 1) {
      throw new RangeError('maxEntries must be a positive integer')
    }
  }

  get size() {
    return this.entries.size
  }

  async getOrLoad<T>(key: string, ttlSeconds: number, loader: () => Promise<T>): Promise<CachedValue<T>> {
    if (!key.trim()) throw new Error('Cache key must not be empty')
    if (!Number.isFinite(ttlSeconds) || ttlSeconds <= 0) {
      throw new RangeError('ttlSeconds must be greater than zero')
    }

    const cached = this.read<T>(key)
    if (cached) return cached

    const pending = this.inFlight.get(key)
    if (pending) return pending as Promise<CachedValue<T>>

    const load = Promise.resolve()
      .then(loader)
      .then((value) => {
        const now = Date.now()
        const record: CacheRecord = {
          cached: { value, cachedAt: new Date(now).toISOString(), ttlSeconds },
          expiresAt: now + ttlSeconds * 1_000,
        }

        this.pruneExpired(now)
        this.entries.delete(key)
        while (this.entries.size >= this.maxEntries) {
          const oldestKey = this.entries.keys().next().value
          if (oldestKey === undefined) break
          this.entries.delete(oldestKey)
        }
        this.entries.set(key, record)
        return record.cached as CachedValue<T>
      })
      .finally(() => this.inFlight.delete(key))

    this.inFlight.set(key, load as Promise<CachedValue<unknown>>)
    return load
  }

  private read<T>(key: string): CachedValue<T> | undefined {
    const record = this.entries.get(key)
    if (!record) return undefined

    if (record.expiresAt <= Date.now()) {
      this.entries.delete(key)
      return undefined
    }

    // Reinsert to keep the Map ordered from least to most recently used.
    this.entries.delete(key)
    this.entries.set(key, record)
    return record.cached as CachedValue<T>
  }

  private pruneExpired(now: number) {
    for (const [key, record] of this.entries) {
      if (record.expiresAt <= now) this.entries.delete(key)
    }
  }
}
