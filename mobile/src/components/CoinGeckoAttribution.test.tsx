import { fireEvent, render } from '@testing-library/react-native'
import { Linking, StyleSheet } from 'react-native'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { designTokens } from '@/constants/design-tokens'
import { CoinGeckoAttribution } from './CoinGeckoAttribution'

afterEach(() => vi.restoreAllMocks())

describe('CoinGeckoAttribution', () => {
  it.each(['compact', 'full'] as const)('renders the %s attribution variant', async (variant) => {
    const screen = await render(<CoinGeckoAttribution variant={variant} />)
    expect(screen.getByText('Data powered by')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'CoinGecko website' })).toBeTruthy()
    expect(screen.getByText('CoinGecko API')).toBeTruthy()
  })

  it('opens the CoinGecko website when tapped', async () => {
    const openURL = vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    const screen = await render(<CoinGeckoAttribution />)
    await fireEvent.press(screen.getByRole('link', { name: 'CoinGecko website' }))
    expect(openURL).toHaveBeenCalledWith('https://www.coingecko.com')
  })

  it('keeps the attribution link touch sized and visibly focused', async () => {
    const screen = await render(<CoinGeckoAttribution />)
    const link = screen.getByRole('link', { name: 'CoinGecko website' })
    expect(StyleSheet.flatten(link.props.style).minHeight).toBeGreaterThanOrEqual(48)
    await fireEvent(link, 'focus')
    expect(StyleSheet.flatten(screen.getByRole('link', { name: 'CoinGecko website' }).props.style).borderColor).toBe(
      designTokens.color.focus,
    )
  })
})
