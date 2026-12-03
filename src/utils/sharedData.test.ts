import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { AppliedRecord } from '../../electron/ipc/types'

const local = vi.hoisted(() =>
{
  const os = require('os') as typeof import('os')
  const path = require('path') as typeof import('path')
  const fs = require('fs') as typeof import('fs')
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pps-shared-local-'))
})

vi.mock('../../electron/runtime/paths', () => ({ getUserDataPath: () => local, getLogPath: () => local }))

const { ConfigService } = await import('../../electron/services/config')
const { SharedDataStore, SHARED_FILE, mergeSharedData } = await import('../../electron/services/sharedData')

const record = (itemKey: string, appliedAt: string, extra: Partial<AppliedRecord> = {}): AppliedRecord =>
  ({ itemKey, title: itemKey, type: 'movie', source: 'posterdb', setId: '1', appliedAt, ...extra })

let shared: string

function localConfig(): Record<string, unknown>
{
  return JSON.parse(fs.readFileSync(path.join(local, 'config.json'), 'utf8'))
}

function sharedFile(dir = shared): { data: Record<string, unknown>; savedBy?: string }
{
  return JSON.parse(fs.readFileSync(path.join(dir, SHARED_FILE), 'utf8'))
}

beforeEach(() =>
{
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-03T12:00:00Z'))
  fs.rmSync(path.join(local, 'config.json'), { force: true })
  shared = fs.mkdtempSync(path.join(os.tmpdir(), 'pps-shared-folder-'))
  SharedDataStore.reset()
})

afterEach(() =>
{
  vi.useRealTimers()
  fs.rmSync(shared, { recursive: true, force: true })
})

describe('mergeSharedData', () =>
{
  it('keeps everything both computers hold', () =>
  {
    const merged = mergeSharedData(
      {
        appliedPosters: [record('a', '2026-12-01T00:00:00Z', { posterUrls: ['u1'] })],
        linkedSets: { a: ['x'] },
        titleMappings: { Dune: 'Dune (folder)' },
        mediuxSubscriptions: ['alice'],
        hiddenCreators: [{ source: 'mediux', username: 'bob' }],
      },
      {
        appliedPosters: [record('a', '2026-12-02T00:00:00Z', { posterUrls: ['u2'] }), record('b', '2026-11-01T00:00:00Z')],
        linkedSets: { a: ['x', 'y'], b: ['z'] },
        titleMappings: { Dune: 'Dune (local)', Alien: 'Alien' },
        mediuxSubscriptions: ['alice', 'carol'],
        posterdbSubscriptions: ['dave'],
        hiddenCreators: [{ source: 'mediux', username: 'bob' }, { source: 'posterdb', username: 'bob' }],
      },
    )
    expect(merged.appliedPosters?.map(r => [r.itemKey, r.appliedAt, r.posterUrls])).toEqual([
      ['a', '2026-12-02T00:00:00Z', ['u1', 'u2']],
      ['b', '2026-11-01T00:00:00Z', []],
    ])
    expect(merged.linkedSets).toEqual({ a: ['x', 'y'], b: ['z'] })
    expect(merged.titleMappings).toEqual({ Dune: 'Dune (folder)', Alien: 'Alien' })
    expect(merged.mediuxSubscriptions).toEqual(['alice', 'carol'])
    expect(merged.posterdbSubscriptions).toEqual(['dave'])
    expect(merged.hiddenCreators).toHaveLength(2)
  })
})

describe('ConfigService with a shared data folder', () =>
{
  it('moves the library data into the folder and keeps settings on this computer', () =>
  {
    ConfigService.set({ maxWorkers: 2, linkedSets: { k1: ['https://theposterdb.com/set/1'] }, appliedPosters: [record('k1', '2026-12-01T00:00:00Z')] })

    const res = ConfigService.useSharedData(shared)
    expect(res).toMatchObject({ ok: true, merged: false, status: { dir: path.resolve(shared), available: true, savedBy: os.hostname() } })
    expect(sharedFile().data.linkedSets).toEqual({ k1: ['https://theposterdb.com/set/1'] })

    ConfigService.set({ maxWorkers: 6, linkedSets: { k2: ['https://mediux.pro/sets/2'] } })
    expect(sharedFile().data.linkedSets).toEqual({ k2: ['https://mediux.pro/sets/2'] })
    expect(sharedFile().data).not.toHaveProperty('maxWorkers')
    expect(localConfig().maxWorkers).toBe(6)
    // This computer's own copy is left as it was when sharing started.
    expect(localConfig().linkedSets).toEqual({ k1: ['https://theposterdb.com/set/1'] })

    const cfg = ConfigService.get()
    expect(cfg.linkedSets).toEqual({ k2: ['https://mediux.pro/sets/2'] })
    expect(cfg.appliedPosters?.map(r => r.itemKey)).toEqual(['k1'])
    expect(cfg.maxWorkers).toBe(6)
  })

  it('picks up what another computer saved once the read goes stale', () =>
  {
    ConfigService.useSharedData(shared)
    expect(ConfigService.get().titleMappings).toEqual({})

    const other = sharedFile()
    fs.writeFileSync(path.join(shared, SHARED_FILE), JSON.stringify({ ...other, savedBy: 'OTHER-PC', data: { ...other.data, titleMappings: { Dune: 'Dune Part One' } } }))
    expect(ConfigService.get().titleMappings).toEqual({})

    vi.setSystemTime(new Date('2026-12-03T12:00:02Z'))
    expect(ConfigService.get().titleMappings).toEqual({ Dune: 'Dune Part One' })
    expect(ConfigService.sharedData().savedBy).toBe('OTHER-PC')
  })

  it('saves one key on top of what the file holds now', () =>
  {
    ConfigService.useSharedData(shared)
    const other = sharedFile()
    fs.writeFileSync(path.join(shared, SHARED_FILE), JSON.stringify({ ...other, data: { ...other.data, mediuxSubscriptions: ['alice'] } }))

    ConfigService.set({ hiddenCreators: [{ source: 'mediux', username: 'bob' }] })

    expect(sharedFile().data).toMatchObject({ mediuxSubscriptions: ['alice'], hiddenCreators: [{ source: 'mediux', username: 'bob' }] })
  })

  it('merges with the data a folder already holds when a second computer joins', () =>
  {
    fs.writeFileSync(path.join(shared, SHARED_FILE), JSON.stringify({ version: 1, data: { appliedPosters: [record('a', '2026-12-01T00:00:00Z')] } }))
    ConfigService.set({ appliedPosters: [record('b', '2026-12-02T00:00:00Z')] })

    const res = ConfigService.useSharedData(shared)

    expect(res).toMatchObject({ ok: true, merged: true })
    expect(ConfigService.get().appliedPosters?.map(r => r.itemKey)).toEqual(['b', 'a'])
  })

  it('refuses a folder whose data file it cannot read, and leaves the file alone', () =>
  {
    fs.writeFileSync(path.join(shared, SHARED_FILE), '{ not json')

    const res = ConfigService.useSharedData(shared)

    expect(res.ok).toBe(false)
    expect(res.error).toMatch(/could not be read/)
    expect(fs.readFileSync(path.join(shared, SHARED_FILE), 'utf8')).toBe('{ not json')
    expect(ConfigService.sharedData().dir).toBeUndefined()
  })

  it('refuses a folder that does not exist', () =>
  {
    const res = ConfigService.useSharedData(path.join(shared, 'missing'))
    expect(res).toMatchObject({ ok: false, error: 'That folder does not exist or cannot be reached' })
    expect(ConfigService.useSharedData('  ')).toMatchObject({ ok: false, error: 'Choose a folder first' })
  })

  it('keeps reading the last good copy while the folder is away, and refuses to save', () =>
  {
    ConfigService.set({ titleMappings: { Alien: 'Alien' } })
    ConfigService.useSharedData(shared)
    fs.rmSync(shared, { recursive: true, force: true })
    vi.setSystemTime(new Date('2026-12-03T12:00:05Z'))

    expect(ConfigService.get().titleMappings).toEqual({ Alien: 'Alien' })
    expect(() => ConfigService.set({ titleMappings: {} })).toThrow(/cannot be reached/)
    expect(ConfigService.sharedData()).toMatchObject({ available: false, error: expect.stringMatching(/cannot be reached/) })
    // Settings still save locally while the folder is away.
    ConfigService.set({ maxWorkers: 3 })
    expect(localConfig().maxWorkers).toBe(3)
  })

  it('copies the shared data back when sharing stops', () =>
  {
    ConfigService.useSharedData(shared)
    ConfigService.set({ titleMappings: { Dune: 'Dune' } })

    const res = ConfigService.stopSharedData()

    expect(res).toMatchObject({ ok: true, status: { available: false } })
    expect(res.status.dir).toBeUndefined()
    expect(localConfig().titleMappings).toEqual({ Dune: 'Dune' })
    expect(localConfig()).not.toHaveProperty('sharedDataDir')
    ConfigService.set({ titleMappings: {} })
    expect(sharedFile().data.titleMappings).toEqual({ Dune: 'Dune' })
  })

  it('keeps this computer\'s copy when the folder is away as sharing stops', () =>
  {
    ConfigService.set({ titleMappings: { Alien: 'Alien' } })
    ConfigService.useSharedData(shared)
    fs.rmSync(shared, { recursive: true, force: true })

    const res = ConfigService.stopSharedData()

    expect(res.ok).toBe(true)
    expect(res.error).toMatch(/could not be read/)
    expect(ConfigService.get().titleMappings).toEqual({ Alien: 'Alien' })
  })
})
