import { fireEvent, render, waitFor } from '@testing-library/react-native'
import { AccessibilityInfo, StyleSheet, Text } from 'react-native'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { designTokens } from '@/constants/design-tokens'
import { AppButton } from '@/src/components/ui/AppButton'
import { StatusBadge, type StatusVariant } from '@/src/components/ui/StatusBadge'
import { Typography } from '@/src/components/ui/Typography'
import { useReducedMotion } from './useReducedMotion'

function luminance(hex: string): number {
  const channels = hex.match(/[\da-f]{2}/gi)!.map((channel) => parseInt(channel, 16) / 255)
  const [red, green, blue] = channels.map((channel) =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!
}

function contrastRatio(foreground: string, background: string): number {
  const first = luminance(foreground)
  const second = luminance(background)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

afterEach(() => vi.restoreAllMocks())

describe('shared design tokens and primitives', () => {
  it('provides the shared palette, typography, spacing, radii, and motion tokens', () => {
    expect(designTokens.color.canvas).toBe('#07090D')
    expect(designTokens.color.surface).toBe('#10141D')
    expect(designTokens.font.monoWeb).toContain('JetBrains Mono')
    expect(designTokens.space.lg).toBe(16)
    expect(designTokens.radius.card).toBe(16)
    expect(designTokens.motion.maxMs).toBe(260)
    expect(designTokens.touchTarget.minimum).toBe(48)
  })

  it('uses WCAG AA contrast for primary, secondary, and status text', () => {
    expect(contrastRatio(designTokens.color.textPrimary, designTokens.color.canvas)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(designTokens.color.textSecondary, designTokens.color.surface)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(designTokens.color.mint, designTokens.color.surface)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(designTokens.color.cyan, designTokens.color.surface)).toBeGreaterThanOrEqual(4.5)
    expect(contrastRatio(designTokens.color.textOnAccent, designTokens.color.mint)).toBeGreaterThanOrEqual(4.5)
    for (const status of Object.values(designTokens.status)) {
      expect(contrastRatio(status.foreground, status.background)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it.each([
    ['safe', 'SAFE'],
    ['caution', 'CAUTION'],
    ['highRisk', 'HIGH RISK'],
  ] as const)('renders the %s trust badge with the shared palette', async (status, label) => {
    const screen = await render(<StatusBadge status={status as StatusVariant} />)
    expect(screen.getByLabelText(label)).toBeTruthy()
    expect(screen.getByText(label)).toBeTruthy()
  })

  it('provides a 48dp button target with visible keyboard-focus feedback', async () => {
    const onPress = vi.fn()
    const screen = await render(<AppButton title="Continue" onPress={onPress} />)
    const button = screen.getByRole('button', { name: 'Continue' })
    expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(48)
    await fireEvent(button, 'focus')
    expect(StyleSheet.flatten(screen.getByRole('button', { name: 'Continue' }).props.style).borderColor).toBe(
      designTokens.color.focus,
    )
    await fireEvent.press(button)
    expect(onPress).toHaveBeenCalledOnce()
  })

  it('renders numerical values with the shared tabular mono style', async () => {
    const screen = await render(<Typography variant="numeric">123.45</Typography>)
    const numericText = screen.getByText('123.45')
    expect(StyleSheet.flatten(numericText.props.style).fontFamily).toBe(designTokens.font.monoNative)
    expect(StyleSheet.flatten(numericText.props.style).fontVariant).toContain('tabular-nums')
  })

  it('tracks the operating system reduced-motion preference', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true)
    function PreferenceProbe() {
      const reduced = useReducedMotion()
      return <Text>{reduced ? 'Reduced motion enabled' : 'Motion enabled'}</Text>
    }
    const screen = await render(<PreferenceProbe />)
    await waitFor(() => expect(screen.getByText('Reduced motion enabled')).toBeTruthy())
  })
})
