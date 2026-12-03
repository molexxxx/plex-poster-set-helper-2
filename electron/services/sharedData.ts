import fs from 'fs'
import os from 'os'
import path from 'path'
import type { AppConfig, HiddenCreator, SharedDataStatus } from '../ipc/types'
import { mergeAppliedRecords } from './schedule/appliedArt'

/**
 * Config keys that describe the Plex library and the user's picks rather than
 * this computer. With a shared folder set they live in its data file, so every
 * computer using the same Plex server reads and writes one copy. Sign-in, the
 * server address, schedules, and app settings stay on each computer.
 */
export const SHARED_KEYS = [
  'appliedPosters', 'linkedSets', 'titleMappings', 'mediuxSubscriptions', 'posterdbSubscriptions', 'hiddenCreators',
] as const

export type SharedKey = typeof SHARED_KEYS[number]
export type SharedData = Partial<Pick<AppConfig, SharedKey>>

/** The data file's name inside the shared folder. */
export const SHARED_FILE = 'plex-poster-set-helper-data.json'

/** How long a read of the file is trusted before the disk is checked again. */
const FRESH_MS = 1000
/** How long a folder that could not be reached is left alone before the next try. */
const OFFLINE_BACKOFF_MS = 30_000
const RENAME_ATTEMPTS = 5
const RENAME_WAIT_MS = 100

interface Snapshot
{
  data: SharedData
  savedAt?: string
  savedBy?: string
  mtimeMs: number
  size: number
}

interface FolderState
{
  /** Last good read or write of the file. */
  snapshot?: Snapshot
  checkedAt: number
  /** Why the last check failed, while backing off. */
  error?: string
}

const folders = new Map<string, FolderState>()

/**
 * Picks the shared keys out of a config object.
 *
 * @param source - Any object holding config keys.
 * @returns Only the shared keys it holds.
 */
export function pickShared(source: object): SharedData
{
  const out: Record<string, unknown> = {}
  for (const key of SHARED_KEYS) if (key in source) out[key] = (source as Record<string, unknown>)[key]
  return out as SharedData
}

/**
 * Combines this computer's data with what a shared folder already holds, so
 * joining a folder another computer set up loses nothing. History keeps every
 * record, newest first; links, follows, and hidden creators are unions; a
 * title mapping both sides hold keeps the folder's version.
 *
 * @param folder - The data already in the folder.
 * @param local - This computer's data.
 * @returns The merged data.
 */
export function mergeSharedData(folder: SharedData, local: SharedData): SharedData
{
  const byAge = [...(folder.appliedPosters ?? []), ...(local.appliedPosters ?? [])]
    .sort((a, b) => (a.appliedAt ?? '').localeCompare(b.appliedAt ?? ''))
  const linkedSets: Record<string, string[]> = { ...(folder.linkedSets ?? {}) }
  for (const [key, urls] of Object.entries(local.linkedSets ?? {}))
    linkedSets[key] = [...new Set([...(linkedSets[key] ?? []), ...urls])]
  const hidden = new Map<string, HiddenCreator>()
  for (const c of [...(folder.hiddenCreators ?? []), ...(local.hiddenCreators ?? [])]) hidden.set(`${c.source}|${c.username}`, c)
  return {
    appliedPosters: mergeAppliedRecords([], byAge),
    linkedSets,
    titleMappings: { ...(local.titleMappings ?? {}), ...(folder.titleMappings ?? {}) },
    mediuxSubscriptions: [...new Set([...(folder.mediuxSubscriptions ?? []), ...(local.mediuxSubscriptions ?? [])])],
    posterdbSubscriptions: [...new Set([...(folder.posterdbSubscriptions ?? []), ...(local.posterdbSubscriptions ?? [])])],
    hiddenCreators: [...hidden.values()],
  }
}

function fileIn(dir: string): string
{
  return path.join(dir, SHARED_FILE)
}

function isFolder(dir: string): boolean
{
  try
  {
    return fs.statSync(dir).isDirectory()
  }
  catch
  {
    return false
  }
}

function sleep(ms: number): void
{
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

/**
 * Reads the data file as it is on disk.
 *
 * @param dir - The shared folder.
 * @param previous - The last good read, reused when the file has not changed.
 * @returns The file's data, or null when the folder holds no data file yet.
 * @throws When the folder cannot be reached or the file is not valid.
 */
function readSnapshot(dir: string, previous?: Snapshot): Snapshot | null
{
  const file = fileIn(dir)
  let stat: fs.Stats
  try
  {
    stat = fs.statSync(file)
  }
  catch (err)
  {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT' && isFolder(dir)) return null
    throw Object.assign(new Error(`The shared data folder cannot be reached: ${dir}`), { cause: err })
  }
  if (previous && previous.mtimeMs === stat.mtimeMs && previous.size === stat.size) return previous
  let parsed: unknown
  try
  {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'))
  }
  catch
  {
    throw new Error(`The shared data file could not be read: ${file}`)
  }
  const body = parsed as { data?: unknown; savedAt?: unknown; savedBy?: unknown } | null
  if (!body || typeof body !== 'object' || !body.data || typeof body.data !== 'object')
    throw new Error(`The shared data file is not one this app wrote: ${file}`)
  return {
    data: pickShared(body.data),
    savedAt: typeof body.savedAt === 'string' ? body.savedAt : undefined,
    savedBy: typeof body.savedBy === 'string' ? body.savedBy : undefined,
    mtimeMs: stat.mtimeMs,
    size: stat.size,
  }
}

/**
 * Renames a file over another, retrying while a sync client holds the target
 * open for upload.
 *
 * @throws The last rename error once every attempt is refused.
 */
function renameWithRetry(from: string, to: string): void
{
  for (let attempt = 1; ; attempt++)
  {
    try
    {
      fs.renameSync(from, to)
      return
    }
    catch (err)
    {
      if (attempt >= RENAME_ATTEMPTS) throw err
      sleep(RENAME_WAIT_MS)
    }
  }
}

/**
 * Writes the data file through a temporary file and a rename, so a sync
 * client never uploads half a file. When the rename is refused throughout,
 * the file is written in place.
 */
function writeSnapshot(dir: string, data: SharedData): Snapshot
{
  if (!isFolder(dir)) throw new Error(`The shared data folder cannot be reached: ${dir}`)
  const file = fileIn(dir)
  const savedAt = new Date().toISOString()
  const savedBy = os.hostname()
  const body = JSON.stringify({ version: 1, savedAt, savedBy, data }, null, 2)
  const tmp = path.join(dir, `.${SHARED_FILE}.${process.pid}.tmp`)
  fs.writeFileSync(tmp, body, 'utf8')
  try
  {
    renameWithRetry(tmp, file)
  }
  catch
  {
    try
    {
      fs.writeFileSync(file, body, 'utf8')
    }
    finally
    {
      fs.rmSync(tmp, { force: true })
    }
  }
  const stat = fs.statSync(file)
  return { data, savedAt, savedBy, mtimeMs: stat.mtimeMs, size: stat.size }
}

function stateOf(dir: string): FolderState
{
  let state = folders.get(dir)
  if (!state)
  {
    state = { checkedAt: 0 }
    folders.set(dir, state)
  }
  return state
}

/**
 * The library data several computers share through one folder: one JSON file
 * read fresh from disk, so a change another computer synced in shows up on
 * the next read, and rewritten whole on every change.
 */
export const SharedDataStore = {
  /**
   * Reads the shared data. A folder that cannot be reached, or a file caught
   * mid-sync, answers with the last good read.
   *
   * @param dir - The shared folder.
   * @returns The data (empty for a folder with no file yet), or null when
   *   nothing has been read from the folder this session.
   */
  read(dir: string): SharedData | null
  {
    const state = stateOf(dir)
    const now = Date.now()
    const wait = state.error ? OFFLINE_BACKOFF_MS : FRESH_MS
    if (now - state.checkedAt < wait) return state.error && !state.snapshot ? null : (state.snapshot?.data ?? {})
    state.checkedAt = now
    try
    {
      const snapshot = readSnapshot(dir, state.snapshot)
      state.snapshot = snapshot ?? undefined
      state.error = undefined
      return snapshot?.data ?? {}
    }
    catch (err)
    {
      state.error = err instanceof Error ? err.message : String(err)
      return state.snapshot?.data ?? null
    }
  },

  /**
   * Saves changed keys, on top of the file as it is on disk now.
   *
   * @param dir - The shared folder.
   * @param patch - The keys to replace.
   * @throws When the folder cannot be reached, or its file cannot be read and
   *   there is no earlier read to build on.
   */
  write(dir: string, patch: SharedData): void
  {
    const state = stateOf(dir)
    let base: SharedData
    try
    {
      base = readSnapshot(dir, state.snapshot)?.data ?? {}
    }
    catch (err)
    {
      if (!state.snapshot || !isFolder(dir)) throw err
      base = state.snapshot.data
    }
    state.snapshot = writeSnapshot(dir, { ...base, ...patch })
    state.checkedAt = Date.now()
    state.error = undefined
  },

  /**
   * Starts sharing through a folder: this computer's data is merged into
   * whatever the folder already holds and written back.
   *
   * @param dir - The folder.
   * @param local - This computer's current data.
   * @returns Whether the folder already held data.
   * @throws When the folder cannot be reached or holds a file that cannot be read.
   */
  join(dir: string, local: SharedData): { merged: boolean }
  {
    if (!isFolder(dir)) throw new Error('That folder does not exist or cannot be reached')
    const existing = readSnapshot(dir)
    const state = stateOf(dir)
    state.snapshot = writeSnapshot(dir, existing ? mergeSharedData(existing.data, local) : mergeSharedData({}, local))
    state.checkedAt = Date.now()
    state.error = undefined
    return { merged: !!existing }
  },

  /**
   * Reads the folder's data for leaving it, skipping the freshness window.
   *
   * @param dir - The shared folder.
   * @returns The data, or null when the folder cannot be reached or read.
   */
  readNow(dir: string): SharedData | null
  {
    try
    {
      return readSnapshot(dir)?.data ?? {}
    }
    catch
    {
      return null
    }
  },

  /**
   * Describes a shared folder for Settings, checking the disk now.
   *
   * @param dir - The shared folder, or undefined when none is set.
   * @returns Its status.
   */
  status(dir: string | undefined): SharedDataStatus
  {
    if (!dir) return { available: false }
    const file = fileIn(dir)
    const state = stateOf(dir)
    state.checkedAt = Date.now()
    try
    {
      const snapshot = readSnapshot(dir, state.snapshot)
      state.snapshot = snapshot ?? undefined
      state.error = undefined
      return { dir, file, available: true, savedAt: snapshot?.savedAt, savedBy: snapshot?.savedBy }
    }
    catch (err)
    {
      state.error = err instanceof Error ? err.message : String(err)
      return { dir, file, available: false, savedAt: state.snapshot?.savedAt, savedBy: state.snapshot?.savedBy, error: state.error }
    }
  },

  /** Forgets every read, for tests and for leaving a folder. */
  reset(): void
  {
    folders.clear()
  },
}
