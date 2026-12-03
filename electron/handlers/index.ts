import type { BrowserWindow } from 'electron'
import { PlexService } from '../services/plex/plexService'
import { ScraperFactory } from '../scrapers/scraperFactory'
import { mapPool } from '../scrapers/baseScraper'
import { BulkService } from '../services/bulkService'
import { PlexAuthService } from '../services/plexAuthService'
import { ConfigService } from '../services/config'
import { Logger } from '../services/logger'
import { SchedulerService } from '../services/schedulerService'
import { PlaywrightService } from '../services/playwrightService'
import { CreatorSetsService } from '../services/creatorSetsService'
import { ShowStatusService } from '../services/showStatusService'
import { LinkedSetsService } from '../services/linkedSets'
import { AnimeMappingService } from '../services/animeMappingService'
import { appEvents } from '../runtime/events'
import { getAppVersion, isContainerEnv, isWebMode } from '../runtime/runtime'
import type {
  ConnectReq, FindItemReq, FindCollectionReq, UploadReq, LabelReq, ResetReq,
  ScrapeReq, ScrapeProgress, BulkWriteReq, PlexAuthStatus, ScheduledJob,
  SectionItemsReq, BrowseSetsReq, BrowseSetsRes, UserSetsReq, UserSetsRes,
  UserSetsSnapshot, CollectionsReq, CollectionSetsReq,
  CreatorSearchReq, MediuxUserSet, AppEnv, UpdateInfo,
  CurrentArtReq, ClearCachesRes, AppliedRecord, PosterSetSummary,
  LinkedSetsReq, LinkSetReq, UnlinkSetReq, AnimeListStatus, LogHistoryReq,
} from '../ipc/types'
import { mergeAppliedRecords } from '../services/schedule/appliedArt'
import { parseArtworkTypes } from '../services/schedule/artworkTypes'
import { browseOutcome, type SourceResult } from '../services/browseSets'
import { resetPosterdbCaches } from '../scrapers/posterdb/posterdbScraper'
import { readableError } from '../services/readableError'

const REPO = 'molexxxx/plex-poster-set-helper-2'

/**
 * Runs one site's browse and keeps its failure to itself, so the other site's
 * sets still reach the panel.
 *
 * @param site - Name for the log line.
 * @param run - The browse.
 * @returns The sets, or an empty result carrying the reason.
 */
async function browseSource(site: string, run: () => Promise<PosterSetSummary[]>): Promise<SourceResult> {
  try {
    return { sets: await run() }
  } catch (err) {
    const error = readableError(err)
    Logger.warn('Library', `${site} browse failed: ${error}`)
    return { sets: [], error }
  }
}
const REPO_URL = `https://github.com/${REPO}`

function emitAuth(status: PlexAuthStatus) {
  appEvents.emitEvent('auth:statusChange', status)
}

function emitScrape(progress: ScrapeProgress) {
  appEvents.emitEvent('scrape:progress', progress)
}

function isNewer(latest: string, current: string): boolean {
  const norm = (v: string) => v.replace(/^v/, '').split(/[.-]/).map(n => parseInt(n, 10) || 0)
  const a = norm(latest), b = norm(current)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0, y = b[i] ?? 0
    if (x !== y) return x > y
  }
  return false
}

async function checkGithubRelease(): Promise<{ version?: string; notes?: string; url?: string } | null> {
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { 'User-Agent': 'plex-poster-set-helper-2', Accept: 'application/vnd.github+json' },
    })
    if (!r.ok) return null
    const j = await r.json() as { tag_name?: string; body?: string; html_url?: string }
    return { version: (j.tag_name ?? '').replace(/^v/, ''), notes: j.body, url: j.html_url }
  } catch {
    return null
  }
}

export const handlers = {
  plex: {
    connect: (req: ConnectReq) => PlexService.connect(req),
    getLibraries: () => {
      const conn = PlexService.getConnection()
      if (!conn) return []
      return PlexService.fetchLibraries(conn.baseUrl, conn.token)
    },
    getLibraryCount: (key: string, type: 'movie' | 'show') => PlexService.getLibraryCount(key, type),
    findItem: (req: FindItemReq) => PlexService.findInLibrary(req),
    findCollection: (req: FindCollectionReq) => PlexService.findCollection(req),
    uploadPoster: (req: UploadReq) => PlexService.uploadPoster(req),
    getLabeledItems: (req: LabelReq) => PlexService.getLabeledItems(req),
    resetPoster: async (req: ResetReq) => { await PlexService.resetPoster(req) },
    cleanBundles: () => PlexService.cleanBundles(),
    getStats: () => PlexService.getStats(),
  },

  library: {
    sections: () => PlexService.getSections(),
    items: (req: SectionItemsReq) => PlexService.getSectionItems(req),
    collections: (req: CollectionsReq) => PlexService.listCollections(req),
    collectionSets: async (req: CollectionSetsReq): Promise<BrowseSetsRes> => {
      const want = new Set(req.sources ?? ['mediux', 'posterdb'])
      try {
        const info = await PlexService.getCollectionInfo(req.collectionKey)
        const title = info.title || req.title
        if (!info.children.length) return { sets: [], error: 'no_movies' }

        // MediUX is looked up by TMDB id, ThePosterDB by collection name; the
        // two run side by side and neither can spoil the other's results.
        const mediuxP = want.has('mediux') ? (async () => {
          // Resolve every member's TMDB id at once - each is an independent Plex/
          // TMDB lookup, so a sequential loop just stacks the latency. Promise.all
          // preserves order, which matters: the first id seeds the collection-id
          // lookup and the fallback scan walks members in order.
          const resolved = await Promise.all(info.children.map(child => PlexService.resolveTmdbId(child)))
          const childTmdbIds = resolved.filter((id): id is string => !!id)

          let tmdbCollectionId = info.tmdbCollectionId
          if (!tmdbCollectionId && childTmdbIds[0]) {
            tmdbCollectionId = (await PlexService.resolveTmdbCollectionId(childTmdbIds[0])) ?? undefined
          }
          const hasTmdb = !!tmdbCollectionId || childTmdbIds.length > 0
          Logger.scrape(
            'Library',
            `Collection "${title}": tmdbCollection=${tmdbCollectionId ?? 'none'}, ${childTmdbIds.length}/${info.children.length} child TMDB id(s)`,
          )
          const result = hasTmdb
            ? await browseSource('MediUX', () => ScraperFactory.browseMediuxCollection(title, tmdbCollectionId, childTmdbIds))
            : { sets: [] }
          return { hasTmdb, result }
        })() : undefined
        const posterdbP = want.has('posterdb')
          ? ScraperFactory.browsePosterdb(title, undefined, 'collection', req.fresh)
          : undefined
        const [mediux, posterdb] = await Promise.all([mediuxP, posterdbP])

        return {
          ...browseOutcome({ hasTmdb: mediux?.hasTmdb ?? true, mediux: mediux?.result, posterdb }),
          collectionMembers: info.children,
          posterdbCapped: posterdb?.capped || undefined,
          posterdbUrl: posterdb?.mediaUrl,
        }
      } catch (err) {
        Logger.error('Library', `collectionSets failed: ${err instanceof Error ? err.message : String(err)}`)
        return { sets: [], error: err instanceof Error ? err.message : String(err) }
      }
    },
    sets: async (req: BrowseSetsReq): Promise<BrowseSetsRes> => {
      const want = new Set(req.sources ?? ['mediux', 'posterdb'])
      try {
        // The two sites are looked up independently and in parallel: MediUX
        // needs a TMDB id, ThePosterDB matches on title. Either can come back
        // empty, or fail, without spoiling the other's results.
        const mediuxP = want.has('mediux') ? (async () => {
          const tmdbId = (await PlexService.resolveTmdbId({
            key: '', title: '', type: req.type,
            tmdbId: req.tmdbId, tvdbId: req.tvdbId, imdbId: req.imdbId, anidbId: req.anidbId,
          })) ?? undefined
          const result = tmdbId
            ? await browseSource('MediUX', () => ScraperFactory.browseMediux(tmdbId, req.type))
            : { sets: [] }
          return { tmdbId, result }
        })() : undefined
        const posterdbP = want.has('posterdb') && req.title
          ? ScraperFactory.browsePosterdb(req.title, req.year, req.type, req.fresh)
          : undefined
        const [mediux, posterdb] = await Promise.all([mediuxP, posterdbP])

        return {
          ...browseOutcome({ hasTmdb: !!mediux?.tmdbId, mediux: mediux?.result, posterdb }),
          tmdbId: mediux?.tmdbId,
          posterdbCapped: posterdb?.capped || undefined,
          posterdbUrl: posterdb?.mediaUrl,
        }
      } catch (err) {
        Logger.error('Library', `browse sets failed: ${err instanceof Error ? err.message : err}`)
        return { sets: [], error: err instanceof Error ? err.message : String(err) }
      }
    },
    userSets: async (req: UserSetsReq): Promise<UserSetsRes> => {
      try {
        // MediUX no longer paginates cumulatively, so crawl every page and dedupe
        // to get the creator's full catalog instead of just the first ~24 sets.
        const { sets, capped } = await ScraperFactory.browseMediuxUserAll(req.username)
        // Bound Plex lookups - a large creator can return thousands of sets, and
        // an unbounded Promise.all would fire that many concurrent Plex queries.
        const resolved = await mapPool(sets, 8, async s => {
          if (!s.title) return s
          const match = await PlexService.findInLibrary({ title: s.title, year: s.year, libraries: [], type: s.mediaType })
          return match ? { ...s, matchedKey: match.key, matchedType: match.type as 'movie' | 'show' } : s
        })
        return { username: req.username, sets: resolved, page: 1, hasMore: false, capped }
      } catch (err) {
        Logger.error('Library', `browseMediuxUserAll failed: ${err instanceof Error ? err.message : err}`)
        return { username: req.username, sets: [], page: 1, hasMore: false, error: err instanceof Error ? err.message : String(err) }
      }
    },
    // Streaming entry point: returns whatever is buffered now and (re)starts a
    // background crawl that emits `library:userSetsChunk` as pages land.
    startUserSets: async (req: UserSetsReq): Promise<UserSetsSnapshot> => CreatorSetsService.start(req.username, undefined, req.rev),
    refreshUserSets: async (req: UserSetsReq): Promise<UserSetsSnapshot> => CreatorSetsService.check(req.username, req.rev),
    rereadUserSets: async (req: UserSetsReq): Promise<UserSetsSnapshot> => CreatorSetsService.reread(req.username, req.rev),
    creatorSearch: async (req: CreatorSearchReq): Promise<UserSetsRes> => {
      const username = req.username
      const q = req.query.trim()
      if (q.length < 2) return { username, sets: [], page: 1, hasMore: false }
      try {
        const target = username.toLowerCase()
        const sections = await PlexService.getSections()
        const items = []
        for (const sec of sections) {
          const res = await PlexService.getSectionItems({ sectionKey: sec.key, offset: 0, limit: 6, search: q })
          items.push(...res.items)
          if (items.length >= 12) break
        }
        const out: MediuxUserSet[] = []
        const seen = new Set<string>()
        for (const item of items.slice(0, 10)) {
          if (item.type === 'collection') continue
          const tmdbId = await PlexService.resolveTmdbId({
            key: item.key, title: item.title, type: item.type,
            tmdbId: item.tmdbId, tvdbId: item.tvdbId, imdbId: item.imdbId, anidbId: item.anidbId,
          })
          if (!tmdbId) continue
          const sets = await ScraperFactory.browseMediux(tmdbId, item.type)
          for (const s of sets) {
            if (s.uploader.toLowerCase() !== target || seen.has(s.id)) continue
            seen.add(s.id)
            out.push({ ...s, title: item.title, year: item.year, matchedKey: item.key, matchedType: item.type })
          }
        }
        return { username, sets: out, page: 1, hasMore: false }
      } catch (err) {
        Logger.error('Library', `creatorSearch failed: ${err instanceof Error ? err.message : err}`)
        return { username, sets: [], page: 1, hasMore: false, error: err instanceof Error ? err.message : String(err) }
      }
    },
    currentArt: (req: CurrentArtReq) => PlexService.getCurrentArt(req),
    linkedSets: (req: LinkedSetsReq) => LinkedSetsService.resolve(req.item, req.fresh),
    linkSet: (req: LinkSetReq) => LinkedSetsService.link(req.item, req.url),
    unlinkSet: (req: UnlinkSetReq) => LinkedSetsService.unlink(req.itemKey, req.url),
  },

  scrape: {
    url: (req: ScrapeReq) => ScraperFactory.scrapeUrl(req.url, emitScrape, req.workerId, parseArtworkTypes(req.types)),
    cancel: async () => {
      ScraperFactory.abort()
      await ScraperFactory.close()
    },
  },

  config: {
    get: () => ConfigService.get(),
    set: (partial: Parameters<typeof ConfigService.set>[0]) => {
      if (!partial) return
      const { sharedDataDir: _sharedDataDir, ...rest } = partial
      ConfigService.set(rest)
      if ('logRetentionDays' in rest) Logger.setRetention(rest.logRetentionDays)
    },
    sharedData: () => ConfigService.sharedData(),
    useSharedData: (dir: string) => {
      const res = ConfigService.useSharedData(typeof dir === 'string' ? dir : '')
      if (res.ok) Logger.info('App', `Library data is now shared through ${res.status.dir}${res.merged ? ', merged with the data already there' : ''}`)
      else Logger.warn('App', `Could not use ${dir} for shared data: ${res.error}`)
      return res
    },
    stopSharedData: () => {
      const res = ConfigService.stopSharedData()
      Logger.info('App', `Library data is back on this computer only${res.error ? ` (${res.error})` : ''}`)
      return res
    },
  },

  bulk: {
    listFiles: () => BulkService.list(),
    readFile: (filename: string) => BulkService.read(filename),
    writeFile: ({ filename, lines }: BulkWriteReq) => BulkService.write(filename, lines),
    newFile: (filename: string) => BulkService.create(filename),
    deleteFile: (filename: string) => BulkService.delete(filename),
    renameFile: (oldName: string, newName: string) => BulkService.rename(oldName, newName),
  },

  auth: {
    beginSignIn: async (_win?: BrowserWindow | null) => {
      try {
        const waiting = await PlexAuthService.beginSignIn(_win ?? null, emitAuth)
        void PlexAuthService.waitForActiveSignIn()
          .catch(err => {
            const error = err instanceof Error ? err.message : String(err)
            if (error !== 'Sign-in cancelled') {
              emitAuth({ status: 'error', error })
            }
          })
        return waiting
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err)
        emitAuth({ status: 'error', error })
        throw err
      }
    },
    getStatus: async () => {
      const status = PlexAuthService.getStatus()
      if (status.status === 'authorized') {
        const cfg = ConfigService.get()
        return { ...status, serverName: cfg.plexServerName ?? '' }
      }
      return status
    },
    disconnect: async () => {
      PlexAuthService.cancel()
      await PlexAuthService.disconnect()
      emitAuth({ status: 'idle' })
    },
    /** Abandons a sign-in that has not been approved yet, keeping any linked account. */
    cancelSignIn: () =>
    {
      PlexAuthService.cancel()
    },
  },

  app: {
    getVersion: () => getAppVersion(),
    getEnv: (): AppEnv => ({
      packaged: !isContainerEnv() && !isWebMode(),
      container: isContainerEnv() || isWebMode(),
      web: isWebMode(),
      version: getAppVersion(),
      repoUrl: REPO_URL,
    }),
    openExternal: (url: string) => {
      if (isWebMode()) return
      // Only hand web links to the OS. Refusing other schemes (file:, custom
      // protocol handlers, etc.) stops a compromised renderer or a malicious
      // scraped link from launching arbitrary apps via the shell.
      let parsed: URL
      try { parsed = new URL(url) } catch { return }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return
      const { shell } = require('electron') as typeof import('electron')
      void shell.openExternal(url)
    },
    checkUpdate: async (): Promise<UpdateInfo> => {
      if (!isContainerEnv() && !isWebMode()) {
        try {
          const { app } = require('electron') as typeof import('electron')
          const { autoUpdater } = require('electron-updater') as typeof import('electron-updater')
          const result = await autoUpdater.checkForUpdates()
          const info = result?.updateInfo
          const available = !!info?.version && isNewer(info.version, app.getVersion())
          const notes = typeof info?.releaseNotes === 'string' ? info.releaseNotes : undefined
          return { available, version: info?.version, releaseNotes: notes, mode: 'desktop' as const }
        } catch {
          return { available: false, mode: 'desktop' as const }
        }
      }
      const rel = await checkGithubRelease()
      const version = getAppVersion()
      if (rel?.version && isNewer(rel.version, version)) {
        return { available: true, version: rel.version, releaseNotes: rel.notes, releaseUrl: rel.url, mode: 'docker' as const }
      }
      return { available: false, mode: 'docker' as const }
    },
    installUpdate: () => {
      if (!isWebMode()) {
        const { autoUpdater } = require('electron-updater') as typeof import('electron-updater')
        autoUpdater.downloadUpdate()
      }
    },
    quitAndInstall: () => {
      if (!isWebMode()) {
        const { autoUpdater } = require('electron-updater') as typeof import('electron-updater')
        autoUpdater.quitAndInstall(true, true)
      }
    },
    openLogFolder: () => {
      if (isWebMode()) return ConfigService.getLogPath()
      const { shell } = require('electron') as typeof import('electron')
      return shell.openPath(ConfigService.getLogPath())
    },
    // Derived caches only: creator catalogs, series statuses, and the light
    // library listings behind the grid filters. Config, history, logs, and the
    // bundled browser stay.
    clearCaches: (): ClearCachesRes => {
      CreatorSetsService.clearDisk()
      ShowStatusService.clearDisk()
      PlexService.clearGridCaches()
      resetPosterdbCaches()
      LinkedSetsService.clearCache()
      Logger.info('App', 'Cached data cleared')
      return { cleared: ['Creator catalogs', 'Series statuses', 'Library listings', 'ThePosterDB title matches', 'Linked set pages'] }
    },
    animeListStatus: (): Promise<AnimeListStatus> => AnimeMappingService.status(),
    updateAnimeList: (): Promise<AnimeListStatus> => AnimeMappingService.update(),
  },

  // Applied-poster history is merged here so the renderer never round-trips
  // the whole list (which outgrows the web API's body limit as it fills) and
  // cannot overwrite records a scheduled run wrote in the meantime.
  applied: {
    record: (records: AppliedRecord[]): void => {
      const list = Array.isArray(records) ? records.filter(r => r && typeof r.itemKey === 'string') : []
      if (!list.length) return
      ConfigService.set({ appliedPosters: mergeAppliedRecords(ConfigService.get().appliedPosters ?? [], list) })
    },
    forget: (itemKey: string): void => {
      const existing = ConfigService.get().appliedPosters ?? []
      ConfigService.set({ appliedPosters: existing.filter(r => r.itemKey !== itemKey) })
    },
  },

  scheduler: {
    list: () => SchedulerService.list(),
    save: (job: ScheduledJob) => SchedulerService.save(job),
    delete: (id: string) => SchedulerService.delete(id),
    runNow: (id: string) => SchedulerService.runNow(id),
    stop: (id: string) => SchedulerService.stop(id),
    setAutoStart: (enable: boolean) => SchedulerService.setAutoStart(enable),
    getAutoStart: () => SchedulerService.getAutoStart(),
    engineStatus: () => SchedulerService.engineStatus(),
    preview: (expr: string) => SchedulerService.preview(expr),
    reorder: (ids: string[]) => SchedulerService.reorder(ids),
  },

  browser: {
    getStatus: () => PlaywrightService.getStatus(),
    install: (options?: { force?: boolean }) => PlaywrightService.install(options ?? {}),
    cancelInstall: () => PlaywrightService.cancelInstall(),
    verify: () => PlaywrightService.verify(),
    useExecutable: (execPath: string | null) => PlaywrightService.useExecutable(execPath),
  },

  log: {
    getHistory: (req?: LogHistoryReq) => Logger.history(req ?? {}),
    status: () => Logger.status(),
    clear: () => Logger.clear(),
    diagnostics: () => Logger.diagnostics(),
  },
}
