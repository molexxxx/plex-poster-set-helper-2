import pLimit from 'p-limit'
import { PosterdbScraper } from './posterdb/posterdbScraper'
import { posterdbUrlType } from './posterdb/posterdbSite'
import type { PosterdbBrowseResult, PosterdbMediaType } from './posterdb/posterdbTypes'
import { MediuxScraper } from './mediux/mediuxScraper'
import { BaseScraper, withTimeout } from './baseScraper'
import { Logger } from '../services/logger'
import { ConfigService } from '../services/config'
import { createInFlight } from '../services/inFlight'
import { readableError } from '../services/readableError'
import type { ArtworkType, PosterInfo, PosterSetSummary, ScrapeProgress } from '../ipc/types'
import { classifyUrl, type ScraperSource } from './urlSource'
import { parseMediuxLink } from './mediux/mediuxSite'
import { posterKind } from '../services/schedule/artworkTypes'

export { classifyUrl, type ScraperSource }

// Scraper instances are reused across calls within a session
let _posterdb: PosterdbScraper | null = null
let _mediux: MediuxScraper | null = null
let _aborted = false

// The library browser gets its own ThePosterDB instance: a scrape session's
// abort() and close() must not cut off or orphan a browse in progress.
let _browsePosterdb: PosterdbScraper | null = null
let _browsesInFlight = 0

/**
 * Longest the library waits on one site's browse, so the sets panel never
 * stays on "Still searching". Only the wait ends; the browse itself runs on.
 */
const BROWSE_DEADLINE_MS = 3 * 60_000
/** Shown after "<site> could not be searched:" when a browse passes the deadline. */
const BROWSE_DEADLINE_MESSAGE = 'the search did not finish within 3 minutes. Use Refresh to try again.'

/** Library browses in flight, so a title asked for twice at once is read once. */
const mediuxBrowses = createInFlight<PosterSetSummary[]>()
const posterdbBrowses = createInFlight<PosterdbBrowseResult & { error?: string }>()

function getPosterdb(): PosterdbScraper
{
  if (!_posterdb) _posterdb = new PosterdbScraper()
  return _posterdb
}

function getMediux(): MediuxScraper
{
  if (!_mediux) _mediux = new MediuxScraper()
  return _mediux
}

function getScraper(source: ScraperSource): BaseScraper | null
{
  if (source === 'posterdb') return getPosterdb()
  if (source === 'mediux')   return getMediux()
  return null
}

export type ProgressCallback = (progress: ScrapeProgress) => void

/** Routes scrape requests to the right site scraper and manages their shared lifecycle. */
export const ScraperFactory = {
  /**
   * Scrapes a single URL, reporting progress along the way.
   *
   * @param url - Page to scrape.
   * @param onProgress - Receives status transitions for the UI.
   * @param workerId - Worker slot shown in progress events.
   * @param types - Artwork types to return from either site; unset returns the
   *   types picked in Settings for MediUX and everything from ThePosterDB.
   * @returns The posters found, empty on failure or unsupported URLs.
   */
  async scrapeUrl(
    url: string,
    onProgress: ProgressCallback,
    workerId = 0,
    types?: readonly ArtworkType[],
  ): Promise<PosterInfo[]>
  {
    if (_aborted) return []

    const source = classifyUrl(url)
    if (source === 'unknown')
    {
      Logger.warn('ScraperFactory', `Unknown URL source: ${url}`)
      onProgress({ url, status: 'error', error: 'Unsupported URL (must be theposterdb.com or mediux.io)', workerId })
      return []
    }

    const scraper = getScraper(source)!
    onProgress({ url, status: 'scraping', workerId })

    try
    {
      const found = await scraper.scrape(url, types)
      const posters = types ? found.filter(p => types.includes(posterKind(p))) : found
      onProgress({ url, status: 'done', posterCount: posters.length, workerId })
      return posters
    }
    catch (err)
    {
      const error = readableError(err)
      Logger.error('ScraperFactory', `scrapeUrl failed [${url}]: ${error}`)
      onProgress({ url, status: 'error', error, workerId })
      return []
    }
  },

  /**
   * Scrapes multiple URLs concurrently, capped at the configured worker count.
   *
   * @param urls - Pages to scrape.
   * @param onProgress - Receives status transitions for the UI.
   * @returns Posters keyed by their source URL.
   */
  async scrapeMany(
    urls: string[],
    onProgress: ProgressCallback,
  ): Promise<Map<string, PosterInfo[]>>
  {
    _aborted = false
    const cfg = ConfigService.get()
    const limit = pLimit(Math.max(1, cfg.maxWorkers))
    const results = new Map<string, PosterInfo[]>()

    const tasks = urls.map((url, i) =>
      limit(async () =>
      {
        if (_aborted) return
        const workerId = (i % cfg.maxWorkers) + 1
        const posters = await ScraperFactory.scrapeUrl(url, onProgress, workerId)
        results.set(url, posters)
      })
    )

    await Promise.allSettled(tasks)
    return results
  },

  /** Aborts all in-flight scrapes. */
  abort(): void
  {
    _aborted = true
    _posterdb?.abort()
    _mediux?.abort()
    Logger.info('ScraperFactory', 'Scrape session aborted')
  },

  /** Closes scraper browser instances at the end of a session. */
  async close(): Promise<void>
  {
    await Promise.allSettled([
      _posterdb?.close(),
      _mediux?.close(),
    ])
    _posterdb = null
    _mediux = null
    _aborted = false
    Logger.info('ScraperFactory', 'Scraper browsers closed')
  },

  /**
   * Lists MediUX sets for a TMDB title (library browser). A browse of the same
   * title already running is joined rather than started again.
   *
   * @param tmdbId - Resolved TMDB id.
   * @param type - Media type of the title.
   * @returns Set summaries with uploader metadata.
   * @throws When MediUX cannot be read, or the browse passes the deadline.
   */
  async browseMediux(tmdbId: string, type: 'movie' | 'show'): Promise<PosterSetSummary[]>
  {
    return mediuxBrowses(`${type}|${tmdbId}`, () =>
      withTimeout(getMediux().browseSets(tmdbId, type), BROWSE_DEADLINE_MS, BROWSE_DEADLINE_MESSAGE))
  },

  /**
   * Lists ThePosterDB sets for a title (library browser). Matched by title/year
   * rather than TMDB - ThePosterDB has no public id lookup - so this works for
   * items MediUX can't resolve, and returns nothing when the title isn't there.
   *
   * @param title - Plex title.
   * @param year - Release year, when known.
   * @param type - Movie, show, or collection.
   * @param fresh - Skip remembered title matches.
   * @returns The sets found, or an empty result carrying the reason (never
   *   throws). A browse of the same title already running is joined.
   */
  async browsePosterdb(
    title: string,
    year: number | undefined,
    type: PosterdbMediaType,
    fresh = false,
  ): Promise<PosterdbBrowseResult & { error?: string }>
  {
    return posterdbBrowses(`${type}|${title}|${year ?? ''}|${fresh ? 'fresh' : ''}`, async () =>
    {
      const scraper = (_browsePosterdb ??= new PosterdbScraper())
      _browsesInFlight++
      // Pages come over plain HTTP; the browser only steps in for a gated
      // page. Drop it once no browse needs it, counting one that ran past the
      // deadline, so neither the desktop app nor a long-lived container keeps
      // an idle Chromium around.
      const browse = scraper.browseSets(title, year, type, fresh).finally(async () =>
      {
        if (--_browsesInFlight === 0) await scraper.close().catch(() => {})
      })
      try
      {
        return await withTimeout(browse, BROWSE_DEADLINE_MS, BROWSE_DEADLINE_MESSAGE)
      }
      catch (err)
      {
        const error = readableError(err)
        Logger.warn('ScraperFactory', `browsePosterdb failed for "${title}": ${error}`)
        return { sets: [], capped: false, error }
      }
    })
  },

  /**
   * Reads the sets behind a ThePosterDB link the user attached to a title.
   *
   * @param url - Set, poster, or title page link.
   * @param title - Plex title the posters are classified against.
   * @param year - Its release year, when known.
   * @param type - Movie, show, or collection.
   * @returns The sets; throws with the reason when the link cannot be used.
   */
  async linkPosterdb(url: string, title: string, year: number | undefined, type: PosterdbMediaType): Promise<PosterSetSummary[]>
  {
    const scraper = (_browsePosterdb ??= new PosterdbScraper())
    _browsesInFlight++
    try
    {
      return await scraper.linkSets(url, title, year, type)
    }
    finally
    {
      if (--_browsesInFlight === 0) await scraper.close().catch(() => {})
    }
  },

  /**
   * Reads the sets behind a MediUX link the user attached to a title.
   *
   * @param url - Set, boxset, movie, show, or collection page link.
   * @returns The sets; throws with the reason when the link cannot be used.
   */
  async linkMediux(url: string): Promise<PosterSetSummary[]>
  {
    return getMediux().linkSets(url)
  },

  /**
   * Lists MediUX sets with art for a Plex collection. A browse of the same
   * collection already running is joined rather than started again.
   *
   * @param collectionTitle - The collection's name in Plex.
   * @param tmdbCollectionId - Its TMDB collection id, when known.
   * @param childTmdbIds - TMDB ids of its movies, in collection order.
   * @returns Set summaries with collection art.
   * @throws When the browse passes the deadline.
   */
  async browseMediuxCollection(
    collectionTitle: string,
    tmdbCollectionId: string | undefined,
    childTmdbIds: string[],
  ): Promise<PosterSetSummary[]>
  {
    return mediuxBrowses(`collection|${tmdbCollectionId ?? ''}|${childTmdbIds.join(',')}|${collectionTitle}`, () =>
      withTimeout(
        getMediux().browseCollectionSets(collectionTitle, tmdbCollectionId, childTmdbIds),
        BROWSE_DEADLINE_MS,
        BROWSE_DEADLINE_MESSAGE,
      ))
  },

  /**
   * Lists one page of a MediUX creator's catalog (up to 50 sets of one kind).
   *
   * @param username - Creator to browse.
   * @param page - 1-based catalog page. Use browseMediuxUserAll for the full
   *   catalog.
   * @returns That page's sets with the title and year each is for.
   */
  async browseMediuxUser(username: string, page = 1)
  {
    return getMediux().browseUserSets(username, page)
  },

  /**
   * Lists the sets a MediUX creator added or changed since their catalog was
   * cached (see MediuxScraper.changedUserSets).
   *
   * @param username - Creator to check.
   * @param known - Cached set ids with the update time each was cached at.
   * @param opts - Page bound per kind and an abort signal.
   * @returns The new and changed sets, most recently updated first.
   */
  async mediuxUserChanges(
    username: string,
    known: ReadonlyMap<string, string | undefined>,
    opts: Parameters<ReturnType<typeof getMediux>['changedUserSets']>[2] = {},
  )
  {
    return getMediux().changedUserSets(username, known, opts)
  },

  /**
   * Lists a MediUX creator's entire set catalog by reading and deduping all
   * pages. Pass `onBatch`/`signal` to stream results and control abort from a
   * background crawl (see MediuxScraper.browseAllUserSets).
   *
   * @param username - Creator to browse.
   * @param opts - Optional streaming callback and per-crawl abort signal.
   * @returns Every set the creator owns and whether the page cap stopped it.
   */
  async browseMediuxUserAll(
    username: string,
    opts: Parameters<ReturnType<typeof getMediux>['browseAllUserSets']>[1] = {},
  )
  {
    return getMediux().browseAllUserSets(username, opts)
  },

  /**
   * Checks whether a URL belongs to a supported scraping source.
   *
   * @param url - URL to inspect.
   * @returns true for theposterdb.com and mediux.io URLs.
   */
  isSupported(url: string): boolean
  {
    return classifyUrl(url) !== 'unknown'
  },

  /**
   * Returns the URL's source site.
   *
   * @param url - URL to inspect.
   * @returns The source, or null when unsupported.
   */
  sourceOf(url: string): 'posterdb' | 'mediux' | null
  {
    const src = classifyUrl(url)
    return src === 'unknown' ? null : src
  },

  /**
   * Describes a URL's source and page type for display in the scrape tab.
   *
   * @param url - URL to inspect.
   * @returns The source plus a page-type hint when recognisable.
   */
  describeUrl(url: string): { source: ScraperSource; type?: string }
  {
    const source = classifyUrl(url)
    if (source === 'posterdb') return { source, type: posterdbUrlType(url) }
    if (source === 'mediux')
    {
      const kind = parseMediuxLink(url)?.kind
      return { source, type: kind === 'boxset' || kind === 'show' ? kind : 'set' }
    }
    return { source }
  },
}
