import { describe, it, expect } from 'vitest'
import type { ApiSetTree } from '../../electron/scrapers/mediux/apiTypes'
import type { PosterSetSummary } from '../../electron/ipc/types'
import { setPosters } from '../../electron/scrapers/mediux/setPosters'
import { creatorSet, normalizeCollectionName, rankByDownloads, setDisplayName, setSummary } from '../../electron/scrapers/mediux/setSummaries'

const ALL = new Set(['poster', 'backdrop', 'title_card'])
const img = (n: number, extension = 'jpg') => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, extension })
const creator = { id: 'c1', username: 'Alice' }

type Tree<K extends ApiSetTree['kind']> = Extract<ApiSetTree, { kind: K }>

const showSet: Tree<'showSet'> = {
  kind: 'showSet', id: 17295, title: 'Set #17295', creator, downloadCount: 35785, updatedAt: '2024-04-01T01:26:38.000Z',
  show: {
    id: 46952, title: 'The Blacklist', year: 2013, poster: img(1), backdrop: img(2),
    seasons: [
      { id: 55083, seasonNumber: 0, poster: img(3), episodes: [] },
      { id: 55082, seasonNumber: 1, poster: null, episodes: [
        { id: 914358, episodeNumber: 1, titlecard: img(4) },
        { id: 914359, episodeNumber: 2, titlecard: null },
      ] },
    ],
  },
}

const movieSet: Tree<'movieSet'> = {
  kind: 'movieSet', id: 28860, title: 'Set #28860', creator, downloadCount: 30, updatedAt: '2024-12-05T14:21:49.000Z',
  movie: { id: 603, title: 'The Matrix', year: 1999, poster: img(5, 'png'), backdrop: img(6) },
}

const collectionSet: Tree<'collectionSet'> = {
  kind: 'collectionSet', id: 53526, title: 'Clean Version Set', creator, updatedAt: '2026-06-17T08:12:48.000Z',
  collection: {
    id: 2344, title: 'The Matrix Collection', year: 1999, poster: img(7), backdrop: null,
    movies: [
      { id: 603, title: 'The Matrix', year: 1999, poster: img(8), backdrop: img(9) },
      { id: 604, title: 'The Matrix Reloaded', year: 2003, poster: null, backdrop: null },
    ],
  },
}

describe('setPosters', () =>
{
  it('lists a show set as the show poster and backdrop, season posters, and title cards', () =>
  {
    const posters = setPosters(showSet, ALL)

    expect(posters.map(p => [p.season, p.episode])).toEqual([[undefined, undefined], ['Backdrop', undefined], [0, undefined], [1, 1]])
    expect(posters.every(p => p.title === 'The Blacklist' && p.year === 2013 && p.tmdbId === '46952' && p.source === 'mediux')).toBe(true)
    expect(posters[0].url).toBe(`https://img.mediux.io/assets/original/${img(1).id}.jpg`)
    expect(posters[0].thumbUrl).toBe(`https://img.mediux.io/assets/w300/${img(1).id}.avif`)
  })

  it('keeps only the artwork types asked for', () =>
  {
    expect(setPosters(showSet, new Set(['title_card'])).map(p => p.episode)).toEqual([1])
    expect(setPosters(showSet, new Set(['backdrop'])).map(p => p.season)).toEqual(['Backdrop'])
    expect(setPosters(movieSet, new Set())).toEqual([])
  })

  it('lists a movie set with its TMDB id and the file extension MediUX reports', () =>
  {
    const posters = setPosters(movieSet, ALL)

    expect(posters.map(p => [p.title, p.year, p.tmdbId, p.season])).toEqual([['The Matrix', 1999, '603', undefined], ['The Matrix', 1999, '603', 'Backdrop']])
    expect(posters[0].url.endsWith('.png')).toBe(true)
  })

  it('marks collection art and routes member art to each movie by TMDB id', () =>
  {
    const posters = setPosters(collectionSet, ALL)

    expect(posters.map(p => ({ title: p.title, year: p.year, season: p.season, c: p.isCollection, m: p.isCollectionMember, id: p.tmdbId }))).toEqual([
      { title: 'The Matrix Collection', year: undefined, season: undefined, c: true, m: undefined, id: undefined },
      { title: 'The Matrix', year: 1999, season: undefined, c: undefined, m: true, id: '603' },
      { title: 'The Matrix', year: 1999, season: 'Backdrop', c: undefined, m: true, id: '603' },
    ])
  })

  it('skips an image whose id is malformed', () =>
  {
    const broken: ApiSetTree = { ...movieSet, movie: { ...movieSet.movie, poster: { id: '../x', extension: 'jpg' }, backdrop: null } }
    expect(setPosters(broken, ALL)).toEqual([])
  })
})

describe('setSummary', () =>
{
  it('counts the artwork and takes the first poster as the preview', () =>
  {
    const summary = setSummary(showSet, undefined, 'https://img.mediux.io/users/w92/a.avif')

    expect(summary).toMatchObject({
      id: '17295', source: 'mediux', uploader: 'Alice', uploaderAvatar: 'https://img.mediux.io/users/w92/a.avif',
      setUrl: 'https://mediux.io/sets/17295', posterCount: 2, backdropCount: 1, titleCardCount: 1,
      previewUrl: `https://img.mediux.io/assets/w300/${img(1).id}.avif`, mediaType: 'show', downloads: 35785,
    })
    expect(summary.posters).toHaveLength(4)
  })

  it('names an unnamed set after its title, and keeps a name its creator gave', () =>
  {
    expect(setDisplayName(showSet)).toBe('The Blacklist (2013)')
    expect(setDisplayName(collectionSet)).toBe('Clean Version Set')
    expect(setDisplayName({ ...collectionSet, title: 'Set #53526' })).toBe('The Matrix Collection')
  })

  it("takes the boxset's creator for a member set that names none", () =>
  {
    const member = { ...movieSet, creator: undefined }
    expect(setSummary(member, { id: 'c2', username: 'Bob' }).uploader).toBe('Bob')
    expect(setSummary(member).uploader).toBe('Unknown')
  })

  it('treats a collection set as movie art and leaves downloads out when MediUX gives none', () =>
  {
    const summary = setSummary(collectionSet)
    expect(summary.mediaType).toBe('movie')
    expect(summary.downloads).toBeUndefined()
    expect(summary.previewUrl).toBe(`https://img.mediux.io/assets/w300/${img(7).id}.avif`)
  })
})

describe('creatorSet', () =>
{
  it('carries the title, year, TMDB id, and update time a catalog entry is matched by', () =>
  {
    expect(creatorSet(showSet)).toMatchObject({ title: 'The Blacklist', year: 2013, tmdbId: '46952', dateUpdated: '2024-04-01T01:26:38.000Z' })
  })

  it('gives a collection set no TMDB id, so it is applied through its collection and member movies', () =>
  {
    const entry = creatorSet(collectionSet)
    expect(entry.title).toBe('The Matrix Collection')
    expect(entry.tmdbId).toBeUndefined()
    expect(entry.posters.some(p => p.isCollection)).toBe(true)
  })
})

describe('rankByDownloads', () =>
{
  const summary = (uploader: string, downloads?: number) => ({ uploader, downloads } as PosterSetSummary)

  it('ranks by downloads, list order breaking ties, without reordering the list', () =>
  {
    const out = rankByDownloads([summary('alice', 3), summary('bob', 12), summary('carol', 3), summary('dave')])
    expect(out.map(s => s.uploader)).toEqual(['alice', 'bob', 'carol', 'dave'])
    expect(out.map(s => s.popularityRank)).toEqual([1, 0, 2, 3])
  })
})

describe('normalizeCollectionName', () =>
{
  it('drops a trailing "collection" word only when it stands alone', () =>
  {
    expect(normalizeCollectionName('The Matrix Collection')).toBe('the matrix')
    expect(normalizeCollectionName('Recollection')).toBe('recollection')
  })
})
