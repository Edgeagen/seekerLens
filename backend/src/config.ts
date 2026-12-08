import 'dotenv/config'
import { z } from 'zod'

const environmentSchema = z.object({
  COINGECKO_API_KEY: z
    .string()
    .trim()
    .min(1)
    .refine((value) => value !== 'your_coingecko_analyst_api_key_here'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8787),
})

const parsedEnvironment = environmentSchema.safeParse(process.env)

if (!parsedEnvironment.success) {
  console.error(
    'Invalid backend configuration: set COINGECKO_API_KEY to a real key and PORT to a valid port.',
  )
  process.exit(1)
}

export const env = parsedEnvironment.data
