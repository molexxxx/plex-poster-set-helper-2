import type { MediaKind, PosterInfo, ScheduledJob } from '../../ipc/types'

/** Every kind of title, in display order. */
export const MEDIA_KINDS: readonly MediaKind[] = ['movie', 'show', 'collection']

const MEDIA_KIND_NAMES: Record<MediaKind, string> = { movie: 'movies', show: 'TV shows', collection: 'collections' }

/**
 * Reads a list of title kinds from untrusted input.
 *
 * @param raw - Value to read.
 * @returns The known kinds in display order without repeats, or undefined when the value is not a list.
 */
export function parseMediaKinds(raw: unknown): MediaKind[] | undefined
{
  if (!Array.isArray(raw)) return undefined
  return MEDIA_KINDS.filter(k => raw.includes(k))
}

/**
 * The kinds to store for a job. Picking every kind stores nothing, so the
 * job keeps applying to everything.
 *
 * @param picked - Kinds the user picked.
 * @returns The picked kinds in display order, or undefined when all are picked.
 */
export function mediaKindsOverride(picked: Iterable<string>): MediaKind[] | undefined
{
  const chosen = new Set(picked)
  const list = MEDIA_KINDS.filter(k => chosen.has(k))
  return list.length === MEDIA_KINDS.length ? undefined : list
}

/**
 * The kinds a scheduled job applies art to.
 *
 * @param job - The job.
 * @returns The kinds, or null when the job applies to every kind.
 */
export function jobMediaKinds(job: Pick<ScheduledJob, 'mediaTypes'>): Set<MediaKind> | null
{
  return job.mediaTypes ? new Set(job.mediaTypes) : null
}

/**
 * Names title kinds for a sentence.
 *
 * @param kinds - Kinds to name.
 * @returns A phrase such as "movies and collections".
 */
export function describeMediaKinds(kinds: Iterable<string>): string
{
  const chosen = new Set(kinds)
  const words = MEDIA_KINDS.filter(k => chosen.has(k)).map(k => MEDIA_KIND_NAMES[k])
  if (!words.length) return 'no titles'
  if (words.length <= 2) return words.join(' and ')
  return `${words.slice(0, -1).join(', ')}, and ${words[words.length - 1]}`
}

/**
 * Explains the "Applies to" choice under its toggles.
 *
 * @param mediaTypes - The kinds picked, or undefined for every kind.
 * @param noun - What the choice belongs to: a job, or a creator sync.
 * @returns The help line.
 */
export function mediaKindsHelp(mediaTypes: readonly MediaKind[] | undefined, noun: 'job' | 'sync' = 'job'): string
{
  if (!mediaTypes) return `Every kind of title gets this ${noun}'s art. Turn one off to leave it alone, for example to take only a creator's TV show art.`
  const left = MEDIA_KINDS.filter(k => !mediaTypes.includes(k))
  return `Art for ${describeMediaKinds(left)} is left alone, whatever this ${noun} finds for them.`
}

/**
 * The kind of title a poster is for, when that can be told before looking it
 * up in Plex: collection art, the set's own kind, or a season, episode, or
 * show cover, which only a show has. A movie poster and a show's main poster
 * or backdrop look alike, so those wait for the Plex match.
 *
 * @param p - The poster.
 * @param setKind - The kind of title the poster's set is for, when known.
 * @returns The kind, or undefined when only Plex can tell.
 */
export function posterMediaKind(
  p: Pick<PosterInfo, 'isCollection' | 'season' | 'episode'>,
  setKind?: 'movie' | 'show',
): MediaKind | undefined
{
  if (p.isCollection) return 'collection'
  if (setKind) return setKind
  if (p.episode != null || typeof p.season === 'number' || p.season === 'Cover') return 'show'
  return undefined
}
