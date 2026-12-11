import pLimit from 'p-limit'
import { sleep } from '../baseScraper'
import { Logger } from '../../services/logger'
import { createInFlight } from '../../services/inFlight'
import { getAppVersion } from '../../runtime/runtime'
import { MEDIUX_API_ORIGIN } from './mediuxSite'

/*
 * Reads MediUX's public JSON API (https://docs.mediux.io/api/). Public paths
 * take GET with no account, key, or query string. The client follows the
 * rules MediUX sets for apps: few requests at a time, ETags sent back so an
 * unchanged response costs no body, and rate limits waited out.
 */

const REQUEST_TIMEOUT_MS = 30_000
const RETRY_PAUSE_MS = 1_000
/** Requests in flight at once, across every caller. */
const MAX_CONCURRENT = 4
/** Responses kept for ETag revalidation. */
const MAX_REMEMBERED = 200
/** Longest wait a rate-limited or unavailable answer may ask for that is waited out in place. */
const MAX_WAIT_IN_PLACE_MS = 20_000
/** MediUX asks for at least this long after a 429 that names no wait. */
const UNNAMED_LIMIT_WAIT_MS = 10 * 60_000

/** A failure MediUX's API reported, with the HTTP status and its stable error code. */
export class MediuxApiError extends Error
{
  constructor(message: string, readonly status: number, readonly code?: string)
  {
    super(message)
    this.name = 'MediuxApiError'
  }
}

/** A response's result with the paging details that lists carry. */
export interface MediuxEnvelope<T>
{
  data: T
  meta?: { page?: number; totalPages?: number; totalItems?: number; next?: string | null }
}

/** Options for {@link mediuxGet}. */
export interface MediuxGetOptions
{
  /** Keep the response for ETag revalidation; off for one-time bulk reads. Default true. */
  remember?: boolean
  timeoutMs?: number
}

interface Remembered { etag: string; body: MediuxEnvelope<unknown> }

const remembered = new Map<string, Remembered>()
const limit = pLimit(MAX_CONCURRENT)
const inFlight = createInFlight<MediuxEnvelope<unknown> | null>()
let limitedUntil = 0

function limitMessage(waitMs: number): string
{
  const minutes = Math.max(1, Math.ceil(waitMs / 60_000))
  return `MediUX is limiting requests from this address. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`
}

function retryAfterMs(header: string | null): number | null
{
  if (!header) return null
  const seconds = Number(header)
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000)
  const at = Date.parse(header)
  return Number.isNaN(at) ? null : Math.max(0, at - Date.now())
}

function remember(path: string, entry: Remembered): void
{
  remembered.delete(path)
  remembered.set(path, entry)
  if (remembered.size <= MAX_REMEMBERED) return
  const oldest = remembered.keys().next()
  if (!oldest.done) remembered.delete(oldest.value)
}

async function request(path: string, opts: MediuxGetOptions): Promise<MediuxEnvelope<unknown> | null>
{
  for (let attempt = 0; ; attempt++)
  {
    const limited = limitedUntil - Date.now()
    if (limited > 0) throw new MediuxApiError(limitMessage(limited), 429, 'request.rateLimited')

    const known = remembered.get(path)
    let res: Response
    try
    {
      res = await fetch(`${MEDIUX_API_ORIGIN}${path}`, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': `plex-poster-set-helper/${getAppVersion()}`,
          ...(known ? { 'If-None-Match': known.etag } : {}),
        },
        signal: AbortSignal.timeout(opts.timeoutMs ?? REQUEST_TIMEOUT_MS),
      })
    }
    catch (err)
    {
      if (attempt > 0) throw err
      await sleep(RETRY_PAUSE_MS)
      continue
    }

    if (res.status === 304 && known)
    {
      remember(path, known)
      return known.body
    }
    if (res.status === 404 || res.status === 410) return null

    if (res.status === 429 || res.status === 503)
    {
      const wait = retryAfterMs(res.headers.get('retry-after'))
      if (attempt === 0 && wait != null && wait <= MAX_WAIT_IN_PLACE_MS)
      {
        await sleep(wait)
        continue
      }
      if (res.status === 503) throw new MediuxApiError('MediUX is briefly unavailable. Try again in a minute.', 503, 'service.unavailable')
      const backoff = wait ?? UNNAMED_LIMIT_WAIT_MS
      limitedUntil = Date.now() + backoff
      Logger.warn('MediUX', `Rate limited; no further requests for ${Math.ceil(backoff / 1000)} s`)
      throw new MediuxApiError(limitMessage(backoff), 429, 'request.rateLimited')
    }

    const body = await res.json().catch(() => null) as (MediuxEnvelope<unknown> & { error?: { code?: string } }) | null
    if (res.ok && body && typeof body === 'object' && 'data' in body && body.data != null)
    {
      const etag = res.headers.get('etag')
      if (etag && opts.remember !== false) remember(path, { etag, body })
      return body
    }

    if (res.status >= 500 && attempt === 0)
    {
      await sleep(RETRY_PAUSE_MS)
      continue
    }
    const code = body?.error?.code
    const ray = res.headers.get('cf-ray')
    Logger.warn('MediUX', `${path} answered HTTP ${res.status}${code ? ` (${code})` : ''}${ray ? `, cf-ray ${ray}` : ''}`)
    throw new MediuxApiError(`MediUX answered HTTP ${res.status}${code ? ` (${code})` : ''}`, res.status, code)
  }
}

/**
 * Reads one public API path.
 *
 * @param path - Path on api.mediux.io, starting with a slash and carrying no query string.
 * @param opts - Timeout, and whether to keep the response for revalidation.
 * @returns The response's `data` and `meta`, or null when nothing exists at the path.
 * @throws MediuxApiError when MediUX refuses or limits the request; the
 *   fetch's own error when the request cannot be made twice in a row.
 */
export function mediuxGet<T>(path: string, opts: MediuxGetOptions = {}): Promise<MediuxEnvelope<T> | null>
{
  if (!path.startsWith('/') || /[?#]/.test(path)) return Promise.reject(new Error(`Not a MediUX API path: ${path}`))
  return inFlight(path, () => limit(() => request(path, opts))) as Promise<MediuxEnvelope<T> | null>
}

/** Forgets remembered responses and any rate-limit wait; for tests. */
export function resetMediuxApi(): void
{
  remembered.clear()
  limitedUntil = 0
}
