import type { ArtworkType, PosterInfo } from '../../ipc/types'
import type { ApiImage, ApiSetTree } from './apiTypes'
import { mediuxAssetUrl, mediuxThumbUrl } from './mediuxSite'

/** The title, year, and Plex routing of one file, before its image is attached. */
type Target = Omit<PosterInfo, 'url' | 'thumbUrl' | 'source'>

function push(out: PosterInfo[], allowed: ReadonlySet<string>, type: ArtworkType, image: ApiImage | null | undefined, target: Target): void
{
  if (!image || !allowed.has(type)) return
  const url = mediuxAssetUrl(image.id, image.extension)
  if (!url) return
  out.push({ ...target, url, thumbUrl: mediuxThumbUrl(image.id), source: 'mediux' })
}

/**
 * Lists the artwork in a set as posters ready to apply. MediUX numbers shows,
 * movies, and collections by their TMDB id, so each poster carries the id of
 * the title it belongs to.
 *
 * A show set gives the show's poster and backdrop, each season's poster, and
 * each episode's title card. A movie set gives the movie's poster and
 * backdrop. A collection set gives the collection's own art, marked
 * `isCollection`, and each member movie's art, marked `isCollectionMember`.
 * Logos, square art, thumbs, and season backdrops have no place in Plex the
 * app applies to, so they are left out.
 *
 * @param set - The set with its artwork tree.
 * @param allowed - Artwork types to keep.
 * @returns The set's posters, title-level art first.
 */
export function setPosters(set: ApiSetTree, allowed: ReadonlySet<string>): PosterInfo[]
{
  const out: PosterInfo[] = []

  if (set.kind === 'showSet')
  {
    const show = set.show
    const base: Target = { title: show.title, year: show.year ?? undefined, tmdbId: String(show.id) }
    push(out, allowed, 'poster', show.poster, base)
    push(out, allowed, 'backdrop', show.backdrop, { ...base, season: 'Backdrop' })
    for (const season of show.seasons ?? [])
    {
      push(out, allowed, 'poster', season.poster, { ...base, season: season.seasonNumber })
      for (const episode of season.episodes ?? [])
      {
        push(out, allowed, 'title_card', episode.titlecard, { ...base, season: season.seasonNumber, episode: episode.episodeNumber })
      }
    }
    return out
  }

  if (set.kind === 'movieSet')
  {
    const movie = set.movie
    const base: Target = { title: movie.title, year: movie.year ?? undefined, tmdbId: String(movie.id) }
    push(out, allowed, 'poster', movie.poster, base)
    push(out, allowed, 'backdrop', movie.backdrop, { ...base, season: 'Backdrop' })
    return out
  }

  const collection = set.collection
  const own: Target = { title: collection.title, isCollection: true }
  push(out, allowed, 'poster', collection.poster, own)
  push(out, allowed, 'backdrop', collection.backdrop, { ...own, season: 'Backdrop' })
  for (const movie of collection.movies ?? [])
  {
    const member: Target = { title: movie.title, year: movie.year ?? undefined, isCollectionMember: true, tmdbId: String(movie.id) }
    push(out, allowed, 'poster', movie.poster, member)
    push(out, allowed, 'backdrop', movie.backdrop, { ...member, season: 'Backdrop' })
  }
  return out
}
