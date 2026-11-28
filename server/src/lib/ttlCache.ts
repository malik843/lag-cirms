interface CacheEntry<V> {
  value: V
  expiresAt: number
}

export class TtlCache<K, V> {
  private readonly store = new Map<K, CacheEntry<V>>()
  private readonly ttlMs: number
  private readonly maxEntries: number

  constructor(ttlMs = 3 * 60 * 1000, maxEntries = 200) {
    this.ttlMs = ttlMs
    this.maxEntries = maxEntries
  }

  get(key: K): V | undefined {
    const entry = this.store.get(key)
    if (!entry) return undefined

    if (Date.now() >= entry.expiresAt) {
      this.store.delete(key)
      return undefined
    }

    return entry.value
  }

  set(key: K, value: V): void {
    if (this.store.has(key)) {
      this.store.delete(key)
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey)
      }
    }

    this.store.set(key, {
      value,
      expiresAt: Date.now() + this.ttlMs,
    })
  }
}
