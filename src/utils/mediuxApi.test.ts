import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

vi.mock('../../electron/services/logger', () => ({
  Logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), session: vi.fn(), scrape: vi.fn(), debug: vi.fn() },
}))
vi.mock('../../electron/runtime/runtime', () => ({ getAppVersion: () => '9.9.9', isWebMode: () => false }))
vi.mock('../../electron/services/config', () => ({ ConfigService: { get: () => ({}) } }))

const { mediuxGet, resetMediuxApi, MediuxApiError } = await import('../../electron/scrapers/mediux/mediuxApi')

interface Reply { status?: number; body?: unknown; headers?: Record<string, string> }

function reply({ status = 200, body, headers = {} }: Reply)
{
  const lower = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (name: string) => lower[name.toLowerCase()] ?? null },
    json: async () => body,
  }
}

const fetchMock = vi.fn()

beforeEach(() =>
{
  resetMediuxApi()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() =>
{
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('mediuxGet', () =>
{
  it('reads a public path and identifies the app', async () =>
  {
    fetchMock.mockResolvedValue(reply({ body: { data: [{ id: 1 }], meta: { page: 1 } } }))

    const res = await mediuxGet<Array<{ id: number }>>('/shows/1399/sets')

    expect(res).toEqual({ data: [{ id: 1 }], meta: { page: 1 } })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.mediux.io/shows/1399/sets')
    expect(init.headers['User-Agent']).toBe('plex-poster-set-helper/9.9.9')
    expect(init.headers['If-None-Match']).toBeUndefined()
  })

  it('answers null for a path with nothing at it', async () =>
  {
    fetchMock.mockResolvedValue(reply({ status: 404, body: { data: null, error: { code: 'resource.notFound' } } }))
    await expect(mediuxGet('/show-set/1')).resolves.toBeNull()
    fetchMock.mockResolvedValue(reply({ status: 410, body: { data: null, error: { code: 'resource.gone' } } }))
    await expect(mediuxGet('/show-set/2')).resolves.toBeNull()
  })

  it('sends the ETag back and reuses the copy on 304', async () =>
  {
    fetchMock
      .mockResolvedValueOnce(reply({ body: { data: { id: 7 } }, headers: { ETag: 'W/"abc"' } }))
      .mockResolvedValueOnce(reply({ status: 304 }))

    await mediuxGet('/movies/603')
    const again = await mediuxGet('/movies/603')

    expect(again).toEqual({ data: { id: 7 } })
    expect(fetchMock.mock.calls[1][1].headers['If-None-Match']).toBe('W/"abc"')
  })

  it('keeps no copy when asked not to', async () =>
  {
    fetchMock.mockResolvedValue(reply({ body: { data: { id: 7 } }, headers: { ETag: '"abc"' } }))

    await mediuxGet('/show-set/7', { remember: false })
    await mediuxGet('/show-set/7', { remember: false })

    expect(fetchMock.mock.calls[1][1].headers['If-None-Match']).toBeUndefined()
  })

  it('asks once more after a network failure', async () =>
  {
    vi.useFakeTimers()
    fetchMock
      .mockRejectedValueOnce(new Error('fetch failed'))
      .mockResolvedValueOnce(reply({ body: { data: { id: 1 } } }))

    const pending = mediuxGet('/movies/1')
    await vi.advanceTimersByTimeAsync(1_500)

    await expect(pending).resolves.toEqual({ data: { id: 1 } })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('waits out a short Retry-After, then asks again', async () =>
  {
    vi.useFakeTimers()
    fetchMock
      .mockResolvedValueOnce(reply({ status: 429, headers: { 'Retry-After': '3' } }))
      .mockResolvedValueOnce(reply({ body: { data: { id: 1 } } }))

    const pending = mediuxGet('/movies/2')
    await vi.advanceTimersByTimeAsync(3_100)

    await expect(pending).resolves.toEqual({ data: { id: 1 } })
  })

  it('stops asking for ten minutes after a rate limit that names no wait', async () =>
  {
    fetchMock.mockResolvedValue(reply({ status: 429 }))

    const first = mediuxGet('/movies/3')
    await expect(first).rejects.toBeInstanceOf(MediuxApiError)
    await expect(first).rejects.toThrow('Try again in 10 minutes')
    await expect(mediuxGet('/movies/4')).rejects.toMatchObject({ status: 429, code: 'request.rateLimited' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('reports a refusal with its error code', async () =>
  {
    fetchMock.mockResolvedValue(reply({ status: 400, body: { data: null, error: { code: 'route.invalid' } } }))

    await expect(mediuxGet('/users/A B')).rejects.toMatchObject({ status: 400, code: 'route.invalid' })
  })

  it('shares one request among callers asking for the same path at once', async () =>
  {
    fetchMock.mockResolvedValue(reply({ body: { data: { id: 9 } } }))

    const [a, b] = await Promise.all([mediuxGet('/movies/9'), mediuxGet('/movies/9')])

    expect(a).toEqual(b)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('refuses paths with a query string, which public paths do not take', async () =>
  {
    await expect(mediuxGet('/movies/9?x=1')).rejects.toThrow('Not a MediUX API path')
    await expect(mediuxGet('movies/9')).rejects.toThrow('Not a MediUX API path')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
