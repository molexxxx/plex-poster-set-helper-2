import { describe, it, expect } from 'vitest'
import type { ScheduledJob } from '../../electron/ipc/types'
import {
  MEDIA_KINDS, describeMediaKinds, jobMediaKinds, mediaKindsHelp, mediaKindsOverride, parseMediaKinds, posterMediaKind,
} from '../../electron/services/schedule/mediaKinds'
import { normalizeJob, ScheduleValidationError } from '../../electron/services/schedule/jobs'
import { planQuickSync } from '../../electron/services/schedule/quickSync'
import { creatorSyncUrl } from '../../electron/services/schedule/coverage'

describe('media kind helpers', () =>
{
  it('reads kinds from untrusted input in display order', () =>
  {
    expect(parseMediaKinds(['collection', 'movie', 'junk', 'movie'])).toEqual(['movie', 'collection'])
    expect(parseMediaKinds('show')).toBeUndefined()
    expect(parseMediaKinds([])).toEqual([])
  })

  it('stores nothing when every kind is picked', () =>
  {
    expect(mediaKindsOverride(['show', 'movie', 'collection'])).toBeUndefined()
    expect(mediaKindsOverride(new Set(['show']))).toEqual(['show'])
    expect(mediaKindsOverride(['collection', 'movie'])).toEqual(['movie', 'collection'])
  })

  it('gives a job without kinds every kind', () =>
  {
    expect(jobMediaKinds({})).toBeNull()
    expect([...jobMediaKinds({ mediaTypes: ['movie'] })!]).toEqual(['movie'])
  })

  it('names kinds for a sentence', () =>
  {
    expect(describeMediaKinds(['show'])).toBe('TV shows')
    expect(describeMediaKinds(['collection', 'movie'])).toBe('movies and collections')
    expect(describeMediaKinds(MEDIA_KINDS)).toBe('movies, TV shows, and collections')
  })

  it('explains the choice under the toggles', () =>
  {
    expect(mediaKindsHelp(undefined)).toMatch(/^Every kind of title gets this job's art/)
    expect(mediaKindsHelp(['show'], 'sync')).toBe('Art for movies and collections is left alone, whatever this sync finds for them.')
  })
})

describe('posterMediaKind', () =>
{
  it('tells collection art, set kinds, and show-only art apart', () =>
  {
    expect(posterMediaKind({ isCollection: true }, 'movie')).toBe('collection')
    expect(posterMediaKind({}, 'movie')).toBe('movie')
    expect(posterMediaKind({ season: 'Backdrop' }, 'show')).toBe('show')
    expect(posterMediaKind({ season: 'Cover' })).toBe('show')
    expect(posterMediaKind({ season: 2 })).toBe('show')
    expect(posterMediaKind({ season: 1, episode: 3 })).toBe('show')
  })

  it('leaves a main poster or backdrop with no set kind for Plex to decide', () =>
  {
    expect(posterMediaKind({})).toBeUndefined()
    expect(posterMediaKind({ season: 'Backdrop' })).toBeUndefined()
  })
})

describe('normalizeJob kinds of title', () =>
{
  const base = { name: 'Shows from Alice', urls: ['https://mediux.pro/sets/1'], cronExpr: '0 3 * * *' }
  const makeId = () => 'id'

  it('keeps the kinds picked and drops unknown ones', () =>
  {
    expect(normalizeJob({ ...base, mediaTypes: ['show', 'junk'] }, undefined, { makeId }).mediaTypes).toEqual(['show'])
  })

  it('stores nothing for every kind or no list', () =>
  {
    expect(normalizeJob({ ...base, mediaTypes: ['collection', 'show', 'movie'] }, undefined, { makeId }).mediaTypes).toBeUndefined()
    expect(normalizeJob(base, undefined, { makeId }).mediaTypes).toBeUndefined()
  })

  it('rejects a job that picks no kind at all', () =>
  {
    expect(() => normalizeJob({ ...base, mediaTypes: ['junk'] }, undefined, { makeId })).toThrow(ScheduleValidationError)
  })
})

describe('planQuickSync kinds of title', () =>
{
  const wide: ScheduledJob = {
    id: 'job-1', name: 'Sync @Alice', urls: [creatorSyncUrl('Alice')], cronExpr: '0 3 * * 0', enabled: true, creator: 'Alice',
  }
  const request = { urls: [creatorSyncUrl('Alice')], name: 'Sync @Alice', cronExpr: '0 3 * * 0', creator: 'Alice', groupByCreator: true }

  it('updates an existing sync when the dialog limits it to some kinds', () =>
  {
    const plan = planQuickSync([wide], { ...request, overrides: { cronExpr: '0 3 * * 0', mediaTypes: ['show'] } }, () => 'new')
    expect(plan.kind).toBe('update')
    expect(plan.job.mediaTypes).toEqual(['show'])
  })

  it('leaves an unchanged sync alone and clears the limit when every kind is picked again', () =>
  {
    const limited = { ...wide, mediaTypes: ['show' as const] }
    expect(planQuickSync([limited], { ...request, overrides: { cronExpr: '0 3 * * 0', mediaTypes: ['show'] } }, () => 'new').kind).toBe('exists')
    const cleared = planQuickSync([limited], { ...request, overrides: { cronExpr: '0 3 * * 0', mediaTypes: undefined } }, () => 'new')
    expect(cleared.kind).toBe('update')
    expect('mediaTypes' in cleared.job).toBe(false)
  })
})
