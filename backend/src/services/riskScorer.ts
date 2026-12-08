export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH'

export interface RiskSignals {
  honeypot: boolean | 'unknown'
  liquidityUsd: number | null
  top10HolderPct: number | null
  mintAuthority: 'revoked' | 'active' | 'unknown'
  freezeAuthority: 'revoked' | 'active' | 'unknown'
}

export interface RiskAssessment {
  riskLevel: RiskLevel
  reasons: string[]
}

export function scoreTokenRisk(signals: RiskSignals): RiskAssessment {
  const high: string[] = []
  const medium: string[] = []

  if (signals.honeypot === true) high.push('CoinGecko flags this token as a honeypot.')
  if (signals.liquidityUsd !== null && signals.liquidityUsd < 5_000) {
    high.push('Available pool liquidity is below $5,000.')
  } else if (signals.liquidityUsd !== null && signals.liquidityUsd < 25_000) {
    medium.push('Available pool liquidity is below $25,000.')
  }
  if (signals.top10HolderPct !== null && signals.top10HolderPct >= 60) {
    high.push('The top 10 holders control at least 60% of the supply.')
  } else if (signals.top10HolderPct !== null && signals.top10HolderPct >= 30) {
    medium.push('The top 10 holders control at least 30% of the supply.')
  }
  if (signals.mintAuthority === 'active') medium.push('The token mint authority is still active.')
  if (signals.freezeAuthority === 'active') medium.push('The token freeze authority is still active.')
  if (signals.honeypot === 'unknown') medium.push('Honeypot status could not be verified.')
  if (signals.liquidityUsd === null) medium.push('Pool liquidity data is unavailable.')
  if (signals.top10HolderPct === null) medium.push('Top-holder concentration data is unavailable.')
  if (signals.mintAuthority === 'unknown') medium.push('Mint authority status could not be verified.')
  if (signals.freezeAuthority === 'unknown') medium.push('Freeze authority status could not be verified.')

  if (high.length) return { riskLevel: 'HIGH', reasons: high.concat(medium) }
  if (medium.length) return { riskLevel: 'MEDIUM', reasons: medium }
  return {
    riskLevel: 'LOW',
    reasons: ['No configured high-risk signals were found; this is not a guarantee of safety.'],
  }
}
