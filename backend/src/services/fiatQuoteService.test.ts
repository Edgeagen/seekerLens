import type Coingecko from '@coingecko/coingecko-typescript'
import { describe, expect, it, vi } from 'vitest'
import { createFiatQuote, type FiatCurrency } from './fiatQuoteService.js'

function fakeClient(fiatRate = 1, tokenPrice = '2', decimals = 6, reserve = '100000', mintAddress = mint) {
  return {
    simple: { price: { get: vi.fn().mockImplementation(({ vs_currencies }: { vs_currencies: string }) => {
      const rates = Object.fromEntries(vs_currencies.split(',').map((currency) => [currency, currency === 'usd' ? 1 : fiatRate]))
      return Promise.resolve({ 'usd-coin': rates })
    }) } },
    onchain: {
      simple: { networks: { tokenPrice: { getAddresses: vi.fn().mockResolvedValue({ data: {
        attributes: { token_prices: { [mintAddress]: tokenPrice } },
      } }) } } },
      networks: {
        tokens: {
          pools: { get: vi.fn().mockResolvedValue({ data: [{ attributes: { reserve_in_usd: reserve } }] }) },
          info: { get: vi.fn().mockResolvedValue({ data: { attributes: { decimals } } }) },
        },
      },
    },
  } as unknown as Coingecko
}

const mint = 'TestFiatMintAddress11111111111111111111111'

describe('createFiatQuote', () => {
  it.each(['USD', 'NGN', 'EUR', 'GBP', 'PHP', 'MYR', 'CAD'] as FiatCurrency[])(
    'quotes %s into USDC and token units', async (fiat) => {
      const quote = await createFiatQuote(fiat, 10, mint, fakeClient(fiat === 'USD' ? 1 : 2))
      expect(quote.fiat).toBe(fiat)
      expect(quote.usdcEquivalent).toBe(fiat === 'USD' ? 10 : 5)
      expect(quote.requiredTokenAmountUi).toBe(quote.usdcEquivalent / 2)
      expect(quote.requiredTokenAmountBase).toBe(String(quote.usdcEquivalent * 500_000))
      expect(quote.liquidityStatus).toBe('ELIGIBLE')
      expect(Number.isNaN(Date.parse(quote.quotedAt))).toBe(false)
    },
  )

  it.each([
    ['5000', 'BLOCKED'],
    ['50000', 'BLOCKED'],
    ['100000', 'CAUTION'],
  ])('gates quotes against liquidity reserve %s', async (reserve, expected) => {
    const tokenMint = `${mint}${reserve}`
    const quote = await createFiatQuote('USD', 3_000, tokenMint, fakeClient(1, '1', 6, reserve, tokenMint))
    expect(quote.liquidityStatus).toBe(expected)
    expect(quote.reason).toBeTruthy()
  })

  it('rounds base units upward and rejects missing pricing or decimals', async () => {
    const roundMint = `${mint}round`
    const quote = await createFiatQuote('USD', 1, roundMint, fakeClient(1, '3', 2, '100000', roundMint))
    expect(quote.requiredTokenAmountBase).toBe('34')
    const badMint = `${mint}bad`
    const decimalsMint = `${mint}dec`
    await expect(createFiatQuote('USD', 1, badMint, fakeClient(1, '', 2, '100000', badMint))).rejects.toThrow()
    await expect(createFiatQuote('USD', 1, decimalsMint, fakeClient(1, '1', 31, '100000', decimalsMint))).rejects.toThrow()
  })
})
