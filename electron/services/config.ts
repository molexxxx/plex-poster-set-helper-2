import fs from 'fs'
import path from 'path'
import { randomUUID } from 'crypto'
import type { AppConfig, SharedDataResult, SharedDataStatus } from '../ipc/types'
import { getUserDataPath, getLogPath } from '../runtime/paths'
import { isWebMode } from '../runtime/runtime'
import { SHARED_KEYS, SharedDataStore, pickShared } from './sharedData'
import { moveMediuxAddresses } from './mediuxMigration'

/** The server address a fresh install starts with. */
export const DEFAULT_SERVER_URL = 'http://localhost:32400'

const DEFAULTS: AppConfig = {
  baseUrl: DEFAULT_SERVER_URL,
  token: '',
  tvLibraries: [],
  movieLibraries: [],
  mediuxFilters: ['poster', 'backdrop', 'title_card'],
  titleMappings: {},
  maxWorkers: 4,
  bulkFiles: [],
  scraperMinDelay: 0.1,
  scraperMaxDelay: 0.5,
  scraperInitialDelay: 0.0,
  scraperBatchDelay: 2.0,
  scraperPageWaitMin: 0.0,
  scraperPageWaitMax: 0.5,
  clientIdentifier: '',
  logRetentionDays: 14,
  libraryPanelWidth: 560,
  plexServerName: '',
  scheduledJobs: [],
  tmdbApiKey: '',
  animeListAutoUpdate: true,
  mediuxSubscriptions: [],
  posterdbSubscriptions: [],
  hiddenCreators: [],
  linkedSets: {},
  appliedPosters: [],
  trayNotice: true,
  excludedLibraries: [],
  collectionsEnabled: true,
  librarySort: 'recentlyAdded',
  librarySortDir: 'desc',
  navDock: 'auto',
}

/** Web/Docker store tokens in plain JSON; desktop encrypts with OS keychain when available. */
function persistTokensAsPlaintext(): boolean {
  return isWebMode() || !!process.env.PLEX_HELPER_CONFIG_DIR
}

function jsonConfigPath(): string {
  return path.join(getUserDataPath(), 'config.json')
}

function readJsonStore(): Partial<AppConfig> {
  try {
    const raw = fs.readFileSync(jsonConfigPath(), 'utf8')
    return JSON.parse(raw) as Partial<AppConfig>
  } catch {
    return {}
  }
}

function writeJsonStore(data: Record<string, unknown>): void {
  const dir = getUserDataPath()
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(jsonConfigPath(), JSON.stringify(data, null, 2), 'utf8')
}

/** One-time import from legacy electron-store file (app-config.json). */
function migrateLegacyElectronStore(): void {
  const target = jsonConfigPath()
  if (fs.existsSync(target)) return

  const legacyPath = path.join(getUserDataPath(), 'app-config.json')
  if (!fs.existsSync(legacyPath)) return

  try {
    const legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8')) as Record<string, unknown>
    writeJsonStore(legacy)
    fs.renameSync(legacyPath, `${legacyPath}.migrated`)
  } catch {
    /* keep legacy file; fresh config will be created on first write */
  }
}

function readRaw(): Partial<AppConfig> {
  return readJsonStore()
}

function writeKey(key: string, value: unknown): void {
  const current = readJsonStore()
  writeJsonStore({ ...current, [key]: value })
}

function decryptToken(stored: string): string {
  if (!stored) return ''
  if (persistTokensAsPlaintext()) return stored
  try {
    const { safeStorage } = require('electron') as typeof import('electron')
    if (safeStorage.isEncryptionAvailable()) {
      const buf = Buffer.from(stored, 'base64')
      return safeStorage.decryptString(buf)
    }
  } catch { /* fall through */ }
  return stored
}

function encryptToken(token: string): string {
  if (persistTokensAsPlaintext()) return token
  try {
    const { safeStorage } = require('electron') as typeof import('electron')
    if (safeStorage.isEncryptionAvailable()) {
      return safeStorage.encryptString(token).toString('base64')
    }
  } catch { /* fall through */ }
  return token
}

function sharedDirOf(raw: Partial<AppConfig>): string | undefined {
  return raw.sharedDataDir?.trim() || undefined
}

/**
 * Persistent app configuration in userData/config.json (all runtimes). With a
 * shared data folder set, the library data (SHARED_KEYS) is read from and
 * written to that folder's file instead, while this file keeps its last own
 * copy for when sharing stops.
 */
export const ConfigService = {
  async init() {
    migrateLegacyElectronStore()
    if (!readRaw().clientIdentifier) {
      writeKey('clientIdentifier', randomUUID())
    }
    ConfigService.moveMediuxAddresses()
  },

  /**
   * Rewrites saved mediux.pro links and thumbnails to mediux.io (see
   * moveMediuxAddresses). Runs on every start, since a shared data folder can
   * bring back records written by a computer still on an older version. An
   * unreachable shared folder leaves the data as it is until the next start.
   */
  moveMediuxAddresses(): void {
    try {
      const moved = moveMediuxAddresses(ConfigService.get())
      if (moved) ConfigService.set(moved)
    } catch {
      /* retried on the next start */
    }
  },

  get(): AppConfig {
    const raw = readRaw()
    const config = { ...DEFAULTS, ...raw }
    const dir = sharedDirOf(raw)
    if (dir) {
      const shared = SharedDataStore.read(dir)
      if (shared) Object.assign(config, pickShared(DEFAULTS), shared)
    }
    if (config.token) {
      config.token = decryptToken(config.token as string)
    }
    return config
  },

  /**
   * Saves settings. Library data goes to the shared folder when one is set.
   *
   * @throws When the shared folder cannot be reached.
   */
  set(partial: Partial<AppConfig>) {
    const updates: Record<string, unknown> = { ...partial }
    if (updates.token !== undefined) {
      updates.token = encryptToken(partial.token as string)
    }
    const dir = sharedDirOf(readRaw())
    const shared = pickShared(updates)
    if (dir && Object.keys(shared).length) {
      SharedDataStore.write(dir, shared)
      for (const key of SHARED_KEYS) delete updates[key]
    }
    Object.entries(updates).forEach(([key, value]) => {
      writeKey(key, value)
    })
  },

  /** Where the library data is kept and whether that folder can be reached. */
  sharedData(): SharedDataStatus {
    return SharedDataStore.status(sharedDirOf(readRaw()))
  },

  /**
   * Keeps the library data in a folder several computers can reach. What the
   * folder already holds is merged with this computer's data, so a second
   * computer joining loses nothing on either side.
   *
   * @param input - The folder path.
   * @returns The new status, or why the folder was refused.
   */
  useSharedData(input: string): SharedDataResult {
    const dir = input.trim() ? path.resolve(input.trim()) : ''
    if (!dir) return { ok: false, status: ConfigService.sharedData(), error: 'Choose a folder first' }
    try {
      const { merged } = SharedDataStore.join(dir, pickShared(ConfigService.get()))
      writeKey('sharedDataDir', dir)
      return { ok: true, status: ConfigService.sharedData(), merged }
    } catch (err) {
      return { ok: false, status: ConfigService.sharedData(), error: err instanceof Error ? err.message : String(err) }
    }
  },

  /**
   * Brings the library data back to this computer: the shared folder's
   * current data is copied into config.json and the folder is no longer used.
   *
   * @returns The new status, with a note when the folder could not be read
   *   and this computer's older copy is kept instead.
   */
  stopSharedData(): SharedDataResult {
    const dir = sharedDirOf(readRaw())
    if (!dir) return { ok: true, status: ConfigService.sharedData() }
    const shared = SharedDataStore.readNow(dir)
    const current = readJsonStore()
    writeJsonStore({ ...current, ...(shared ?? {}), sharedDataDir: undefined })
    SharedDataStore.reset()
    return {
      ok: true,
      status: ConfigService.sharedData(),
      error: shared ? undefined : 'The shared folder could not be read, so this computer keeps the copy it had when sharing started.',
    }
  },

  getLogPath(): string {
    return getLogPath()
  },
}
