import type {
  ApiError,
  ApiSuccess,
  FiatCurrency,
  FiatQuote,
  HealthResponse,
  RwaComparison,
  TokenSecuritySummary,
  WalletPortfolio,
} from './types'

export const DEFAULT_BACKEND_BASE_URL = 'http://10.0.2.2:8787'
export const BACKEND_BASE_URL = (process.env.EXPO_PUBLIC_BACKEND_BASE_URL?.trim() || DEFAULT_BACKEND_BASE_URL).replace(
  /\/+$/,
  '',
)

const DEFAULT_TIMEOUT_MS = 5_000
const DEFAULT_RETRIES = 2
const DEFAULT_RETRY_DELAY_MS = 250

export interface ProxyRequestOptions {
  timeoutMs?: number
  /** Number of additional attempts after the first request. */
  retries?: number
  retryDelayMs?: number
  fetchImpl?: typeof fetch
}

export class ProxyApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly statusCode: number | null = null,
  ) {
    super(message)
    this.name = 'ProxyApiError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    throw new ProxyApiError('The backend returned an invalid response.', 'INVALID_RESPONSE', response.status)
  }
}

function toApiError(payload: unknown, statusCode: number): ProxyApiError {
  const error = isRecord(payload) && isRecord(payload.error) ? payload.error : undefined
  const code = typeof error?.code === 'string' ? error.code : 'HTTP_ERROR'
  const message = typeof error?.message === 'string' ? error.message : 'The backend could not complete the request.'
  return new ProxyApiError(message, code, statusCode)
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function requestProxy<T>(path: string, options: ProxyRequestOptions = {}): Promise<T> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const retries = options.retries ?? DEFAULT_RETRIES
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS
  const fetchImpl = options.fetchImpl ?? fetch
  const url = `${BACKEND_BASE_URL}/${path.replace(/^\/+/, '')}`

  for (let attempt = 0; ; attempt += 1) {
    const controller = new AbortController()
    let timedOut = false
    const timeout = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)

    try {
      const response = await fetchImpl(url, { method: 'GET', signal: controller.signal })
      const payload = await readJson(response)
      if (!response.ok) throw toApiError(payload, response.status)
      return payload as T
    } catch (caught) {
      const error = timedOut
        ? new ProxyApiError('The backend request timed out.', 'TIMEOUT')
        : caught instanceof ProxyApiError
          ? caught
          : new ProxyApiError('The backend could not be reached.', 'NETWORK_ERROR')
      const retryable = error.statusCode === null || error.statusCode >= 500
      if (!retryable || attempt >= retries) throw error
      await wait(retryDelayMs * (attempt + 1))
    } finally {
      clearTimeout(timeout)
    }
  }
}

export function getHealth(options?: ProxyRequestOptions): Promise<HealthResponse> {
  return requestProxy<HealthResponse>('health', options)
}

export function getRwa(id: string, options?: ProxyRequestOptions): Promise<ApiSuccess<RwaComparison>> {
  return requestProxy<ApiSuccess<RwaComparison>>(`api/rwa/${encodeURIComponent(id)}`, options)
}

export function getToken(mint: string, options?: ProxyRequestOptions): Promise<ApiSuccess<TokenSecuritySummary>> {
  return requestProxy<ApiSuccess<TokenSecuritySummary>>(`api/token/${encodeURIComponent(mint)}`, options)
}

export function getFiatQuote(
  fiat: FiatCurrency,
  amount: number,
  tokenMint: string,
  options?: ProxyRequestOptions,
): Promise<ApiSuccess<FiatQuote>> {
  const query = new URLSearchParams({ fiat, amount: String(amount), tokenMint })
  return requestProxy<ApiSuccess<FiatQuote>>(`api/fiat-quote?${query.toString()}`, options)
}

export function getWallet(
  address: string,
  fiat?: FiatCurrency,
  options?: ProxyRequestOptions,
): Promise<ApiSuccess<WalletPortfolio>> {
  const query = fiat ? `?fiat=${encodeURIComponent(fiat)}` : ''
  return requestProxy<ApiSuccess<WalletPortfolio>>(`api/wallet/${encodeURIComponent(address)}${query}`, options)
}

/** Best-effort startup check; failures are returned as false and never thrown to the UI. */
export async function warmUpProxy(options?: ProxyRequestOptions): Promise<boolean> {
  try {
    const health = await getHealth(options)
    return health.status === 'ok' && health.network === 'solana'
  } catch {
    return false
  }
}

export type { ApiError }
