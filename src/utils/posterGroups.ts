import type { PosterInfo, SetSource } from '../../electron/ipc/types'
import { posterKind } from '../../electron/services/schedule/artworkTypes'
import { posterSlot } from '../../electron/services/schedule/appliedArt'

export type FileType = 'poster' | 'backdrop' | 'title_card'
export const ALL_TYPES: FileType[] = ['poster', 'backdrop', 'title_card']

export type { SetSource }

/** Display names for the sites sets come from. */
export const SOURCE_LABEL: Record<SetSource, string> = {
  mediux: 'MediUX',
  posterdb: 'ThePosterDB',
}

/** Compact form for badges; TPDb is ThePosterDB's own shorthand. */
export const SOURCE_SHORT: Record<SetSource, string> = {
  mediux: 'MediUX',
  posterdb: 'TPDb',
}

/**
 * Source-qualified identity for a poster set. MediUX and ThePosterDB both
 * number their sets from 1, so ids collide across sources - anything that keys
 * a map, a React list, or applied history by set must use this, never `id`.
 *
 * @param s - Anything carrying a set id and its source.
 * @returns The "source:id" key.
 */
export function setKey(s: { id?: string; source: SetSource }): string {
  return `${s.source}:${s.id ?? ''}`
}

/**
 * Classifies a poster by what it targets in Plex.
 *
 * @param p - The poster to classify.
 * @returns backdrop for background art, title_card for episode art, else poster.
 */
export function posterFileType(p: PosterInfo): FileType {
  return posterKind(p)
}

/**
 * Splits posters into the ones of the picked types and a count of the rest.
 *
 * @param posters - Posters to split, kept in order.
 * @param types - Types picked to show and apply.
 * @returns The posters of those types and how many were left out.
 */
export function filterByTypes<T extends PosterInfo>(posters: T[], types: ReadonlySet<FileType>): { shown: T[]; hidden: number } {
  const shown = posters.filter(p => types.has(posterKind(p)))
  return { shown, hidden: posters.length - shown.length }
}

/**
 * Types to apply one hand-picked file with: its own, so it applies whatever
 * the type toggles or Settings say.
 *
 * @param p - The file.
 * @returns A set holding only the file's type.
 */
export function singleFileTypes(p: PosterInfo): Set<FileType> {
  return new Set([posterKind(p)])
}

/**
 * Flips one option in a choice, such as an artwork type or a kind of title,
 * keeping at least one option on.
 *
 * @param on - Options currently on.
 * @param option - Option to flip.
 * @returns The new choice, or null when the flip would leave nothing on.
 */
export function toggleChoice<T extends string>(on: Iterable<T>, option: T): Set<T> | null {
  const next = new Set(on)
  if (next.has(option)) next.delete(option)
  else next.add(option)
  return next.size ? next : null
}

export interface PosterGroup<T extends PosterInfo = PosterInfo> {
  label: string
  kind: FileType
  posters: T[]
}

/**
 * Groups posters into clean, non-mixed sections (Main / Season N / Title Cards
 * / Backdrop).
 *
 * @param posters - Posters from one set.
 * @returns Ordered groups, each holding posters of a single kind.
 */
export function groupPosters<T extends PosterInfo>(posters: T[]): PosterGroup<T>[] {
  const collectionArt: T[] = []
  const showPosters: T[] = []
  const seasonPosters = new Map<number, T[]>()
  const titleCards = new Map<number, T[]>()
  const backdrops: T[] = []

  const push = (map: Map<number, T[]>, key: number, p: T) => {
    const arr = map.get(key) ?? []
    arr.push(p)
    map.set(key, arr)
  }

  for (const p of posters) {
    if (p.isCollection) { collectionArt.push(p); continue }
    if (p.season === 'Backdrop') backdrops.push(p)
    else if (p.episode != null) push(titleCards, typeof p.season === 'number' ? p.season : 0, p)
    else if (typeof p.season === 'number') push(seasonPosters, p.season, p)
    else showPosters.push(p)
  }

  const groups: PosterGroup<T>[] = []
  if (collectionArt.length) groups.push({ label: 'Collection Poster', kind: 'poster', posters: collectionArt })
  if (showPosters.length) groups.push({ label: 'Main Poster', kind: 'poster', posters: showPosters })
  for (const s of [...seasonPosters.keys()].sort((a, b) => a - b))
    groups.push({ label: s === 0 ? 'Specials Poster' : `Season ${s} Poster`, kind: 'poster', posters: seasonPosters.get(s)! })
  for (const s of [...titleCards.keys()].sort((a, b) => a - b)) {
    const cards = titleCards.get(s)!.sort((a, b) => (a.episode ?? 0) - (b.episode ?? 0))
    groups.push({ label: s === 0 ? 'Title Cards' : `Season ${s} Title Cards`, kind: 'title_card', posters: cards })
  }
  if (backdrops.length) groups.push({ label: 'Backdrop', kind: 'backdrop', posters: backdrops })
  return groups
}

/** What the Library Browser is applying a set from: a movie or show, or a Plex Collection. */
export type ApplyContext = 'title' | 'collection'

/**
 * Folds a name to the form two collection names are compared in. Case,
 * accents, punctuation, a leading article, and a trailing "Collection" all
 * vary between Plex and the sites.
 *
 * @param s - A Plex collection title or a poster's title.
 * @returns The comparable form.
 */
export function collectionName(s: string): string {
  return s
    .normalize('NFD').replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^(the|a|an) /, '')
    .replace(/ collection$/, '')
}

/**
 * Identifies the movie a collection-member poster targets.
 *
 * @param p - A collection-member poster.
 * @returns Its TMDB id, else its lowercased title and year.
 */
export function memberKey(p: PosterInfo): string {
  return p.tmdbId ?? `${p.title.toLowerCase()}|${p.year ?? ''}`
}

/**
 * Counts the library titles a set's movie posters reach. From a title view
 * that is the viewed title when the set carries art for it, plus each sibling
 * movie found in the library; from a collection view, each member movie
 * found in the library.
 *
 * @param posters - Posters from one set.
 * @param context - Whether a collection or a title is being viewed.
 * @param isViewed - Whether a member poster targets the viewed title.
 * @param inLibrary - Whether the movie behind a memberKey is in the library.
 * @returns The count the movie apply scope is built from.
 */
export function moviesInLibrary(
  posters: PosterInfo[],
  context: ApplyContext,
  isViewed: (p: PosterInfo) => boolean,
  inLibrary: (key: string) => boolean,
): number {
  const siblings = new Set<string>()
  let viewed = false
  for (const p of posters) {
    if (p.isCollection) continue
    if (context === 'title' && (!p.isCollectionMember || isViewed(p))) {
      viewed = true
      continue
    }
    if (p.isCollectionMember && inLibrary(memberKey(p))) siblings.add(memberKey(p))
  }
  return siblings.size + (viewed ? 1 : 0)
}

/**
 * The page a poster can be viewed on at its site. ThePosterDB has a page per
 * poster; a MediUX poster links to the page of its set.
 *
 * @param p - The poster.
 * @param setUrl - The page of the set the poster came from.
 * @returns The page, or undefined when none is known.
 */
export function posterPageUrl(p: PosterInfo, setUrl?: string): string | undefined {
  if (p.source === 'posterdb') {
    const id = /\/api\/assets\/(\d+)/.exec(p.url)?.[1]
    if (id) return `https://theposterdb.com/poster/${id}`
  }
  return setUrl
}

/**
 * Names the Plex slot a poster fills: which item it lands on (the viewed
 * one, a member movie, or a collection) and which art slot there. Posters
 * sharing a key would overwrite each other, so only one of them is applied.
 *
 * @param p - The poster.
 * @param context - Whether a collection or a title is being viewed.
 * @returns The slot key.
 */
export function variantKey(p: PosterInfo, context: ApplyContext): string {
  const target = p.isCollection
    ? (context === 'collection' ? 'collection' : `collection:${collectionName(p.title)}`)
    : p.isCollectionMember
      ? `member:${memberKey(p)}`
      : 'self'
  return `${target}|${posterSlot(p)}`
}

/**
 * Groups a set's posters by the slot they fill, in first-seen order.
 *
 * @param posters - Posters from one set.
 * @param context - Whether a collection or a title is being viewed.
 * @returns Slot key to the posters competing for it.
 */
export function variantClusters<T extends PosterInfo>(posters: T[], context: ApplyContext): Map<string, T[]> {
  const out = new Map<string, T[]>()
  for (const p of posters) {
    const key = variantKey(p, context)
    const list = out.get(key)
    if (list) list.push(p)
    else out.set(key, [p])
  }
  return out
}

/**
 * The poster a slot gets when the user has not chosen one: the collection
 * poster named after the viewed title, else the first.
 *
 * @param cluster - Posters competing for one slot.
 * @param itemTitle - The viewed item's title.
 * @returns The poster to apply.
 */
export function defaultVariant<T extends PosterInfo>(cluster: T[], itemTitle?: string): T {
  if (itemTitle) {
    const want = collectionName(itemTitle)
    const named = cluster.find(p => p.isCollection && collectionName(p.title) === want)
    if (named) return named
  }
  return cluster[0]
}

/**
 * Keeps one poster per slot: the user's pick when it is still in the set,
 * else the default. Order is preserved.
 *
 * @param posters - Posters about to be applied.
 * @param context - Whether a collection or a title is being viewed.
 * @param picks - Chosen poster URL by slot key.
 * @param itemTitle - The viewed item's title, for the default collection poster.
 * @returns The posters to apply.
 */
export function resolveVariants<T extends PosterInfo>(posters: T[], context: ApplyContext, picks: Record<string, string> = {}, itemTitle?: string): T[] {
  const keep = new Set<T>()
  for (const [key, cluster] of variantClusters(posters, context)) {
    const picked = picks[key] ? cluster.find(p => p.url === picks[key]) : undefined
    keep.add(picked ?? defaultVariant(cluster, itemTitle))
  }
  return posters.filter(p => keep.has(p))
}

/** How movie posters from a collection set should be applied. */
export type MovieApplyScope = 'this' | 'all' | 'none'

/** Independent apply targets for a MediUX collection/boxset set. */
export interface SetApplyScope {
  movies: MovieApplyScope
  collectionPoster: boolean
}

/** Default scope: all library movies + collection poster when both exist. */
export function defaultSetApplyScope(hasCollectionArt: boolean, moviesInLib: number): SetApplyScope {
  return {
    movies: moviesInLib > 1 ? 'all' : moviesInLib >= 1 ? 'this' : 'none',
    collectionPoster: hasCollectionArt,
  }
}
