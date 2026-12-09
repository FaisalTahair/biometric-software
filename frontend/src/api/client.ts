/**
 * Shared LAN API client.
 *
 * The console talks to the on-premise FastAPI node through the Vite dev proxy
 * (`/api` -> `http://127.0.0.1:8000`). Every call attaches the bearer session
 * token stored by the auth provider so RBAC is enforced server-side.
 */

/** Session storage key shared with `src/store/AuthProvider.tsx`. */
export const SESSION_STORAGE_KEY = 'biometric.lan.session.v1'

export const API_BASE = '/api/v1'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

interface StoredSession {
  token?: string
  expiresAt?: number
}

function readToken(): string | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredSession
    if (typeof parsed?.expiresAt === 'number' && parsed.expiresAt <= Date.now()) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
      return null
    }
    return typeof parsed?.token === 'string' && parsed.token ? parsed.token : null
  } catch {
    return null
  }
}

function clearSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY)
  } catch {
    // Storage can be unavailable in hardened kiosk browsers.
  }
}

function redirectToLogin(): void {
  if (typeof window === 'undefined') return
  if (window.location.pathname === '/login') return
  window.location.assign('/login?reason=session_expired')
}

function normalizeErrorBody(body: unknown): { code: string; message: string } {
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>
    const error = record.error
    if (error && typeof error === 'object') {
      const nested = error as Record<string, unknown>
      return {
        code: typeof nested.code === 'string' ? nested.code : 'request_failed',
        message:
          typeof nested.message === 'string'
            ? nested.message
            : 'The LAN API rejected the request.',
      }
    }
    if (typeof record.detail === 'string') {
      return { code: 'request_failed', message: record.detail }
    }
    if (Array.isArray(record.detail)) {
      return {
        code: 'validation_error',
        message: 'The request payload failed validation.',
      }
    }
  }
  return { code: 'request_failed', message: 'The LAN API rejected the request.' }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, string | number | boolean | null | undefined>
  /** Set to false for unauthenticated endpoints such as sign-in. */
  auth?: boolean
  signal?: AbortSignal
}

function withQuery(
  path: string,
  query?: RequestOptions['query'],
): string {
  if (!query) return path
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    params.set(key, String(value))
  }
  const suffix = params.toString()
  return suffix ? `${path}${path.includes('?') ? '&' : '?'}${suffix}` : path
}

async function request(path: string, options: RequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, query, auth = true, signal } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const token = auth ? readToken() : null
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(withQuery(path, query), {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  })

  if (response.ok) return response

  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }
  const { code, message } = normalizeErrorBody(payload)

  if (response.status === 401) {
    clearSession()
    redirectToLogin()
  }

  throw new ApiError(response.status, code, message, payload)
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await request(path, options)
  if (response.status === 204) return undefined as T
  const contentType = response.headers.get('content-type') ?? ''
  if (contentType.includes('application/json')) {
    return (await response.json()) as T
  }
  return (await response.text()) as unknown as T
}

function fileNameFrom(disposition: string | null, fallback: string): string {
  if (!disposition) return fallback
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
  if (utf8?.[1]) return decodeURIComponent(utf8[1])
  const plain = /filename="?([^";]+)"?/i.exec(disposition)
  return plain?.[1] ?? fallback
}

/** Authenticated download that saves the signed artifact served by the API. */
export async function apiDownload(path: string, fallbackName: string): Promise<void> {
  const response = await request(path)
  const blob = await response.blob()
  const fileName = fileNameFrom(response.headers.get('content-disposition'), fallbackName)
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  if (error instanceof Error) {
    return new ApiError(0, 'network_error', error.message)
  }
  return new ApiError(0, 'network_error', 'The LAN API is unreachable.')
}
