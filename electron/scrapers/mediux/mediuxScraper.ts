import { BaseScraper, mapPool, sleep } from '../baseScraper'
import { Logger } from '../../services/logger'
import { ConfigService } from '../../services/config'
import type { PosterInfo, PosterSetSummary, MediuxUserSet } from '../../ipc/types'
import type { ApiBoxset, ApiCreatorRef, ApiMovieDetail, ApiSetSummary, ApiSetTree, ApiUserProfile, ApiUserSetKind } from './apiTypes'
import { mediuxGet } from './mediuxApi'
import { mediuxAvatarUrl, parseMediuxLink, type MediuxLink, type MediuxSetKind } from './mediuxSite'
import { setPosters } from './setPosters'
import { creatorSet, normalizeCollectionName, rankByDownloads, setDisplayName, setSummary } from './setSummaries'

/*
 * MediUX is read through its public JSON API (see mediuxApi.ts); the website
 * itself sits behind a browser check and is never loaded. A title lists its
 * sets without their artwork, so each set is read from its own path, a few at
 * a time.
 */

const SET_KINDS: readonly MediuxSetKind[] = ['showSet', 'movieSet', 'collectionSet']
const SET_PATHS: Record<MediuxSetKind, string> = { showSet: 'show-set', movieSet: 'movie-set', collectionSet: 'collection-set' }
/** Sets read at once for one title, boxset, or link. */
const SET_READS = 4
/**
 * Sets read at once during a creator catalog crawl, which can read thousands.
 * Kept below SET_READS so a crawl running in the background leaves room for
 * Library Browser lookups and stays light on MediUX.
 */
const CATALOG_SET_READS = 2
/** Creator profiles read at once for their avatars. */
const PROFILE_READS = 4
/** Pause between a creator's catalog pages, so a long crawl stays light on MediUX. */
const CATALOG_PAGE_PAUSE_MS = 250
/** Sets a creator link gives the scrape queue: the creator's most recently updated ones. */
const CREATOR_LINK_SETS = 24
/** Member movies whose collection is looked up when a Plex collection has no TMDB collection id. */
const MAX_MEMBER_LOOKUPS = 3
/** For reads no scrape session can stop, such as a Library Browser lookup. */
const NEVER = (): boolean => false

/** One page of one kind of set on a creator's profile. */
interface CatalogPage { kind: MediuxSetKind; path: string }

function isSetKind(kind: string | undefined): kind is MediuxSetKind
{
  return !!kind && (SET_KINDS as readonly string[]).includes(kind)
}

function isSetTree(set: { kind: string }): set is ApiSetTree
{
  return isSetKind(set.kind)
}

/** Reads MediUX sets, boxsets, title pages, and creator catalogs through the public API. */
export class MediuxScraper extends BaseScraper
{
  /** Which kind each set id turned out to be, so a set link is not probed twice. */
  private readonly _setKinds = new Map<string, MediuxSetKind>()
  /** Creator username to avatar address, or null when the creator has none. */
  private readonly _avatars = new Map<string, string | null>()

  /**
   * Reads a MediUX link into posters.
   *
   * @param url - Set, boxset, show, movie, collection, or creator page link.
   * @param types - File types to keep; unset keeps the types picked in Settings.
   * @returns Posters of the allowed file types, empty when the link holds none.
   * @throws When the link is not a MediUX page the app reads, or MediUX cannot be read.
   */
  async scrape(url: string, types?: readonly string[]): Promise<PosterInfo[]>
  {
    Logger.scrape('MediUX', `Reading: ${url}`)
    const link = parseMediuxLink(url)
    if (!link) throw new Error('Not a MediUX set, boxset, show, movie, collection, or creator link')
    const allowed = new Set<string>(types ?? ConfigService.get().mediuxFilters)

    const sets = await this._linkTrees(link, () => this._aborted)
    const out: PosterInfo[] = []
    for (const set of sets)
    {
      const found = setPosters(set, allowed)
      Logger.scrape('MediUX', `"${setDisplayName(set)}" → ${found.length} poster(s)`)
      out.push(...found)
    }
    if (!sets.length) Logger.warn('MediUX', `No sets found for: ${url}`)
    else Logger.scrape('MediUX', `Total: ${out.length} poster(s) from ${url}`)
    return out
  }

  /**
   * Lists all sets for a TMDB title with creator details, for the Library
   * Browser. A movie also lists the sets made for its collection that hold
   * art for the movie.
   *
   * @param tmdbId - Resolved TMDB id.
   * @param type - Media type of the title.
   * @returns Set summaries ranked by downloads, empty when none exist.
   */
  async browseSets(tmdbId: string, type: 'movie' | 'show'): Promise<PosterSetSummary[]>
  {
    Logger.scrape('MediUX', `Browsing sets for ${type} ${tmdbId}`)
    const trees = type === 'show' ? await this._titleSets('showSet', `/shows/${tmdbId}/sets`, NEVER) : await this._movieTrees(tmdbId, NEVER)
    if (!trees.length)
    {
      Logger.warn('MediUX', `No sets found for ${type} ${tmdbId}`)
      return []
    }
    const summaries = rankByDownloads(await this._summaries(trees))
    Logger.scrape('MediUX', `Browse: ${summaries.length} set(s) for ${type} ${tmdbId}`)
    return summaries
  }

  /**
   * Lists the MediUX sets made for a Plex collection. The TMDB collection id
   * is used when known; otherwise the collection is found through its first
   * member movies, and used only when its name matches the Plex collection.
   *
   * @param collectionTitle - The collection's name in Plex.
   * @param tmdbCollectionId - Its TMDB collection id, when known.
   * @param childTmdbIds - TMDB ids of its movies, in collection order.
   * @returns Set summaries ranked by downloads, empty when none exist.
   */
  async browseCollectionSets(
    collectionTitle: string,
    tmdbCollectionId: string | undefined,
    childTmdbIds: string[],
  ): Promise<PosterSetSummary[]>
  {
    Logger.scrape('MediUX', `Browsing collection sets: "${collectionTitle}"`)
    const collectionId = tmdbCollectionId ?? await this._collectionOfMembers(collectionTitle, childTmdbIds)
    if (!collectionId)
    {
      Logger.warn('MediUX', `No MediUX collection found for "${collectionTitle}"`)
      return []
    }
    const trees = await this._titleSets('collectionSet', `/collections/${collectionId}/sets`, NEVER)
    const summaries = rankByDownloads(await this._summaries(trees))
    Logger.scrape('MediUX', `Collection browse: ${summaries.length} set(s) for "${collectionTitle}"`)
    return summaries
  }

  /**
   * Reads the sets behind a link the user attached to a title: one set, a
   * boxset's sets, or every set on a movie, show, or collection page.
   *
   * @param url - MediUX link.
   * @returns The sets, ready for the Library Browser.
   * @throws When the link is a creator page or not a page the app reads, or the page has no sets.
   */
  async linkSets(url: string): Promise<PosterSetSummary[]>
  {
    const link = parseMediuxLink(url)
    if (!link) throw new Error('Not a MediUX set, boxset, movie, show, or collection page link')
    if (link.kind === 'creator') throw new Error('A creator page lists every set they made; open it from the Creators tab, or link one set, a boxset, or a title page here')
    if (link.kind === 'show' || link.kind === 'movie') return this.browseSets(link.id, link.kind)

    const trees = await this._linkTrees(link, NEVER)
    if (!trees.length) throw new Error('No set data found at that link')
    return this._summaries(trees)
  }

  /**
   * Lists the kinds of set a creator has published, with page counts.
   *
   * @param username - Creator to look up.
   * @returns Show, movie, and collection set kinds that hold at least one set.
   * @throws When MediUX has no creator by that name.
   */
  async userSetKinds(username: string): Promise<ApiUserSetKind[]>
  {
    const name = username.trim().toLowerCase()
    const res = await mediuxGet<ApiUserSetKind[]>(`/users/${encodeURIComponent(name)}/sets`)
    if (!res) throw new Error(`MediUX has no creator named @${username}`)
    return res.data.filter(k => isSetKind(k.kind) && k.totalItems > 0 && k.totalPages > 0)
  }

  /**
   * Reads one page of a creator's catalog with every set's artwork. Catalog
   * pages are numbered across the creator's show, movie, and collection sets
   * in turn (see {@link MediuxScraper.browseAllUserSets}).
   *
   * @param username - Creator to browse.
   * @param page - 1-based catalog page; each holds up to 50 sets of one kind.
   * @returns The page's sets, empty past the end of the catalog.
   * @throws When the page or one of its sets cannot be read.
   */
  async browseUserSets(username: string, page = 1): Promise<MediuxUserSet[]>
  {
    const plan = catalogPlan(await this.userSetKinds(username))
    const entry = plan[page - 1]
    if (!entry) return []
    return this._catalogPage(username, entry)
  }

  /**
   * Walks a creator's entire catalog, returning every set with its artwork.
   *
   * A creator's profile lists show, movie, and collection sets separately, 50
   * to a page, most recently updated first, without their artwork. The crawl
   * takes one page of each kind in turn, so recent sets of every kind arrive
   * early, and reads each listed set from its own path. Sets are deduped by id.
   *
   * When `onBatch` is supplied, each page's new sets are emitted as they land
   * (and a final `done: true` batch), so a caller can stream results instead
   * of waiting for the whole crawl. A `signal` overrides the shared abort
   * flag so a background crawl survives a foreground scrape cancel.
   *
   * A page or set that cannot be read rejects the crawl rather than ending
   * it, so a caller never mistakes a partial catalog for a complete one.
   *
   * @param username - Creator to browse.
   * @param opts.maxPages - Safety bound on catalog pages walked (default 400, about 20,000 sets).
   * @param opts.signal - Per-crawl abort token; when present it replaces the
   *   scraper's shared `_aborted` flag for this crawl.
   * @param opts.onBatch - Called with each page's new sets, then once with an
   *   empty `done: true` batch.
   * @param opts.startPage - First catalog page to read, to resume a checkpointed crawl.
   * @param opts.seen - Set ids collected before the resume point; they are not read again.
   * @returns The deduped sets and whether the page cap stopped the crawl.
   */
  async browseAllUserSets(
    username: string,
    opts: {
      maxPages?: number
      signal?: { aborted: boolean }
      onBatch?: (newSets: MediuxUserSet[], info: { page: number; done: boolean; capped: boolean }) => void | Promise<void>
      startPage?: number
      seen?: ReadonlySet<string>
    } = {},
  ): Promise<{ sets: MediuxUserSet[]; capped: boolean }>
  {
    const maxPages = Math.max(1, opts.maxPages ?? 400)
    const { signal, onBatch } = opts
    const aborted = () => (signal ? signal.aborted : this._aborted)

    const plan = catalogPlan(await this.userSetKinds(username))
    const last = Math.min(plan.length, maxPages)
    const seen = new Set<string>(opts.seen ?? [])
    const all: MediuxUserSet[] = []
    let lastPage = 0

    for (let page = Math.max(1, opts.startPage ?? 1); page <= last && !aborted(); page++)
    {
      const fresh = (await this._catalogPage(username, plan[page - 1], seen, aborted)).filter(s => !seen.has(s.id))
      if (aborted()) break
      for (const s of fresh)
      {
        seen.add(s.id)
        all.push(s)
      }
      lastPage = page
      await onBatch?.(fresh, { page, done: false, capped: false })
      if (page < last && !aborted()) await sleep(CATALOG_PAGE_PAUSE_MS)
    }

    const capped = !aborted() && plan.length > maxPages
    Logger.scrape('MediUX', `Creator "${username}": ${all.length} set(s) read${capped ? ' (page cap hit)' : ''}`)
    await onBatch?.([], { page: lastPage, done: true, capped })
    return { sets: all, capped }
  }

  /**
   * Finds the sets a creator added or changed since their catalog was cached.
   * Each kind's pages list the most recently updated sets first, so a kind is
   * walked only until a page holds nothing new, and only changed sets are read.
   *
   * @param username - Creator to check.
   * @param known - Cached set ids with the update time each was cached at.
   * @param opts.maxPages - Most pages walked per kind.
   * @param opts.signal - Abort token for this check.
   * @returns The new and changed sets with their artwork, most recently updated first.
   */
  async changedUserSets(
    username: string,
    known: ReadonlyMap<string, string | undefined>,
    opts: { maxPages?: number; signal?: { aborted: boolean } } = {},
  ): Promise<MediuxUserSet[]>
  {
    const maxPages = Math.max(1, opts.maxPages ?? 25)
    const aborted = () => !!opts.signal?.aborted
    const changed: ApiSetSummary[] = []

    for (const kind of await this.userSetKinds(username))
    {
      const pages = Math.min(kind.totalPages, maxPages)
      for (let page = 1; page <= pages && !aborted(); page++)
      {
        const listed = await this._listPage(pagePath(kind.path, page))
        const fresh = listed.filter(s => !known.has(String(s.id)) || known.get(String(s.id)) !== s.updatedAt)
        changed.push(...fresh.map(s => ({ ...s, kind: kind.kind })))
        if (!fresh.length) break
      }
    }
    if (aborted() || !changed.length) return []

    return (await this._catalogEntries(username, changed.map(s => ({ ...s, kind: s.kind as MediuxSetKind })), aborted))
      .sort((a, b) => (Date.parse(b.dateUpdated ?? '') || 0) - (Date.parse(a.dateUpdated ?? '') || 0))
  }

  /**
   * Reads the sets a link points at, with their artwork.
   *
   * @param link - A parsed MediUX link.
   * @param aborted - Tells whether the read was stopped.
   * @returns The sets; a creator link gives their most recently updated ones.
   */
  private async _linkTrees(link: MediuxLink, aborted: () => boolean): Promise<ApiSetTree[]>
  {
    switch (link.kind)
    {
      case 'set':
      {
        const set = await this._readSet(link.id, link.setKind)
        return set ? [set] : []
      }
      case 'boxset':
      {
        const res = await mediuxGet<ApiBoxset>(`/boxsets/${link.id}`)
        if (!res) return []
        const owner: ApiCreatorRef = res.data.creator
        return res.data.sets.filter(isSetTree).map(s => ({ ...s, creator: s.creator ?? owner }))
      }
      case 'show':
        return this._titleSets('showSet', `/shows/${link.id}/sets`, aborted)
      case 'movie':
        return this._movieTrees(link.id, aborted)
      case 'collection':
        return this._titleSets('collectionSet', `/collections/${link.id}/sets`, aborted)
      case 'creator':
        return this._recentCreatorSets(link.username, aborted)
    }
  }

  /**
   * Reads every set a title lists.
   *
   * @param kind - The kind of set the listing holds.
   * @param listPath - The title's set listing path.
   * @param aborted - Tells whether the read was stopped.
   * @returns The sets with their artwork and download counts, in listing order.
   */
  private async _titleSets(kind: MediuxSetKind, listPath: string, aborted: () => boolean): Promise<ApiSetTree[]>
  {
    const listed = await this._listPage(listPath)
    return this._readSets(listed.map(s => ({ kind, id: s.id })), aborted)
  }

  /**
   * Reads a movie's own sets and its collection's sets that hold art for it.
   *
   * @param tmdbId - The movie's TMDB id.
   * @param aborted - Tells whether the read was stopped.
   * @returns Movie sets first, then the collection sets.
   */
  private async _movieTrees(tmdbId: string, aborted: () => boolean): Promise<ApiSetTree[]>
  {
    const [own, detail] = await Promise.all([
      this._titleSets('movieSet', `/movies/${tmdbId}/sets`, aborted),
      mediuxGet<ApiMovieDetail>(`/movies/${tmdbId}`),
    ])
    const collectionId = detail?.data.collection?.id
    if (collectionId == null) return own
    const shared = await this._titleSets('collectionSet', `/collections/${collectionId}/sets`, aborted)
    const holdsMovie = (set: ApiSetTree) =>
      set.kind === 'collectionSet' && !!set.collection.movies?.some(m => String(m.id) === tmdbId && (m.poster || m.backdrop))
    return [...own, ...shared.filter(holdsMovie)]
  }

  /**
   * Finds the MediUX collection a Plex collection's movies belong to.
   *
   * @param collectionTitle - The collection's name in Plex.
   * @param childTmdbIds - TMDB ids of its movies, in collection order.
   * @returns The collection's id, or undefined when no member names a matching collection.
   */
  private async _collectionOfMembers(collectionTitle: string, childTmdbIds: string[]): Promise<string | undefined>
  {
    const wanted = normalizeCollectionName(collectionTitle)
    for (const id of childTmdbIds.slice(0, MAX_MEMBER_LOOKUPS))
    {
      if (this._aborted) return undefined
      const detail = await mediuxGet<ApiMovieDetail>(`/movies/${id}`)
      const collection = detail?.data.collection
      if (!collection) continue
      const name = normalizeCollectionName(collection.title)
      if (name === wanted || name.includes(wanted) || wanted.includes(name)) return String(collection.id)
    }
    return undefined
  }

  /**
   * Reads a creator's most recently updated sets across every kind.
   *
   * @param username - The creator.
   * @param aborted - Tells whether the read was stopped.
   * @returns Up to {@link CREATOR_LINK_SETS} sets, newest first.
   */
  private async _recentCreatorSets(username: string, aborted: () => boolean): Promise<ApiSetTree[]>
  {
    const kinds = await this.userSetKinds(username)
    const listed: Array<ApiSetSummary & { kind: MediuxSetKind }> = []
    for (const kind of kinds)
    {
      for (const s of await this._listPage(pagePath(kind.path, 1))) listed.push({ ...s, kind: kind.kind as MediuxSetKind })
    }
    listed.sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
    return this._readSets(listed.slice(0, CREATOR_LINK_SETS), aborted)
  }

  /**
   * Reads one catalog page: its listing, then each listed set that is not
   * already known.
   *
   * @param username - The creator.
   * @param entry - The page to read.
   * @param seen - Set ids to leave unread.
   * @param aborted - Tells whether the crawl was stopped.
   * @returns The page's sets as catalog entries.
   */
  private async _catalogPage(
    username: string,
    entry: CatalogPage,
    seen: ReadonlySet<string> = new Set(),
    aborted: () => boolean = () => this._aborted,
  ): Promise<MediuxUserSet[]>
  {
    const listed = (await this._listPage(entry.path)).filter(s => !seen.has(String(s.id)))
    return this._catalogEntries(username, listed.map(s => ({ ...s, kind: entry.kind })), aborted)
  }

  /**
   * Reads listed sets into catalog entries. Each entry is stamped with the
   * update time its listing showed, which is what a later check compares.
   *
   * @param username - The creator.
   * @param listed - Sets from a catalog listing, with their kind.
   * @param aborted - Tells whether the read was stopped.
   * @returns One entry per set that still exists.
   */
  private async _catalogEntries(
    username: string,
    listed: Array<ApiSetSummary & { kind: MediuxSetKind }>,
    aborted: () => boolean,
  ): Promise<MediuxUserSet[]>
  {
    if (!listed.length) return []
    const avatar = await this._avatar(username)
    const stamps = new Map(listed.map(s => [String(s.id), s.updatedAt]))
    const trees = await this._readSets(listed, aborted, true)
    return trees.map(t =>
    {
      const entry = creatorSet(t, avatar)
      return { ...entry, dateUpdated: stamps.get(entry.id) ?? entry.dateUpdated }
    })
  }

  /**
   * Reads a listing of sets.
   *
   * @param path - A title's set listing or a creator's catalog page.
   * @returns The listed sets, empty when nothing exists at the path.
   */
  private async _listPage(path: string): Promise<ApiSetSummary[]>
  {
    const res = await mediuxGet<ApiSetSummary[]>(path)
    return Array.isArray(res?.data) ? res.data : []
  }

  /**
   * Reads sets from their own paths, a few at a time. A set that no longer
   * exists is left out.
   *
   * @param refs - Kind and id of each set.
   * @param aborted - Tells whether the read was stopped; sets not yet started are then skipped.
   * @param crawl - Part of a catalog crawl: fewer reads at once, and the
   *   responses are not kept for revalidation, since the catalog cache holds them.
   * @returns The sets, in the order asked for.
   */
  private async _readSets(
    refs: Array<{ kind: MediuxSetKind; id: number }>,
    aborted: () => boolean,
    crawl = false,
  ): Promise<ApiSetTree[]>
  {
    const read = await mapPool(refs, crawl ? CATALOG_SET_READS : SET_READS, async ref =>
    {
      if (aborted()) return null
      const res = await mediuxGet<ApiSetTree>(`/${SET_PATHS[ref.kind]}/${ref.id}`, { remember: !crawl })
      if (res) this._setKinds.set(String(ref.id), ref.kind)
      return res?.data ?? null
    })
    return read.filter((s): s is ApiSetTree => s !== null)
  }

  /**
   * Reads one set whose kind may not be known. A set link names only the id,
   * so each kind's path is asked in turn until one answers.
   *
   * @param id - The set's id.
   * @param hint - The kind, when the link named it.
   * @returns The set, or null when no kind has a set by that id.
   */
  private async _readSet(id: string, hint?: MediuxSetKind): Promise<ApiSetTree | null>
  {
    const first = hint ?? this._setKinds.get(id)
    const order = first ? [first, ...SET_KINDS.filter(k => k !== first)] : SET_KINDS
    for (const kind of order)
    {
      const res = await mediuxGet<ApiSetTree>(`/${SET_PATHS[kind]}/${id}`)
      if (!res) continue
      this._setKinds.set(id, kind)
      return res.data
    }
    return null
  }

  /**
   * Converts sets into Library Browser summaries, with each creator's avatar.
   *
   * @param trees - Sets with their artwork.
   * @returns One summary per set, in the same order.
   */
  private async _summaries(trees: ApiSetTree[]): Promise<PosterSetSummary[]>
  {
    const creators = [...new Set(trees.map(t => t.creator?.username).filter((u): u is string => !!u))]
    await mapPool(creators, PROFILE_READS, u => this._avatar(u))
    return trees.map(t => setSummary(t, undefined, (t.creator && this._avatars.get(t.creator.username.toLowerCase())) || undefined))
  }

  /**
   * Looks up a creator's avatar, once per session. A profile that cannot be
   * read costs only the picture.
   *
   * @param username - The creator.
   * @returns The avatar address, or undefined when the creator has none.
   */
  private async _avatar(username: string): Promise<string | undefined>
  {
    const key = username.trim().toLowerCase()
    const cached = this._avatars.get(key)
    if (cached !== undefined) return cached ?? undefined
    let res: Awaited<ReturnType<typeof mediuxGet<ApiUserProfile>>>
    try
    {
      res = await mediuxGet<ApiUserProfile>(`/users/${encodeURIComponent(key)}`)
    }
    catch
    {
      return undefined
    }
    const id = res?.data.avatar?.id
    const avatar = id ? mediuxAvatarUrl(id) : null
    this._avatars.set(key, avatar)
    return avatar ?? undefined
  }
}

/**
 * Builds the address of a page of a creator's sets from the first page's path.
 *
 * @param firstPagePath - Path of page 1, as the profile gives it.
 * @param page - 1-based page number.
 * @returns The page's path.
 */
function pagePath(firstPagePath: string, page: number): string
{
  return firstPagePath.replace(/\/pages\/\d+$/, `/pages/${page}`)
}

/**
 * Orders a creator's catalog pages: page 1 of each kind, then page 2 of each,
 * and so on, so the most recently updated sets of every kind come first.
 *
 * @param kinds - The creator's set kinds with their page counts.
 * @returns Every page, in crawl order.
 */
function catalogPlan(kinds: ApiUserSetKind[]): CatalogPage[]
{
  const plan: CatalogPage[] = []
  const deepest = Math.max(0, ...kinds.map(k => k.totalPages))
  for (let page = 1; page <= deepest; page++)
  {
    for (const kind of kinds)
    {
      if (page <= kind.totalPages) plan.push({ kind: kind.kind as MediuxSetKind, path: pagePath(kind.path, page) })
    }
  }
  return plan
}
