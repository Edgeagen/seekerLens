import { describe, expect, it } from 'vitest'
import { scoreTokenRisk } from './riskScorer.js'

const baseline = {
  honeypot: false as const,
  liquidityUsd: 100_000,
  top10HolderPct: 10,
  mintAuthority: 'revoked' as const,
  freezeAuthority: 'revoked' as const,
}

describe('scoreTokenRisk', () => {
  it('returns LOW when available signals have no configured risk conditions', () => {
    expect(scoreTokenRisk(baseline).riskLevel).toBe('LOW')
  })

  it.each([
    [{ ...baseline, honeypot: true }, 'HIGH'],
    [{ ...baseline, liquidityUsd: 4_999 }, 'HIGH'],
    [{ ...baseline, top10HolderPct: 60 }, 'HIGH'],
    [{ ...baseline, liquidityUsd: 24_999 }, 'MEDIUM'],
    [{ ...baseline, top10HolderPct: 30 }, 'MEDIUM'],
    [{ ...baseline, mintAuthority: 'active' }, 'MEDIUM'],
    [{ ...baseline, freezeAuthority: 'active' }, 'MEDIUM'],
    [{ ...baseline, top10HolderPct: null }, 'MEDIUM'],
  ] as const)('scores risk signals deterministically', (signals, expected) => {
    expect(scoreTokenRisk(signals).riskLevel).toBe(expected)
  })

  it('prioritizes HIGH and preserves all applicable plain-language reasons', () => {
    const result = scoreTokenRisk({ ...baseline, honeypot: true, liquidityUsd: 1_000, freezeAuthority: 'active' })
    expect(result.riskLevel).toBe('HIGH')
    expect(result.reasons).toEqual(expect.arrayContaining([
      'CoinGecko flags this token as a honeypot.',
      'Available pool liquidity is below $5,000.',
      'The token freeze authority is still active.',
    ]))
  })
})
