import tokenSource from '../shared/design-tokens.json'

export const designTokens = tokenSource

export const semanticColors = {
  canvas: designTokens.color.canvas,
  surface: designTokens.color.surface,
  raisedSurface: designTokens.color.surfaceRaised,
  hudGlass: designTokens.color.hudGlass,
  border: designTokens.color.border,
  borderStrong: designTokens.color.borderStrong,
  primary: designTokens.color.textPrimary,
  secondary: designTokens.color.textSecondary,
  muted: designTokens.color.textMuted,
  decorativeMuted: designTokens.color.decorativeMuted,
  action: designTokens.color.mint,
  telemetry: designTokens.color.cyan,
  caution: designTokens.color.amber,
  danger: designTokens.color.crimson,
  focus: designTokens.color.focus,
} as const

export const typeStyles = {
  display: {
    fontSize: designTokens.font.displaySize,
    letterSpacing: designTokens.font.displayTracking,
    fontWeight: '700' as const,
  },
  title: { fontSize: designTokens.font.titleSize, fontWeight: '600' as const },
  body: { fontSize: designTokens.font.bodySize, lineHeight: designTokens.font.lineHeightBody },
  label: { fontSize: designTokens.font.labelSize, fontWeight: '600' as const },
  caption: { fontSize: designTokens.font.captionSize },
  numeric: { fontFamily: designTokens.font.monoNative, fontVariant: ['tabular-nums'] as const },
} as const
