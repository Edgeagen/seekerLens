import { fireEvent, render } from '@testing-library/react-native'
import { Linking } from 'react-native'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
})
