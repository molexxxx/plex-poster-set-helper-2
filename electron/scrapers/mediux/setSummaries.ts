import type { MediuxUserSet, PosterSetSummary } from '../../ipc/types'
import { posterKind } from '../../services/schedule/artworkTypes'
import type { ApiCreatorRef, ApiSetTree } from './apiTypes'
import { mediuxSetUrl } from './mediuxSite'
import { setPosters } from './setPosters'

/** Every artwork type; a summary lists a set's whole contents and the UI picks what to apply. */
const ALL_TYPES: ReadonlySet<string> = new Set(['poster', 'backdrop', 'title_card'])

/**
 * Lowercases a name and strips a trailing " collection" word in linear time.
 * Avoids the `/\s+collection$/` form, whose `\s+` backtracks quadratically on a
 * long whitespace-only input.
 *
 * @param s - Collection name to normalize.
 * @returns The lowercased name without a trailing whitespace + "collection".
 */
export function normalizeCollectionName(s: string): string
{
  const lower = s.toLowerCase().trim()
  if (!lower.endsWith('collection')) return lower
  const head = lower.slice(0, lower.length - 'collection'.length)
  return /\s$/.test(head) ? head.trimEnd() : lower
}

/** The show, movie, or collection a set holds artwork for. */
export interface SetSubject
{
  title: string
  year?: number
  /** TMDB id of the show or movie; a collection set has none. */
  tmdbId?: string
  mediaType: 'movie' | 'show'
}

/**
 * Names the title a set is for.
 *
 * @param set - The set.
 * @returns Its show, movie, or collection, with the library type its art applies to.
 */
export function setSubject(set: ApiSetTree): SetSubject
{
  if (set.kind === 'showSet') return { title: set.show.title, year: set.show.year ?? undefined, tmdbId: String(set.show.id), mediaType: 'show' }
  if (set.kind === 'movieSet') return { title: set.movie.title, year: set.movie.year ?? undefined, tmdbId: String(set.movie.id), mediaType: 'movie' }
  return { title: set.collection.title, mediaType: 'movie' }
}

/**
 * Picks the name a set is shown under. A set its creator never named carries
 * the placeholder "Set #<id>", which says less than the title it is for.
 *
 * @param set - The set.
 * @returns The creator's name for the set, or its title and year.
 */
export function setDisplayName(set: ApiSetTree): string
{
  const given = set.title?.trim()
  if (given && !/^Set #\d+$/i.test(given)) return given
  const subject = setSubject(set)
  return subject.year ? `${subject.title} (${subject.year})` : subject.title
}

/**
 * Converts a set into the summary the Library Browser lists.
 *
 * @param set - The set with its artwork tree.
 * @param owner - The set's creator when the set does not name one, as inside a boxset.
 * @param avatar - The creator's avatar address, when known.
 * @returns Counts, preview, posters, creator, downloads, and media type.
 */
export function setSummary(set: ApiSetTree, owner?: ApiCreatorRef, avatar?: string): PosterSetSummary
{
  const posters = setPosters(set, ALL_TYPES)
  let posterCount = 0, backdropCount = 0, titleCardCount = 0
  let preview: string | undefined
  for (const p of posters)
  {
    const kind = posterKind(p)
    if (kind === 'backdrop') backdropCount++
    else if (kind === 'title_card') titleCardCount++
    else
    {
      posterCount++
      preview ??= p.thumbUrl
    }
  }

  return {
    id: String(set.id),
    source: 'mediux',
    setName: setDisplayName(set),
    uploader: set.creator?.username ?? owner?.username ?? 'Unknown',
    ...(avatar ? { uploaderAvatar: avatar } : {}),
    setUrl: mediuxSetUrl(set.id),
    posterCount,
    backdropCount,
    titleCardCount,
    previewUrl: preview ?? posters[0]?.thumbUrl,
    posters,
    mediaType: setSubject(set).mediaType,
    ...(set.downloadCount != null ? { downloads: set.downloadCount } : {}),
  }
}

/**
 * Converts a set from a creator's catalog into the entry the Creators tab
 * lists, with the title it is matched against the Plex library by.
 *
 * @param set - The set with its artwork tree.
 * @param avatar - The creator's avatar address, when known.
 * @returns The summary plus title, year, TMDB id, and when the set last changed.
 */
export function creatorSet(set: ApiSetTree, avatar?: string): MediuxUserSet
{
  const subject = setSubject(set)
  return {
    ...setSummary(set, undefined, avatar),
    title: subject.title,
    year: subject.year,
    ...(subject.tmdbId ? { tmdbId: subject.tmdbId } : {}),
    dateUpdated: set.updatedAt,
  }
}

/**
 * Numbers sets most downloaded first, keeping list order between equal counts.
 *
 * @param sets - One title's sets, in list order.
 * @returns The same sets carrying popularityRank.
 */
export function rankByDownloads(sets: PosterSetSummary[]): PosterSetSummary[]
{
  const order = sets
    .map((s, i) => ({ i, d: s.downloads ?? 0 }))
    .sort((a, b) => b.d - a.d || a.i - b.i)
  const rank = new Array<number>(sets.length)
  order.forEach(({ i }, r) => { rank[i] = r })
  return sets.map((s, i) => ({ ...s, popularityRank: rank[i] }))
}
