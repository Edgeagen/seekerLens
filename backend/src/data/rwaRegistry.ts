export const RWA_ALIASES = {
  NVDA: 'NVDA',
  AAPL: 'AAPL',
  XAUT: 'XAUT',
  SPY: 'SPY',
} as const

export type RwaAlias = keyof typeof RWA_ALIASES

export function normalizeRwaId(value: string): string {
  return value.trim().toUpperCase()
}

export function isRwaAlias(value: string): value is RwaAlias {
  return Object.hasOwn(RWA_ALIASES, value)
}

export function isRwaId(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(value)
}
