export interface ConnectReq {
  baseUrl: string
  token: string
}

export interface ConnectRes {
  success: boolean
  serverName?: string
  libraryCount?: number
  error?: string
  /** Set when no answer came back at all, as opposed to Plex answering with an error. */
  unreachable?: boolean
  /** The HTTP status when Plex answered with an error. */
  status?: number
}

export interface Library {
  key: string
  title: string
  type: 'movie' | 'show' | 'artist' | 'photo'
  agent?: string
}

export interface FindItemReq {
  title: string
  year?: number
  libraries: string[]
  /** Restrict search to this library type (avoids show/movie cross-matches). */
  type?: 'movie' | 'show'
  /** When set, match by TMDB id first - reliable even when Plex renamed the title. */
  tmdbId?: string
}

export interface FindCollectionReq {
  title: string
}

export interface PlexCollection {
  /** Collection ratingKey. */
  key: string
  title: string
  libraryTitle: string
  thumb?: string
  childCount?: number
  /** True for rule-based (dynamic) Plex collections such as "Trending Movies". */
  smart?: boolean
}

export interface PlexItem {
  key: string
  title: string
  year?: number
  type: 'movie' | 'show' | 'season' | 'episode'
  libraryTitle: string
  thumb?: string
  labels: string[]
  season?: number
  episode?: number
  /** External ids parsed from the item's Plex guids, when available. */
  tmdbId?: string
  tvdbId?: string
  imdbId?: string
}

export interface UploadReq {
  /** Resolved show/movie ratingKey. */
  itemKey: string
  imageUrl: string
  source: 'mediux' | 'posterdb'
  /**
   * Routing hint - when present, the poster is applied to the matching
   * season under itemKey instead of the show itself.
   */
  season?: number | 'Cover' | 'Backdrop'
  /**
   * Routing hint - when present, the poster is applied to the matching
   * episode under itemKey instead of the show itself.
   */
  episode?: number
  /** When true, itemKey is a Plex Collection ratingKey (not a movie/show). */
  isCollection?: boolean
  /** Title shown in log lines, such as "The Bear (2022)". */
  title?: string
}

export interface UploadRes {
  success: boolean
  error?: string
  /** The target season or episode is not in Plex, so nothing was attempted. */
  skipped?: boolean
}

export interface LabelReq {
  label: string
}

export interface ResetReq {
  itemKey: string
  hierarchical?: boolean
  /** Also delete the uploaded poster/background image data from Plex (frees bundle space). */
  deleteUploads?: boolean
}

/** Kinds of artwork a set can carry, as MediUX names them. */
export type ArtworkType = 'poster' | 'backdrop' | 'title_card'

/** A kind of library title a scheduled job can be limited to. */
export type MediaKind = 'movie' | 'show' | 'collection'

export interface ScrapeReq {
  url: string
  workerId?: number
  /** Types to return from either site; unset returns the types picked in Settings for MediUX and everything from ThePosterDB. */
  types?: ArtworkType[]
}

export interface PosterInfo {
  title: string
  /** Full-res / download URL. */
  url: string
  /** Thumbnail for UI display (may differ from url on PosterDB). */
  thumbUrl?: string
  source: 'mediux' | 'posterdb'
  year?: number
  season?: number | 'Cover' | 'Backdrop'
  episode?: number
  /** Poster belongs to an individual movie inside a boxset/collection set. */
  isCollectionMember?: boolean
  /** TMDB id of the movie a collection-member poster targets, for exact item matching. */
  tmdbId?: string
  /** Poster is art for a Plex Collection object (match by collection name, not a movie/show). */
  isCollection?: boolean
}

export interface ScrapeProgress {
  url: string
  status: 'idle' | 'scraping' | 'uploading' | 'done' | 'error'
  posterCount?: number
  uploadedCount?: number
  error?: string
  workerId?: number
}

export interface BulkWriteReq {
  filename: string
  lines: string[]
}

export interface AppConfig {
  baseUrl: string
  token: string
  tvLibraries: string[]
  movieLibraries: string[]
  /** Artwork types every apply starts with; a scheduled job or a page can pick its own. */
  mediuxFilters: ArtworkType[]
  titleMappings: Record<string, string>
  maxWorkers: number
  bulkFiles: string[]
  scraperMinDelay: number
  scraperMaxDelay: number
  scraperInitialDelay: number
  scraperBatchDelay: number
  scraperPageWaitMin: number
  scraperPageWaitMax: number
  clientIdentifier: string
  /** plex.tv id of the account that owns this install; the web UI only lets that account sign in. */
  plexAccountId?: string
  plexAccountName?: string
  plexAccountEmail?: string
  plexAccountThumb?: string
  /** Days of log files to keep (default 14). */
  logRetentionDays?: number
  /** Where the pop-out log window last sat on screen. */
  logWindowBounds?: { x: number; y: number; width: number; height: number }
  /** Library Browser Sets panel width in pixels. */
  libraryPanelWidth?: number
  /** Friendly name of the connected Plex server. */
  plexServerName?: string
  scheduledJobs?: ScheduledJob[]
  /** Schedule used by the quick Schedule and Sync actions in the Library Browser. */
  schedulerQuickCron?: string
  /** Optional - enables tvdb/imdb to tmdb resolution for legacy/HAMA libraries. */
  tmdbApiKey?: string
  /** Download the newest Fribb anime list once a week (default true). */
  animeListAutoUpdate?: boolean
  /** Followed MediUX usernames. Also drives the Creators tab and creator syncs. */
  mediuxSubscriptions?: string[]
  /**
   * Followed ThePosterDB usernames. Kept apart from the MediUX list because the
   * two sites' usernames are separate namespaces - same name, different person.
   */
  posterdbSubscriptions?: string[]
  /** Creators whose sets the Library Browser tucks away behind a "Show" toggle. */
  hiddenCreators?: HiddenCreator[]
  /** Set links the user attached to library items, by Plex ratingKey. */
  linkedSets?: Record<string, string[]>
  /** Local history of applied poster sets (source of truth for Reset). */
  appliedPosters?: AppliedRecord[]
  /** Show the "minimized to tray" notification (default true). */
  trayNotice?: boolean
  /** Library titles excluded from all operations (empty = include all). */
  excludedLibraries?: string[]
  /** Show Plex collections in the Library Browser (default true). */
  collectionsEnabled?: boolean
  /** Library Browser grid sort field (default 'recentlyAdded'). */
  librarySort?: LibrarySort
  /** Library Browser grid sort direction (default 'desc'). */
  librarySortDir?: SortDir
  /** Where the navigation dock sits (default 'auto'). */
  navDock?: NavDockMode
  /** Show the older Manual Import and Title Mappings pages in the navigation; unset, they show when they hold saved work. */
  showLegacyTools?: boolean
  /** Chromium executable to use instead of the managed or bundled one. */
  browserExecutablePath?: string
  /** Signature of the browser executable that last passed a launch check. */
  browserVerified?: string
  /**
   * Folder holding the library data several computers share (see SHARED_KEYS),
   * such as a cloud-synced folder. Kept on this computer only.
   */
  sharedDataDir?: string
}

/** Where the shared library data lives and whether it can be reached. */
export interface SharedDataStatus {
  /** The shared folder; absent when the data stays on this computer. */
  dir?: string
  /** The data file inside the folder. */
  file?: string
  /** The folder can be read and written right now. */
  available: boolean
  /** When the file was last saved, as an ISO timestamp. */
  savedAt?: string
  /** The computer that saved it last. */
  savedBy?: string
  /** Why the folder or its file cannot be used right now. */
  error?: string
}

/** The outcome of choosing or leaving a shared data folder. */
export interface SharedDataResult {
  ok: boolean
  status: SharedDataStatus
  /** Why the change was refused, or what to know about a change that went through. */
  error?: string
  /** The folder already held another computer's data, which was merged with this one's. */
  merged?: boolean
}

/**
 * Navigation dock placement: floating over the pages, docked in the status
 * bar, or docked only while the window is too small to float it clear of content.
 */
export type NavDockMode = 'auto' | 'floating' | 'bar'

/** A creator the user chose to hide, scoped to the site they publish on. */
export interface HiddenCreator {
  source: 'mediux' | 'posterdb'
  username: string
}

/**
 * One applied poster-set, recorded locally so tracking/reset never depends on
 * fragile Plex label round-trips.
 */
export interface AppliedRecord {
  itemKey: string
  title: string
  year?: number
  type: 'movie' | 'show' | 'collection'
  source: 'mediux' | 'posterdb'
  libraryTitle?: string
  thumb?: string
  setId?: string
  uploader?: string
  /** Exact poster image URLs applied (per-poster tracking). */
  posterUrls?: string[]
  /**
   * Art slots filled on the item: poster, backdrop, s<n> for a season poster,
   * s<n>e<n> for a title card. Records written before slots were tracked have
   * none and count as covering the whole item.
   */
  slots?: string[]
  /** ISO timestamp. */
  appliedAt: string
}

export interface LogEntry {
  ts: string
  level: 'error' | 'warn' | 'info' | 'debug' | 'verbose' | 'session' | 'success' | 'scrape'
  module: string
  message: string
  meta?: Record<string, unknown>
  /** Set on the first line a process writes, so viewers can show where each launch begins. */
  marker?: 'start'
}

/** Which saved log lines to read. */
export interface LogHistoryReq {
  /** One day (YYYY-MM-DD, the app's local date); omitted reads the newest lines across days. */
  day?: string
  /** Read the lines before this position, from a previous page's `cursor`. */
  cursor?: string
  /** Most lines to return (default 1000, at most 5000). */
  limit?: number
}

/** A page of saved log lines, oldest first. */
export interface LogHistoryPage {
  entries: LogEntry[]
  /** Pass back as `cursor` to read the lines before these; absent when there are none. */
  cursor?: string
}

/** The saved log files and the limits they are kept to. */
export interface LogStatus {
  /** Kept days, newest first, with the size of each day's file in bytes. */
  days: Array<{ day: string; bytes: number }>
  /** Size of every log file, older-format files included. */
  totalBytes: number
  retentionDays: number
  /** Total size the files are trimmed to, oldest day first. */
  maxBytes: number
}

/** Outcome of saving a copy of the logs. */
export interface LogExportRes {
  saved: boolean
  path?: string
}

export interface UpdateInfo {
  available: boolean
  version?: string
  releaseNotes?: string
  /** desktop = in-app auto-update; docker = manual container update. */
  mode?: 'desktop' | 'docker'
  /** Link to the GitHub release (docker mode). */
  releaseUrl?: string
}

/** What "Clear cached data" removed. */
export interface ClearCachesRes {
  /** Human-readable names of the caches that were cleared. */
  cleared: string[]
}

/** The downloaded copy of the Fribb anime list that maps HAMA's AniDB IDs. */
export interface AnimeListStatus {
  /** A copy exists on disk or in memory. */
  downloaded: boolean
  /** ISO time the copy was fetched. */
  updatedAt?: string
  /** AniDB titles the copy maps; unknown until the list has been read. */
  titles?: number
  /** A download is running. */
  updating: boolean
  /** Why the last download failed, until one succeeds. */
  error?: string
}

/** Where/how the app is running, so the renderer can tailor the update UX. */
export interface AppEnv {
  packaged: boolean
  container: boolean
  web?: boolean
  version: string
  repoUrl: string
}

/** Download progress pushed from electron-updater while a new version downloads. */
export interface UpdateProgress {
  /** 0-100. */
  percent: number
  /** Bytes transferred so far. */
  transferred: number
  /** Total bytes. */
  total: number
  bytesPerSecond: number
}

export interface PlexAuthStatus {
  status: 'idle' | 'waiting' | 'authorized' | 'timeout' | 'error'
  pin?: string
  /** Open this to sign in (shown when no browser can be opened, e.g. Docker). */
  authUrl?: string
  error?: string
  /** Set when auto-connect succeeds at auth time. */
  serverName?: string
  /** Set when sign-in worked but no server address answered. */
  serverError?: string
}

export type BrowserSource = 'managed' | 'bundled' | 'system' | 'custom'

export interface SystemBrowser {
  name: string
  path: string
}

export type BrowserInstallErrorKind =
  | 'offline'
  | 'network'
  | 'blocked'
  | 'disk'
  | 'permission'
  | 'antivirus'
  | 'missing-deps'
  | 'launch'
  | 'cancelled'
  | 'unknown'

export interface BrowserInstallError {
  kind: BrowserInstallErrorKind
  message: string
  /** What the user can do about it. */
  hint: string
  /** Shell command that resolves it (missing Linux system libraries). */
  command?: string
}

export type BrowserInstallStage =
  | 'idle'
  | 'preparing'
  | 'downloading'
  | 'extracting'
  | 'verifying'
  | 'retrying'
  | 'done'
  | 'failed'

export interface BrowserInstallState {
  stage: BrowserInstallStage
  attempt: number
  maxAttempts: number
  /** Download progress of the current file, 0-100, when known. */
  percent: number | null
  label: string
  /** Seconds until the next attempt while retrying. */
  retryInSeconds?: number
  error?: BrowserInstallError
}

export interface BrowserStatus {
  installed: boolean
  executablePath: string
  /** Where the active executable comes from; null when nothing is installed. */
  source: BrowserSource | null
  /** True once the executable has been launched successfully on this machine. */
  verified: boolean
  browsersPath: string
  bundledPath: string | null
  installing: boolean
  installState: BrowserInstallState | null
  /** Browsers found on this machine that can be used without a download. */
  systemBrowsers: SystemBrowser[]
}

export interface BrowserActionResult {
  ok: boolean
  error?: BrowserInstallError
  status: BrowserStatus
}

/** How a run ended; `stopped` means the user stopped it before it finished. */
export type JobRunStatus = 'success' | 'partial' | 'error' | 'stopped'

/** Outcome of one scheduled job run. */
export interface JobRun {
  /** ISO timestamp the run started. */
  startedAt: string
  /** ISO timestamp the run finished. */
  finishedAt: string
  /** What started the run. */
  trigger: 'schedule' | 'manual'
  status: JobRunStatus
  /** Posters uploaded to Plex. */
  uploaded: number
  /** Posters skipped because the same image was already applied to the item. */
  skipped: number
  /** Distinct titles or collections that are not in the Plex library. */
  unmatched: number
  /** Posters that failed to upload. */
  failed: number
  /** URLs that could not be scraped. */
  urlErrors: number
  /** Posters left alone because other art already fills their slot (fill-gaps jobs). */
  covered?: number
  /** Posters whose season or episode does not exist on the matched Plex item. */
  noTarget?: number
  /** First error message, when any. */
  error?: string
  /** Per-title breakdown, each list capped with a trailing "and N more" entry. */
  details?: JobRunDetails
}

export interface JobRunDetails {
  /** Titles that received artwork, as "Title (Year) · N posters". */
  applied: string[]
  /** Titles or collections not found in the Plex library. */
  unmatched: string[]
  /** Titles with a failed upload, as "Title (Year) · error". */
  failed: string[]
  /** Titles left alone because other art fills their slots, as "Title (Year) · N posters". */
  covered?: string[]
  /** Titles whose matched Plex item lacks the season or episode, as "Title (Year) · N posters". */
  noTarget?: string[]
}

/** Live position of a running job, computed by the scheduler and never stored. */
export interface JobProgress {
  /** reading: fetching a creator's catalog; applying: working through sets. */
  phase: 'reading' | 'applying'
  done: number
  total: number
  /** What is being worked on, such as a creator name or a show title. */
  current?: string
  /** Position within the current set, so a large set does not look stalled. */
  poster?: { done: number; total: number }
}

export interface ScheduledJob {
  id: string
  name: string
  urls: string[]
  cronExpr: string
  enabled: boolean
  /** Upload only artwork not already applied to each item. Treated as true when unset. */
  skipApplied?: boolean
  /** Leave any slot that other art already fills, so this job only fills gaps. */
  fillGaps?: boolean
  /** Artwork types this job applies from either site. Unset follows the types picked in Settings. */
  assetTypes?: ArtworkType[]
  /** Kinds of library titles this job applies art to. Unset applies to every kind. */
  mediaTypes?: MediaKind[]
  /** MediUX creator this job syncs, set for jobs created from the Creators view. */
  creator?: string
  /** ISO time; a creator sync applies only sets added or updated after it. Unset applies the whole catalog. */
  since?: string
  lastRun?: string
  lastStatus?: JobRunStatus | 'running'
  lastError?: string
  /** Most recent runs, newest first. */
  history?: JobRun[]
  /** Next firing as an ISO timestamp, computed by the scheduler and never stored. */
  nextRun?: string
  /** Waiting for an earlier job to finish; computed by the scheduler and never stored. */
  queued?: boolean
  /** 1-based place among the runs waiting, when queued; computed by the scheduler and never stored. */
  queuePosition?: number
  /** Position of the current run; computed by the scheduler and never stored. */
  progress?: JobProgress
}

/** Server-side evaluation of a cron expression for the job editor. */
export interface CronPreview {
  valid: boolean
  error?: string
  /** Plain-language description in the scheduler's local time. */
  description: string
  /** Upcoming firings as ISO timestamps. */
  nextRuns: string[]
  /** IANA time zone the scheduler evaluates expressions in. */
  timeZone: string
}

export interface SchedulerEngineStatus {
  /** A 24/7 headless engine elsewhere is running this config's jobs. */
  external: boolean
  /** Last heartbeat from that engine. */
  updatedAt?: string
}

export interface LibrarySection {
  key: string
  title: string
  type: 'movie' | 'show'
}

export interface LibraryItem {
  /** Plex ratingKey. */
  key: string
  title: string
  year?: number
  type: 'movie' | 'show' | 'collection'
  /** Full, token-bearing transcode URL for the UI. */
  thumb?: string
  /** Plex library name (collections). */
  libraryTitle?: string
  /** Member count (collections). */
  childCount?: number
  tmdbId?: string
  tvdbId?: string
  imdbId?: string
  /** HAMA's AniDB id, mapped to TMDB via the Fribb dataset. */
  anidbId?: string
}

/** Sort field for the Library Browser grid (mapped to a Plex sort key). */
export type LibrarySort = 'recentlyAdded' | 'title' | 'year' | 'lastPlayed'
export type SortDir = 'asc' | 'desc'

/** Narrows the Library Browser grid by applied-artwork history. */
export type LibraryArtFilter =
  /** Titles with no applied art on record. */
  | { kind: 'none' }
  /** Titles with any applied art on record. */
  | { kind: 'applied' }
  /** Titles whose applied art no scheduled job keeps updated. */
  | { kind: 'unscheduled' }
  /**
   * Titles with art applied from one creator. The same name on MediUX and
   * ThePosterDB is two people, so the site narrows it; without one, any site
   * matches.
   */
  | { kind: 'uploader'; uploader: string; source?: SetSource }

/**
 * Narrows a TV grid by whether a series is still going. Taken from TMDB when
 * a key is set; otherwise a show counts as continuing when an episode aired in
 * the last year.
 */
export type LibraryStatusFilter = 'continuing' | 'ended'

export interface SectionItemsReq {
  sectionKey: string
  offset: number
  limit: number
  search?: string
  sort?: LibrarySort
  sortDir?: SortDir
  /** When set, the section is filtered before paging. */
  artFilter?: LibraryArtFilter
  /** TV libraries only; ignored for movies. */
  status?: LibraryStatusFilter
  /** Bypass cached section reads, for an explicit refresh. */
  fresh?: boolean
}

export interface SectionItemsRes {
  items: LibraryItem[]
  total: number
}

/** The sites poster sets come from. */
export type SetSource = 'mediux' | 'posterdb'

/** One poster set available for a given title, with its uploader. */
export interface PosterSetSummary {
  /**
   * Set id as the source site numbers it. Only unique *within* a source -
   * MediUX and ThePosterDB both use plain integers and do collide - so anything
   * keying sets across sources must combine it with `source` (see setKey() in
   * src/utils/posterGroups).
   */
  id: string
  /** Which site the set came from. */
  source: SetSource
  setName: string
  uploader: string
  uploaderAvatar?: string
  /** The set's page on its source site. */
  setUrl?: string
  posterCount: number
  backdropCount: number
  titleCardCount: number
  /** Representative poster thumbnail. */
  previewUrl?: string
  /** Every file in the set, ready to apply. */
  posters: PosterInfo[]
  /** Detected from the set's files (title cards/seasons imply a show). */
  mediaType?: 'movie' | 'show'
  /**
   * MediUX only: all-time downloads of the set's files, as MediUX counts them
   * (refreshed daily). ThePosterDB carries no count.
   */
  downloads?: number
  /**
   * 0-based place among this title's sets from the same source, most
   * downloaded first. ThePosterDB lists media pages by downloads, so its page
   * order is the rank; MediUX ranks by `downloads`.
   */
  popularityRank?: number
  /**
   * The link the user attached to this title that the set was read from.
   * Linked sets list first, stay visible when their creator is hidden, and
   * can be unlinked again.
   */
  linkedFrom?: string
}

/** The Plex item a pasted set link is attached to. */
export interface LinkedItemRef {
  key: string
  type: 'movie' | 'show' | 'collection'
  title: string
  year?: number
}

export interface LinkedSetsReq {
  item: LinkedItemRef
  /** Re-read every link instead of using the remembered sets. */
  fresh?: boolean
}

export interface LinkSetReq {
  item: LinkedItemRef
  /** A MediUX set, boxset, movie, show, or collection page, or a ThePosterDB set, poster, or title page. */
  url: string
}

export interface UnlinkSetReq {
  itemKey: string
  url: string
}

export interface LinkedSetsRes {
  sets: PosterSetSummary[]
  /** Links that could not be read, each with the reason; `sets` lacks theirs. */
  errors?: Array<{ url: string; error: string }>
}

export interface BrowseSetsReq {
  type: 'movie' | 'show'
  tmdbId?: string
  tvdbId?: string
  imdbId?: string
  anidbId?: string
  /**
   * Plex title/year. ThePosterDB has no public id search, so its lookup matches
   * on these instead of TMDB.
   */
  title?: string
  year?: number
  /**
   * Sites to search; both when omitted. The panel asks each site on its own so
   * the quick MediUX answer is not held back by the ThePosterDB walk.
   */
  sources?: SetSource[]
  /** Skip remembered title matches (the panel's Refresh button). */
  fresh?: boolean
}

export interface CollectionsReq {
  offset: number
  limit: number
  search?: string
  sort?: LibrarySort
  sortDir?: SortDir
}

export interface CollectionSetsReq {
  collectionKey: string
  title: string
  /** Sites to search; both when omitted. */
  sources?: SetSource[]
  /** Skip remembered title matches. */
  fresh?: boolean
}

/** A set from a creator's page, with library-match info resolved. */
export interface MediuxUserSet extends PosterSetSummary {
  /** Title of the show, movie, or collection the set is for (for matching). */
  title: string
  year?: number
  /** TMDB id of the show or movie. A collection set has none: its art is matched to a Plex collection and its member movies when applied. */
  tmdbId?: string
  /** When the set last changed, as the creator's catalog lists it. */
  dateUpdated?: string
  /** Plex ratingKey if this title is in the library. */
  matchedKey?: string
  matchedType?: 'movie' | 'show'
}

export interface UserSetsReq {
  username: string
  /**
   * 1-based catalog page for a single-page fetch. The library:userSets handler
   * crawls the creator's whole catalog regardless of this value; it's kept for
   * single-page callers.
   */
  page?: number
  /** Revision of the catalog the caller already holds; an unchanged catalog comes back without its sets. */
  rev?: number
}

/**
 * Deep search: find a creator's sets for library titles matching a query - works
 * across the creator's entire catalog (not just the browse-capped first pages).
 */
export interface CreatorSearchReq {
  username: string
  query: string
}

export interface UserSetsRes {
  username: string
  sets: MediuxUserSet[]
  page: number
  /** A full page came back, so more likely exist. */
  hasMore: boolean
  /** The crawl stopped at the page cap, so some sets may be missing. */
  capped?: boolean
  error?: string
}

/** State of a creator's background crawl. */
export type CreatorCrawlStatus = 'crawling' | 'done' | 'capped' | 'error'

/**
 * Immediate response to startUserSets: whatever the backend has buffered for
 * this creator so far, plus the crawl status. An empty snapshot with status
 * 'crawling' means a fresh crawl just began; chunks arrive via userSetsChunk.
 */
export interface UserSetsSnapshot {
  username: string
  sets: MediuxUserSet[]
  status: CreatorCrawlStatus
  capped: boolean
  /** Total sets buffered so far. */
  collected: number
  error?: string
  /** Changes whenever the catalog's sets change. */
  rev: number
  /** The caller's `rev` is current, so `sets` is left empty. */
  unchanged?: boolean
  /** When the catalog was last checked against MediUX (ms epoch), 0 when never. */
  fetchedAt: number
  /** A check for new sets is running. */
  checking?: boolean
  /** A full re-read of the catalog is running; the cached sets stay in use until it finishes. */
  rereading?: boolean
}

/** A streamed batch of a creator's sets as the background crawl progresses. */
export interface UserSetsChunk {
  username: string
  /** Newly matched sets in this batch; the full list when `reset` is set; new or updated sets when `upsert` is set. */
  sets: MediuxUserSet[]
  /** Total sets buffered so far (across all chunks). */
  collected: number
  /** Highest catalog page read so far. */
  page: number
  /** The crawl has finished (settled, capped, or errored). */
  done: boolean
  capped: boolean
  status: CreatorCrawlStatus
  /** Replace the list with `sets` (a finished full re-read). */
  reset?: boolean
  /** Put `sets` first, replacing any with the same id (a check that found new or updated sets). */
  upsert?: boolean
  error?: string
  /** The catalog's revision after this chunk. */
  rev: number
  /** When the catalog was last checked against MediUX (ms epoch). */
  fetchedAt?: number
}

export interface BrowseSetsRes {
  sets: PosterSetSummary[]
  /** The resolved id (echoed back for the UI). */
  tmdbId?: string
  /** e.g. "no_tmdb" when the item can't be matched. */
  error?: string
  /**
   * The item has no TMDB id, so MediUX was skipped. Reported alongside results
   * rather than as `error` when ThePosterDB (which matches on title) still found
   * sets - the browse partly worked, and the UI says so without hiding them.
   */
  tmdbMissing?: boolean
  /** Plex collection member movies (collection browse only). */
  collectionMembers?: LibraryItem[]
  /**
   * A site that was asked but could not answer, with the reason. Its sets are
   * simply absent; the other site's results stand.
   */
  sourceErrors?: Partial<Record<SetSource, string>>
  /** ThePosterDB lists more sets for the title than were read. */
  posterdbCapped?: boolean
  /** The title's page on ThePosterDB, to continue browsing there. */
  posterdbUrl?: string
}

export interface PlexArtSlot {
  key: string
  label: string
  thumb?: string
  kind: 'collection' | 'movie' | 'show' | 'season'
  season?: number
  /** True when this slot is the item the user selected */
  highlight?: boolean
}

export interface CurrentArtReq {
  key: string
  type: 'movie' | 'show' | 'collection'
  title: string
  year?: number
}

export interface CurrentArtRes {
  slots: PlexArtSlot[]
}

export type IpcChannels = {
  'plex:connect': { req: ConnectReq; res: ConnectRes }
  'plex:getLibraries': { req: void; res: Library[] }
  'plex:findItem': { req: FindItemReq; res: PlexItem | null }
  'plex:findCollection': { req: FindCollectionReq; res: PlexCollection | null }
  'plex:uploadPoster': { req: UploadReq; res: UploadRes }
  'plex:getLabeledItems': { req: LabelReq; res: PlexItem[] }
  'plex:resetPoster': { req: ResetReq; res: void }
  'plex:cleanBundles': { req: void; res: void }
  'plex:getStats': { req: void; res: Record<string, number> }
  'scrape:url': { req: ScrapeReq; res: PosterInfo[] }
  'scrape:cancel': { req: void; res: void }
  'config:get': { req: void; res: AppConfig }
  'config:set': { req: Partial<AppConfig>; res: void }
  'config:sharedData': { req: void; res: SharedDataStatus }
  'config:useSharedData': { req: string; res: SharedDataResult }
  'config:pickSharedData': { req: void; res: SharedDataResult }
  'config:stopSharedData': { req: void; res: SharedDataResult }
  'bulk:listFiles': { req: void; res: string[] }
  'bulk:readFile': { req: string; res: string[] }
  'bulk:writeFile': { req: BulkWriteReq; res: void }
  'bulk:newFile': { req: string; res: void }
  'bulk:deleteFile': { req: string; res: void }
  'bulk:renameFile': { req: { oldName: string; newName: string }; res: void }
  'auth:plexSignIn': { req: void; res: string }
  'auth:plexStatus': { req: void; res: PlexAuthStatus }
  'auth:disconnect': { req: void; res: void }
  'auth:cancelSignIn': { req: void; res: void }
  'app:getVersion': { req: void; res: string }
  'app:getEnv': { req: void; res: AppEnv }
  'app:checkUpdate': { req: void; res: UpdateInfo }
  'app:openExternal': { req: string; res: void }
  'app:installUpdate': { req: void; res: void }
  'app:quitAndInstall': { req: void; res: void }
  'app:openLogFolder': { req: void; res: void }
  'app:clearCaches': { req: void; res: ClearCachesRes }
  'app:animeListStatus': { req: void; res: AnimeListStatus }
  'app:updateAnimeList': { req: void; res: AnimeListStatus }
  'applied:record': { req: AppliedRecord[]; res: void }
  'applied:forget': { req: string; res: void }
  'app:updateAvailable': { event: UpdateInfo }
  'app:downloadProgress': { event: UpdateProgress }
  'app:updateReady': { event: void }
  'log:getHistory': { req: LogHistoryReq | undefined; res: LogHistoryPage }
  'log:status': { req: void; res: LogStatus }
  'log:clear': { req: void; res: void }
  'log:diagnostics': { req: void; res: string }
  'log:export': { req: { day?: string } | undefined; res: LogExportRes }
  'log:openWindow': { req: void; res: void }
  'log:stream': { event: LogEntry }
  'scrape:progress': { event: ScrapeProgress }
  'auth:statusChange': { event: PlexAuthStatus }
  'scheduler:list':        { req: void; res: ScheduledJob[] }
  'scheduler:save':        { req: ScheduledJob; res: ScheduledJob }
  'scheduler:delete':      { req: string; res: void }
  'scheduler:runNow':      { req: string; res: void }
  'scheduler:stop':        { req: string; res: void }
  'scheduler:setAutoStart':{ req: boolean; res: void }
  'scheduler:getAutoStart':{ req: void; res: boolean }
  'scheduler:engineStatus':{ req: void; res: SchedulerEngineStatus }
  'scheduler:preview':     { req: string; res: CronPreview }
  'scheduler:reorder':     { req: string[]; res: ScheduledJob[] }
  'scheduler:onChange':    { event: ScheduledJob[] }
  'browser:status':          { req: void; res: BrowserStatus }
  'browser:install':         { req: { force?: boolean } | undefined; res: BrowserActionResult }
  'browser:cancelInstall':   { req: void; res: BrowserStatus }
  'browser:verify':          { req: void; res: BrowserActionResult }
  'browser:useExecutable':   { req: string | null; res: BrowserActionResult }
  'browser:pickExecutable':  { req: void; res: BrowserActionResult }
  'browser:installProgress': { event: string }
  'browser:installState':    { event: BrowserInstallState }
  'library:sections':        { req: void; res: LibrarySection[] }
  'library:items':           { req: SectionItemsReq; res: SectionItemsRes }
  'library:collections':     { req: CollectionsReq; res: SectionItemsRes }
  'library:collectionSets':  { req: CollectionSetsReq; res: BrowseSetsRes }
  'library:sets':            { req: BrowseSetsReq; res: BrowseSetsRes }
  'library:userSets':        { req: UserSetsReq; res: UserSetsRes }
  'library:startUserSets':   { req: UserSetsReq; res: UserSetsSnapshot }
  'library:refreshUserSets': { req: UserSetsReq; res: UserSetsSnapshot }
  'library:rereadUserSets':  { req: UserSetsReq; res: UserSetsSnapshot }
  'library:userSetsChunk':   { event: UserSetsChunk }
  'library:creatorSearch':   { req: CreatorSearchReq; res: UserSetsRes }
  'library:currentArt':      { req: CurrentArtReq; res: CurrentArtRes }
  'library:linkedSets':      { req: LinkedSetsReq; res: LinkedSetsRes }
  'library:linkSet':         { req: LinkSetReq; res: LinkedSetsRes }
  'library:unlinkSet':       { req: UnlinkSetReq; res: void }
}
