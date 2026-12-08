import Coingecko from '@coingecko/coingecko-typescript'
import { env } from '../config.js'

export const coingecko = new Coingecko({
  proAPIKey: env.COINGECKO_API_KEY,
  environment: 'pro',
})
