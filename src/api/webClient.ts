import type { Api } from '../../electron/preload'
import { copyText } from '../utils/clipboard'
import type {
  AppConfig, ScrapeProgress, LogEntry, PlexAuthStatus, UpdateInfo, UpdateProgress,
  AppEnv, ScheduledJob, SchedulerEngineStatus, CronPreview, ClearCachesRes, AnimeListStatus, LogHistoryReq, LogHistoryPage, LogStatus, LogExportRes, AppliedRecord, BrowserStatus, BrowserActionResult, BrowserInstallState,
  SectionItemsReq, BrowseSetsReq, UserSetsReq, CreatorSearchReq, CollectionsReq, CollectionSetsReq,
  CurrentArtReq, CurrentArtRes, UserSetsChunk, LinkedSetsReq, LinkedSetsRes, LinkSetReq, UnlinkSetReq,
  SharedDataStatus, SharedDataResult,
} from '../../electron/ipc/types'

type SseHandler = (event: string, data: unknown) => void

let eventSource: EventSource | null = null
let signedIn = false
const sseHandlers = new Map<string, Set<SseHandler>>()
const authHandlers = new Set<(status: PlexAuthStatus) => void>()

/**
 * Records what the server said about this browser's sign-in. Live events need
 * a session, so the event stream opens once signed in and closes on sign-out,
 * and listeners hear about a lost session so the sign-in screen can return.
 *
 * @param status - Status from the server.
 * @returns The same status.
 */
function applyAuthStatus(status: PlexAuthStatus): PlexAuthStatus
{
  const now = status.status === 'authorized'
  if (now === signedIn) return status
  signedIn = now
  if (now)
  {
    ensureSse()
  }
  else
  {
    eventSource?.close()
    eventSource = null
    authHandlers.forEach(h => h({ status: 'idle' }))
  }
  return status
}

/** Reconnects the event stream after an error, or reports the session as gone. */
function retrySse()
{
  setTimeout(() =>
  {
    if (!signedIn) return
    apiFetch<PlexAuthStatus>('/api/auth/status')
      .then(status =>
      {
        applyAuthStatus(status)
        if (signedIn) ensureSse()
      })
      .catch(retrySse)
  }, 3000)
}

function ensureSse() {
  if (eventSource || !signedIn) return
  eventSource = new EventSource('/api/events')
  eventSource.onmessage = () => { /* named events only */ }
  const events = [
    'scrape:progress', 'scheduler:onChange',
    'browser:installProgress', 'log:stream', 'app:updateAvailable',
    'app:downloadProgress', 'app:updateReady', 'library:userSetsChunk',
  ] as const
  for (const name of events) {
    eventSource.addEventListener(name, (e: MessageEvent) => {
      const data = JSON.parse(e.data as string)
      sseHandlers.get(name)?.forEach(h => h(name, data))
    })
  }
  eventSource.addEventListener('auth:statusChange', (e: MessageEvent) => {
    const status = JSON.parse(e.data as string) as PlexAuthStatus
    if (status.status === 'authorized') authHandlers.forEach(h => h(status))
    else applyAuthStatus(status)
  })
  eventSource.onerror = () => {
    eventSource?.close()
    eventSource = null
    retrySse()
  }
}

function onSse(event: string, cb: SseHandler): () => void {
  ensureSse()
  if (!sseHandlers.has(event)) sseHandlers.set(event, new Set())
  sseHandlers.get(event)!.add(cb)
  return () => sseHandlers.get(event)?.delete(cb)
}

/**
 * Calls the web API with the session cookie. Only requests with a body are
 * sent as JSON, because Fastify rejects an empty JSON body with a 400.
 */
async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: { ...(init?.body != null ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
  })
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/')) applyAuthStatus({ status: 'idle' })
    // Fastify's default error reply puts the thrown message in `message` and the
    // HTTP status text in `error`; explicit route replies only set `error`.
    const err = await res.json().catch(() => ({ error: res.statusText })) as { error?: string; message?: string }
    throw new Error(err.message ?? err.error ?? `Request failed: ${res.status}`)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export function createWebClient(): Api {
  return {
    window: {
      minimize: () => {},
      maximize: () => {},
      close: () => {},
    },

    plex: {
      connect: (baseUrl, token) => apiFetch('/api/plex/connect', { method: 'POST', body: JSON.stringify({ baseUrl, token }) }),
      getLibraries: () => apiFetch('/api/plex/libraries'),
      findItem: (title, year, libraries, tmdbId) =>
        apiFetch('/api/plex/find-item', { method: 'POST', body: JSON.stringify({ title, year, libraries: libraries ?? [], tmdbId }) }),
      findCollection: (title) =>
        apiFetch('/api/plex/find-collection', { method: 'POST', body: JSON.stringify({ title }) }),
      uploadPoster: (itemKey, imageUrl, source, season, episode, isCollection, title) =>
        apiFetch('/api/plex/upload-poster', { method: 'POST', body: JSON.stringify({ itemKey, imageUrl, source, season, episode, isCollection, title }) }),
      getLabeledItems: (label) =>
        apiFetch('/api/plex/labeled-items', { method: 'POST', body: JSON.stringify({ label }) }),
      resetPoster: (itemKey, hierarchical, deleteUploads) =>
        apiFetch('/api/plex/reset-poster', { method: 'POST', body: JSON.stringify({ itemKey, hierarchical, deleteUploads }) }),
      cleanBundles: () => apiFetch('/api/plex/clean-bundles', { method: 'POST' }),
      getStats: () => apiFetch('/api/plex/stats'),
      getLibraryCount: (key, type) => apiFetch(`/api/plex/library-count?key=${encodeURIComponent(key)}&type=${type}`),
    },

    library: {
      sections: () => apiFetch('/api/library/sections'),
      items: (req: SectionItemsReq) => apiFetch('/api/library/items', { method: 'POST', body: JSON.stringify(req) }),
      collections: (req: CollectionsReq) => apiFetch('/api/library/collections', { method: 'POST', body: JSON.stringify(req) }),
      collectionSets: (req: CollectionSetsReq) => apiFetch('/api/library/collection-sets', { method: 'POST', body: JSON.stringify(req) }),
      sets: (req: BrowseSetsReq) => apiFetch('/api/library/sets', { method: 'POST', body: JSON.stringify(req) }),
      userSets: (req: UserSetsReq) => apiFetch('/api/library/user-sets', { method: 'POST', body: JSON.stringify(req) }),
      startUserSets: (req: UserSetsReq) => apiFetch('/api/library/start-user-sets', { method: 'POST', body: JSON.stringify(req) }),
      refreshUserSets: (req: UserSetsReq) => apiFetch('/api/library/refresh-user-sets', { method: 'POST', body: JSON.stringify(req) }),
      rereadUserSets: (req: UserSetsReq) => apiFetch('/api/library/reread-user-sets', { method: 'POST', body: JSON.stringify(req) }),
      onUserSetsChunk: (cb: (chunk: UserSetsChunk) => void) =>
        onSse('library:userSetsChunk', (_ev, data) => cb(data as UserSetsChunk)),
      creatorSearch: (req: CreatorSearchReq) => apiFetch('/api/library/creator-search', { method: 'POST', body: JSON.stringify(req) }),
      currentArt: (req: CurrentArtReq) => {
        const params = new URLSearchParams({
          key: req.key,
          type: req.type,
          title: req.title,
        })
        if (req.year != null) params.set('year', String(req.year))
        return apiFetch<CurrentArtRes>(`/api/library/current-art?${params}`)
      },
      linkedSets: (req: LinkedSetsReq) => apiFetch<LinkedSetsRes>('/api/library/linked-sets', { method: 'POST', body: JSON.stringify(req) }),
      linkSet: (req: LinkSetReq) => apiFetch<LinkedSetsRes>('/api/library/link-set', { method: 'POST', body: JSON.stringify(req) }),
      unlinkSet: (req: UnlinkSetReq) => apiFetch<void>('/api/library/unlink-set', { method: 'POST', body: JSON.stringify(req) }),
    },

    scrape: {
      url: (url, types) => apiFetch('/api/scrape/url', { method: 'POST', body: JSON.stringify({ url, types }) }),
      cancel: () => apiFetch('/api/scrape/cancel', { method: 'POST' }),
      onProgress: (cb: (progress: ScrapeProgress) => void) =>
        onSse('scrape:progress', (_, data) => cb(data as ScrapeProgress)),
    },

    config: {
      get: (): Promise<AppConfig> => apiFetch('/api/config'),
      set: (partial) => apiFetch('/api/config', { method: 'PATCH', body: JSON.stringify(partial) }),
      sharedData: (): Promise<SharedDataStatus> => apiFetch('/api/config/shared-data'),
      useSharedData: (dir: string): Promise<SharedDataResult> =>
        apiFetch('/api/config/shared-data', { method: 'POST', body: JSON.stringify({ dir }) }),
      pickSharedData: async (): Promise<SharedDataResult> => ({
        ok: false,
        status: await apiFetch<SharedDataStatus>('/api/config/shared-data'),
        error: 'Type the folder path as the server sees it.',
      }),
      stopSharedData: (): Promise<SharedDataResult> => apiFetch('/api/config/shared-data', { method: 'DELETE' }),
    },

    bulk: {
      listFiles: () => apiFetch('/api/bulk/files'),
      readFile: (filename) => apiFetch(`/api/bulk/file?name=${encodeURIComponent(filename)}`),
      writeFile: (filename, lines) => apiFetch('/api/bulk/file', { method: 'PUT', body: JSON.stringify({ filename, lines }) }),
      newFile: (filename) => apiFetch('/api/bulk/file', { method: 'POST', body: JSON.stringify({ filename }) }),
      deleteFile: (filename) => apiFetch(`/api/bulk/file?name=${encodeURIComponent(filename)}`, { method: 'DELETE' }),
      renameFile: (oldName, newName) => apiFetch('/api/bulk/rename', { method: 'POST', body: JSON.stringify({ oldName, newName }) }),
    },

    auth: {
      signIn: async () => {
        const status = applyAuthStatus(await apiFetch<PlexAuthStatus>('/api/auth/sign-in', { method: 'POST', body: '{}' }))
        return status.authUrl ?? ''
      },
      getStatus: async (): Promise<PlexAuthStatus> => applyAuthStatus(await apiFetch<PlexAuthStatus>('/api/auth/status')),
      disconnect: async () => {
        await apiFetch('/api/auth/disconnect', { method: 'POST' })
        applyAuthStatus({ status: 'idle' })
      },
      cancelSignIn: async () => {
        await apiFetch('/api/auth/cancel', { method: 'POST' })
      },
      onStatusChange: (cb: (status: PlexAuthStatus) => void) => {
        authHandlers.add(cb)
        return () => { authHandlers.delete(cb) }
      },
    },

    app: {
      getVersion: () => apiFetch('/api/app/version'),
      getEnv: (): Promise<AppEnv> => apiFetch('/api/app/env'),
      checkUpdate: (): Promise<UpdateInfo> => apiFetch('/api/app/check-update'),
      installUpdate: () => apiFetch('/api/app/install-update', { method: 'POST' }),
      quitAndInstall: () => apiFetch('/api/app/quit-and-install', { method: 'POST' }),
      openExternal: async (url: string) => { window.open(url, '_blank', 'noopener') },
      clearCaches: (): Promise<ClearCachesRes> => apiFetch('/api/app/clear-caches', { method: 'POST' }),
      animeListStatus: (): Promise<AnimeListStatus> => apiFetch('/api/app/anime-list'),
      updateAnimeList: (): Promise<AnimeListStatus> => apiFetch('/api/app/anime-list/update', { method: 'POST' }),
      openLogFolder: async () => {
        const res = await apiFetch<{ path: string }>('/api/app/log-path')
        await copyText(res.path)
        return res.path
      },
      onUpdateAvailable: (cb: (info: UpdateInfo) => void) =>
        onSse('app:updateAvailable', (_, data) => cb(data as UpdateInfo)),
      onDownloadProgress: (cb: (p: UpdateProgress) => void) =>
        onSse('app:downloadProgress', (_, data) => cb(data as UpdateProgress)),
      onUpdateReady: (cb: () => void) =>
        onSse('app:updateReady', () => cb()),
    },

    applied: {
      record: (records: AppliedRecord[]) => apiFetch('/api/applied/record', { method: 'POST', body: JSON.stringify({ records }) }),
      forget: (itemKey: string) => apiFetch('/api/applied/forget', { method: 'POST', body: JSON.stringify({ itemKey }) }),
    },

    scheduler: {
      list: (): Promise<ScheduledJob[]> => apiFetch('/api/scheduler/jobs'),
      save: (job): Promise<ScheduledJob> => apiFetch('/api/scheduler/jobs', { method: 'PUT', body: JSON.stringify(job) }),
      delete: (id) => apiFetch(`/api/scheduler/jobs?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
      runNow: (id) => apiFetch('/api/scheduler/run', { method: 'POST', body: JSON.stringify({ id }) }),
      stop: (id) => apiFetch('/api/scheduler/stop', { method: 'POST', body: JSON.stringify({ id }) }),
      setAutoStart: (v) => apiFetch('/api/scheduler/auto-start', { method: 'POST', body: JSON.stringify({ enable: v }) }),
      getAutoStart: async () => {
        const res = await apiFetch<{ enabled: boolean }>('/api/scheduler/auto-start')
        return res.enabled
      },
      engineStatus: (): Promise<SchedulerEngineStatus> => apiFetch('/api/scheduler/engine-status'),
      preview: (expr: string): Promise<CronPreview> => apiFetch(`/api/scheduler/preview?expr=${encodeURIComponent(expr)}`),
      reorder: (ids: string[]): Promise<ScheduledJob[]> => apiFetch('/api/scheduler/order', { method: 'PUT', body: JSON.stringify({ ids }) }),
      onChange: (cb: (jobs: ScheduledJob[]) => void) =>
        onSse('scheduler:onChange', (_, data) => cb(data as ScheduledJob[])),
    },

    browser: {
      getStatus: (): Promise<BrowserStatus> => apiFetch('/api/browser/status'),
      install: (options?: { force?: boolean }): Promise<BrowserActionResult> =>
        apiFetch('/api/browser/install', { method: 'POST', body: JSON.stringify(options ?? {}) }),
      cancelInstall: (): Promise<BrowserStatus> => apiFetch('/api/browser/cancel', { method: 'POST', body: '{}' }),
      verify: (): Promise<BrowserActionResult> => apiFetch('/api/browser/verify', { method: 'POST', body: '{}' }),
      useExecutable: (execPath: string | null): Promise<BrowserActionResult> =>
        apiFetch('/api/browser/executable', { method: 'POST', body: JSON.stringify({ path: execPath }) }),
      pickExecutable: async (): Promise<BrowserActionResult> => ({
        ok: false,
        error: {
          kind: 'launch',
          message: 'Browsing for an executable is only available in the desktop app',
          hint: 'Pick one of the browsers detected on the server instead.',
        },
        status: await apiFetch('/api/browser/status'),
      }),
      onInstallProgress: (cb: (line: string) => void) =>
        onSse('browser:installProgress', (_, data) => cb(data as string)),
      onInstallState: (cb: (state: BrowserInstallState) => void) =>
        onSse('browser:installState', (_, data) => cb(data as BrowserInstallState)),
    },

    log: {
      getHistory: (req?: LogHistoryReq): Promise<LogHistoryPage> => {
        const q = new URLSearchParams()
        if (req?.day) q.set('day', req.day)
        if (req?.cursor) q.set('cursor', req.cursor)
        if (req?.limit) q.set('limit', String(req.limit))
        const qs = q.toString()
        return apiFetch(`/api/log/history${qs ? `?${qs}` : ''}`)
      },
      status: (): Promise<LogStatus> => apiFetch('/api/log/status'),
      clear: () => apiFetch('/api/log/clear', { method: 'POST' }),
      diagnostics: async (): Promise<string> => {
        const res = await fetch('/api/log/diagnostics', { credentials: 'include' })
        if (!res.ok) throw new Error(`Request failed: ${res.status}`)
        return res.text()
      },
      exportCopy: async (req?: { day?: string }): Promise<LogExportRes> => {
        const link = document.createElement('a')
        link.href = `/api/log/export${req?.day ? `?day=${encodeURIComponent(req.day)}` : ''}`
        link.download = ''
        document.body.appendChild(link)
        link.click()
        link.remove()
        return { saved: true }
      },
      openWindow: async () => { window.open('/#logs-window', '_blank', 'noopener') },
      onEntry: (cb: (entry: LogEntry) => void) =>
        onSse('log:stream', (_, data) => cb(data as LogEntry)),
    },
  }
}
