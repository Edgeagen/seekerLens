import type { ReactNode } from 'react'
import { StyleSheet, Text, type StyleProp, type TextProps, type TextStyle } from 'react-native'
import { designTokens } from '@/constants/design-tokens'

export type TypographyVariant = 'display' | 'title' | 'body' | 'label' | 'caption' | 'numeric'
export type TypographyTone = 'primary' | 'secondary' | 'muted' | 'accent' | 'telemetry'

export interface TypographyProps extends Omit<TextProps, 'style' | 'children'> {
  children: ReactNode
  variant?: TypographyVariant
  tone?: TypographyTone
  style?: StyleProp<TextStyle>
}

const colorByTone = {
  primary: designTokens.color.textPrimary,
  secondary: designTokens.color.textSecondary,
  muted: designTokens.color.textMuted,
  accent: designTokens.color.mint,
  telemetry: designTokens.color.cyan,
} satisfies Record<TypographyTone, string>

export function Typography({ children, variant = 'body', tone = 'primary', style, ...props }: TypographyProps) {
  return (
    <Text {...props} style={[styles.base, styles[variant], { color: colorByTone[tone] }, style]}>
      {children}
    </Text>
  )
}

const styles = StyleSheet.create({
  base: { fontFamily: designTokens.font.sansNative },
  display: {
    fontSize: designTokens.font.displaySize,
    fontWeight: '700',
    letterSpacing: designTokens.font.displayTracking,
  },
  title: { fontSize: designTokens.font.titleSize, fontWeight: '600' },
  body: { fontSize: designTokens.font.bodySize, lineHeight: designTokens.font.lineHeightBody },
  label: { fontSize: designTokens.font.labelSize, fontWeight: '600' },
  caption: { fontSize: designTokens.font.captionSize },
  numeric: { fontFamily: designTokens.font.monoNative, fontVariant: ['tabular-nums'] },
})
