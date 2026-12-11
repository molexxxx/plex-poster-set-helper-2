import { describe, it, expect } from 'vitest'
import type { AppliedRecord, ScheduledJob } from '../../electron/ipc/types'
import { moveMediuxAddresses } from '../../electron/services/mediuxMigration'
import { appliedUrlIndex, appliedUrlKey } from '../../electron/services/schedule/appliedArt'
import { creatorOfUrl, mediuxSetId, scheduleCoverage, setRefOfUrl } from '../../electron/services/schedule/coverage'
import { normalizeJob, urlKey } from '../../electron/services/schedule/jobs'

const ID = '1e7ddb37-b9df-47c4-93d2-a4bb07ee4261'

function job(urls: string[]): ScheduledJob
{
  return { id: 'j1', name: 'Job', urls, cronExpr: '0 3 * * *', enabled: true }
}

function record(partial: Partial<AppliedRecord>): AppliedRecord
{
  return { itemKey: '1', title: 'Show', type: 'show', source: 'mediux', appliedAt: '2026-12-01T00:00:00.000Z', ...partial }
}

describe('moveMediuxAddresses', () =>
{
  it('moves job and linked-set links to mediux.io, folding duplicates', () =>
  {
    const moved = moveMediuxAddresses({
      scheduledJobs: [
        job(['https://mediux.pro/sets/12', 'https://mediux.io/sets/12', 'https://mediux.pro/user/Alice/sets', 'https://theposterdb.com/set/9']),
        job(['https://theposterdb.com/set/1']),
      ],
      linkedSets: { '100': ['https://mediux.pro/boxsets/7'], '200': ['https://theposterdb.com/set/3'] },
    })

    expect(moved?.scheduledJobs?.[0].urls).toEqual(['https://mediux.io/sets/12', 'https://mediux.io/users/alice', 'https://theposterdb.com/set/9'])
    expect(moved?.scheduledJobs?.[1].urls).toEqual(['https://theposterdb.com/set/1'])
    expect(moved?.linkedSets).toEqual({ '100': ['https://mediux.io/boxsets/7'], '200': ['https://theposterdb.com/set/3'] })
  })

  it('moves applied-art thumbnails to the image host and leaves the recorded poster URLs alone', () =>
  {
    const old = `https://api.mediux.pro/assets/${ID}`
    const moved = moveMediuxAddresses({
      appliedPosters: [
        record({ thumb: `${old}?width=300&quality=80&format=webp`, posterUrls: [old] }),
        record({ itemKey: '2', source: 'posterdb', thumb: 'https://theposterdb.com/api/assets/1/view' }),
      ],
    })

    expect(moved?.appliedPosters?.[0]).toMatchObject({ thumb: `https://img.mediux.io/assets/w300/${ID}.avif`, posterUrls: [old] })
    expect(moved?.appliedPosters?.[1].thumb).toBe('https://theposterdb.com/api/assets/1/view')
  })

  it('changes nothing when no former address is saved', () =>
  {
    expect(moveMediuxAddresses({
      scheduledJobs: [job(['https://mediux.io/sets/12'])],
      linkedSets: { '1': ['https://mediux.io/sets/3'] },
      appliedPosters: [record({ thumb: `https://img.mediux.io/assets/w300/${ID}.avif` })],
    })).toBeNull()
    expect(moveMediuxAddresses({})).toBeNull()
  })
})

describe('applied art across the move', () =>
{
  it('treats a poster recorded from api.mediux.pro as the same file at img.mediux.io', () =>
  {
    const oldUrl = `https://api.mediux.pro/assets/${ID}`
    const newUrl = `https://img.mediux.io/assets/original/${ID}.png`

    expect(appliedUrlKey(oldUrl)).toBe(appliedUrlKey(newUrl))
    expect(appliedUrlKey('https://theposterdb.com/api/assets/5')).toBe('https://theposterdb.com/api/assets/5')
    expect(appliedUrlIndex([record({ posterUrls: [oldUrl] })]).get('1')?.has(appliedUrlKey(newUrl))).toBe(true)
  })

  it('reads sets and creators from links at either address', () =>
  {
    expect(mediuxSetId('https://mediux.pro/sets/12')).toBe('12')
    expect(mediuxSetId('https://mediux.io/show-set/12')).toBe('12')
    expect(setRefOfUrl('https://mediux.io/sets/12')).toEqual({ source: 'mediux', id: '12' })
    expect(creatorOfUrl('https://mediux.pro/user/Alice/sets')).toBe('alice')
    expect(creatorOfUrl('https://mediux.io/users/alice')).toBe('alice')
    expect(creatorOfUrl('https://mediux.io/sets/12')).toBeNull()

    const coverage = scheduleCoverage([job(['https://mediux.pro/sets/12', 'https://mediux.pro/user/Alice/sets'])])
    expect(coverage.sets.has('mediux:12')).toBe(true)
    expect(coverage.creators.has('alice')).toBe(true)
  })

  it('saves a job link at mediux.io and compares it equal to the former address', () =>
  {
    const saved = normalizeJob(job(['https://mediux.pro/sets/12', 'https://theposterdb.com/set/4']), undefined, { makeId: () => 'x' })

    expect(saved.urls).toEqual(['https://mediux.io/sets/12', 'https://theposterdb.com/set/4'])
    expect(urlKey('https://mediux.pro/sets/12')).toBe(urlKey('https://mediux.io/sets/12'))
  })
})
