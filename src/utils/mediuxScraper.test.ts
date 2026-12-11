import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { ApiSetTree } from '../../electron/scrapers/mediux/apiTypes'

vi.mock('../../electron/services/config', () => ({
  ConfigService: { get: () => ({ mediuxFilters: ['poster', 'backdrop', 'title_card'] }) },
}))
vi.mock('../../electron/services/logger', () => ({
  Logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), success: vi.fn(), session: vi.fn(), scrape: vi.fn(), debug: vi.fn() },
}))
vi.mock('../../electron/scrapers/mediux/mediuxApi', () => ({ mediuxGet: vi.fn() }))

const { mediuxGet } = await import('../../electron/scrapers/mediux/mediuxApi')
const { MediuxScraper } = await import('../../electron/scrapers/mediux/mediuxScraper')

/** API paths and what each answers; an Error is thrown, a missing path answers null. */
let routes: Record<string, unknown>

beforeEach(() =>
{
  routes = {}
  vi.mocked(mediuxGet).mockReset()
  vi.mocked(mediuxGet).mockImplementation((async (path: string) =>
  {
    const value = routes[path]
    if (value instanceof Error) throw value
    return value === undefined ? null : { data: value }
  }) as typeof mediuxGet)
})

const asked = () => vi.mocked(mediuxGet).mock.calls.map(c => c[0])
const img = (n: number) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, extension: 'jpg' })
const by = (username: string) => ({ id: `id-${username}`, username })

function listed(id: number, username: string, updatedAt = '2026-01-01T00:00:00.000Z', downloadCount = 0)
{
  return { id, title: `Set #${id}`, creator: by(username), downloadCount, updatedAt }
}

function showTree(id: number, username: string, downloadCount = 0): ApiSetTree
{
  return {
    kind: 'showSet', id, title: `Set #${id}`, creator: by(username), downloadCount, updatedAt: '2000-01-01T00:00:00.000Z',
    show: { id: 1396, title: 'Breaking Bad', year: 2008, poster: img(id), backdrop: null, seasons: [{ id: 1, seasonNumber: 1, poster: null, episodes: [{ id: 2, episodeNumber: 1, titlecard: img(id + 1000) }] }] },
  }
}

function movieTree(id: number, username?: string): ApiSetTree
{
  return {
    kind: 'movieSet', id, title: `Set #${id}`, ...(username ? { creator: by(username) } : {}), downloadCount: 1,
    movie: { id: 603, title: 'The Matrix', year: 1999, poster: img(id), backdrop: img(id + 1000) },
  }
}

function collectionTree(id: number, username: string, memberWithArt: number): ApiSetTree
{
  return {
    kind: 'collectionSet', id, title: `Set #${id}`, creator: by(username), downloadCount: 1,
    collection: { id: 2344, title: 'The Matrix Collection', year: 1999, poster: img(id), movies: [{ id: memberWithArt, title: 'Member', year: 2000, poster: img(id + 1) }] },
  }
}

function catalog(user: string, kinds: Record<'show' | 'movie', unknown[][]>)
{
  routes[`/users/${user}/sets`] = [
    { kind: 'showSet', path: `/users/${user}/sets/show-sets/pages/1`, totalItems: 1, totalPages: kinds.show.length },
    { kind: 'movieSet', path: `/users/${user}/sets/movie-sets/pages/1`, totalItems: 1, totalPages: kinds.movie.length },
    { kind: 'gameSet', path: `/users/${user}/sets/game-sets/pages/1`, totalItems: 4, totalPages: 1 },
  ]
  kinds.show.forEach((page, i) => { routes[`/users/${user}/sets/show-sets/pages/${i + 1}`] = page })
  kinds.movie.forEach((page, i) => { routes[`/users/${user}/sets/movie-sets/pages/${i + 1}`] = page })
}

describe('MediuxScraper title browsing', () =>
{
  it("lists a show's sets with their artwork, ranked by downloads, with each creator's avatar", async () =>
  {
    routes['/shows/1396/sets'] = [listed(1, 'alice'), listed(2, 'bob'), listed(3, 'carol')]
    routes['/show-set/1'] = showTree(1, 'alice', 5)
    routes['/show-set/2'] = showTree(2, 'bob', 50)
    routes['/users/alice'] = { username: 'alice', avatar: img(99) }
    routes['/users/bob'] = { username: 'bob', avatar: null }

    const sets = await new MediuxScraper().browseSets('1396', 'show')

    expect(sets.map(s => [s.id, s.downloads, s.popularityRank])).toEqual([['1', 5, 1], ['2', 50, 0]])
    expect(sets[0].uploaderAvatar).toBe(`https://img.mediux.io/users/w92/${img(99).id}.avif`)
    expect(sets[1].uploaderAvatar).toBeUndefined()
    expect(sets[0]).toMatchObject({ setName: 'Breaking Bad (2008)', posterCount: 1, titleCardCount: 1, mediaType: 'show' })
  })

  it('adds the collection sets that hold art for a movie', async () =>
  {
    routes['/movies/603/sets'] = [listed(10, 'alice')]
    routes['/movie-set/10'] = movieTree(10, 'alice')
    routes['/movies/603'] = { id: 603, title: 'The Matrix', collection: { id: 2344, title: 'The Matrix Collection' } }
    routes['/collections/2344/sets'] = [listed(20, 'bob'), listed(21, 'carol')]
    routes['/collection-set/20'] = collectionTree(20, 'bob', 603)
    routes['/collection-set/21'] = collectionTree(21, 'carol', 604)

    const sets = await new MediuxScraper().browseSets('603', 'movie')

    expect(sets.map(s => s.id)).toEqual(['10', '20'])
  })

  it("finds a Plex collection's sets by its TMDB id, or through a member movie whose collection has the same name", async () =>
  {
    routes['/collections/2344/sets'] = [listed(20, 'bob')]
    routes['/collection-set/20'] = collectionTree(20, 'bob', 603)
    routes['/movies/603'] = { id: 603, title: 'The Matrix', collection: { id: 2344, title: 'The Matrix Collection' } }
    const scraper = new MediuxScraper()

    expect((await scraper.browseCollectionSets('The Matrix Collection', '2344', [])).map(s => s.id)).toEqual(['20'])
    expect((await scraper.browseCollectionSets('The Matrix', undefined, ['603'])).map(s => s.id)).toEqual(['20'])

    vi.mocked(mediuxGet).mockClear()
    expect(await scraper.browseCollectionSets('My Favorites', undefined, ['603'])).toEqual([])
    expect(asked()).toEqual(['/movies/603'])
  })
})

describe('MediuxScraper links', () =>
{
  it('reads a set link at the former address, finding its kind once', async () =>
  {
    routes['/movie-set/28860'] = movieTree(28860, 'alice')
    const scraper = new MediuxScraper()

    const posters = await scraper.scrape('https://mediux.pro/sets/28860', ['poster'])
    expect(posters.map(p => [p.title, p.year, p.tmdbId, p.season])).toEqual([['The Matrix', 1999, '603', undefined]])
    expect(asked()).toEqual(['/show-set/28860', '/movie-set/28860'])

    vi.mocked(mediuxGet).mockClear()
    await scraper.scrape('https://mediux.io/sets/28860', ['poster'])
    expect(asked()).toEqual(['/movie-set/28860'])
  })

  it("gives a boxset's member sets under the boxset's creator", async () =>
  {
    routes['/boxsets/7'] = { id: 7, title: 'Box', creator: by('dave'), sets: [movieTree(30), { kind: 'gameSet', id: 5 }] }

    const sets = await new MediuxScraper().linkSets('https://mediux.io/boxsets/7')

    expect(sets.map(s => [s.id, s.uploader])).toEqual([['30', 'dave']])
  })

  it("reads a creator link as the creator's most recently updated sets", async () =>
  {
    catalog('alice', { show: [[listed(1, 'alice', '2026-01-01T00:00:00.000Z')]], movie: [[listed(2, 'alice', '2026-02-01T00:00:00.000Z')]] })
    routes['/show-set/1'] = showTree(1, 'alice')
    routes['/movie-set/2'] = movieTree(2, 'alice')

    const posters = await new MediuxScraper().scrape('https://mediux.pro/user/Alice/sets', ['poster'])

    expect(posters.map(p => p.title)).toEqual(['The Matrix', 'Breaking Bad'])
  })

  it('refuses a creator page as a linked set, and never reads a crafted link', async () =>
  {
    const scraper = new MediuxScraper()

    await expect(scraper.linkSets('https://mediux.pro/user/alice/sets')).rejects.toThrow('A creator page')
    await expect(scraper.scrape('http://10.0.0.5/?mediux.io/sets/1')).rejects.toThrow('Not a MediUX')
    await expect(scraper.linkSets('https://mediux.io.evil.example/sets/1')).rejects.toThrow('Not a MediUX')
    expect(mediuxGet).not.toHaveBeenCalled()
  })

  it('says when a linked set does not exist', async () =>
  {
    await expect(new MediuxScraper().linkSets('https://mediux.io/sets/5')).rejects.toThrow('No set data found')
  })
})

describe('MediuxScraper creator catalogs', () =>
{
  function aliceCatalog()
  {
    catalog('alice', {
      show: [[listed(1, 'alice', 'L1'), listed(2, 'alice', 'L2')], [listed(4, 'alice', 'L4'), listed(2, 'alice', 'L2')]],
      movie: [[listed(3, 'alice', 'L3')]],
    })
    routes['/show-set/1'] = showTree(1, 'alice')
    routes['/show-set/2'] = showTree(2, 'alice')
    routes['/movie-set/3'] = movieTree(3, 'alice')
    routes['/show-set/4'] = showTree(4, 'alice')
  }

  it('reads every page, one of each kind in turn, and streams each page as it lands', async () =>
  {
    aliceCatalog()
    const onBatch = vi.fn()

    const result = await new MediuxScraper().browseAllUserSets('Alice', { onBatch })

    expect(result.sets.map(s => [s.id, s.title, s.dateUpdated])).toEqual([['1', 'Breaking Bad', 'L1'], ['2', 'Breaking Bad', 'L2'], ['3', 'The Matrix', 'L3'], ['4', 'Breaking Bad', 'L4']])
    expect(result.capped).toBe(false)
    expect(asked().filter(p => p.includes('/pages/'))).toEqual([
      '/users/alice/sets/show-sets/pages/1', '/users/alice/sets/movie-sets/pages/1', '/users/alice/sets/show-sets/pages/2',
    ])
    expect(onBatch.mock.calls.map(c => [c[0].length, c[1].page, c[1].done])).toEqual([[2, 1, false], [1, 2, false], [1, 3, false], [0, 3, true]])
  })

  it('rejects when a set cannot be read, without calling the catalog finished', async () =>
  {
    aliceCatalog()
    routes['/show-set/2'] = new Error('MediUX answered HTTP 500')
    const onBatch = vi.fn()

    await expect(new MediuxScraper().browseAllUserSets('alice', { onBatch })).rejects.toThrow('HTTP 500')
    expect(onBatch).not.toHaveBeenCalledWith([], expect.objectContaining({ done: true }))
  })

  it('resumes from a page without reading the sets it already has', async () =>
  {
    aliceCatalog()

    const result = await new MediuxScraper().browseAllUserSets('alice', { startPage: 2, seen: new Set(['1', '2', '3']) })

    expect(result.sets.map(s => s.id)).toEqual(['4'])
    expect(asked()).not.toContain('/users/alice/sets/show-sets/pages/1')
    expect(asked().filter(p => /-set\//.test(p))).toEqual(['/show-set/4'])
  })

  it('stops at the page cap and says so', async () =>
  {
    aliceCatalog()

    const result = await new MediuxScraper().browseAllUserSets('alice', { maxPages: 1 })

    expect(result.sets.map(s => s.id)).toEqual(['1', '2'])
    expect(result.capped).toBe(true)
  })

  it('stops when its signal is aborted', async () =>
  {
    aliceCatalog()
    const signal = { aborted: false }

    const result = await new MediuxScraper().browseAllUserSets('alice', { signal, onBatch: () => { signal.aborted = true } })

    expect(result.sets.map(s => s.id)).toEqual(['1', '2'])
    expect(result.capped).toBe(false)
  })

  it('names a creator MediUX does not know', async () =>
  {
    await expect(new MediuxScraper().browseAllUserSets('nobody')).rejects.toThrow('MediUX has no creator named @nobody')
  })

  it('checks for changes by listing each kind only until a page holds nothing new, reading just the changed sets', async () =>
  {
    catalog('alice', {
      show: [[listed(5, 'alice', '2026-03-01T00:00:00.000Z'), listed(1, 'alice', '2026-02-01T00:00:00.000Z')], [listed(2, 'alice', 'd2')], [listed(6, 'alice', 'd6')]],
      movie: [[listed(3, 'alice', 'd3')]],
    })
    routes['/show-set/5'] = showTree(5, 'alice')
    routes['/show-set/1'] = showTree(1, 'alice')
    const known = new Map([['1', 'd1'], ['2', 'd2'], ['3', 'd3']])

    const changed = await new MediuxScraper().changedUserSets('alice', known)

    expect(changed.map(s => [s.id, s.dateUpdated])).toEqual([['5', '2026-03-01T00:00:00.000Z'], ['1', '2026-02-01T00:00:00.000Z']])
    expect(asked().filter(p => p.includes('/pages/'))).toEqual([
      '/users/alice/sets/show-sets/pages/1', '/users/alice/sets/show-sets/pages/2', '/users/alice/sets/movie-sets/pages/1',
    ])
    expect(asked().filter(p => /-set\//.test(p)).sort()).toEqual(['/show-set/1', '/show-set/5'])
  })
})
