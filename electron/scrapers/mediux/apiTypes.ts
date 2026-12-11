import type { MediuxSetKind } from './mediuxSite'

/*
 * The fields the app reads from MediUX's public API, named after the schemas
 * in its OpenAPI document (https://docs.mediux.io/openapi.json).
 */

/** An image as responses carry it: an id and the original file's extension. */
export interface ApiImage
{
  id: string
  extension: string
}

/** The creator a set or boxset belongs to. */
export interface ApiCreatorRef
{
  id: string
  username: string
}

/** An episode inside a show set, with its title card when the set has one. */
export interface ApiEpisodeNode
{
  id: number
  episodeNumber: number
  titlecard?: ApiImage | null
}

/** A season inside a show set. */
export interface ApiSeasonNode
{
  id: number
  seasonNumber: number
  poster?: ApiImage | null
  episodes?: ApiEpisodeNode[]
}

/** The show a show set holds artwork for. */
export interface ApiShowNode
{
  id: number
  title: string
  year: number | null
  poster?: ApiImage | null
  backdrop?: ApiImage | null
  seasons?: ApiSeasonNode[]
}

/** A movie, as a movie set's subject or a collection set's member. */
export interface ApiMovieNode
{
  id: number
  title: string
  year: number | null
  poster?: ApiImage | null
  backdrop?: ApiImage | null
}

/** The collection a collection set holds artwork for, with its member movies. */
export interface ApiCollectionNode
{
  id: number
  title: string
  year: number | null
  poster?: ApiImage | null
  backdrop?: ApiImage | null
  movies?: ApiMovieNode[]
}

interface ApiSetHeader
{
  id: number
  title: string
  /** Absent on a boxset's member sets, which belong to the boxset's creator. */
  creator?: ApiCreatorRef
  downloadCount?: number
  updatedAt?: string
}

/** A set with the artwork it holds (ApiSet, and the member sets of ApiGroup). */
export type ApiSetTree =
  | (ApiSetHeader & { kind: 'showSet'; show: ApiShowNode })
  | (ApiSetHeader & { kind: 'movieSet'; movie: ApiMovieNode })
  | (ApiSetHeader & { kind: 'collectionSet'; collection: ApiCollectionNode })

/** A boxset with its member sets (ApiGroup). */
export interface ApiBoxset
{
  id: number
  title: string
  creator: ApiCreatorRef
  sets: Array<ApiSetTree | { kind: string; id: number }>
}

/** A set as a title's or a creator's listing carries it (ApiEntitySetSummary, ApiProfileSetSummary). */
export interface ApiSetSummary
{
  id: number
  kind?: string
  title: string
  creator: ApiCreatorRef
  downloadCount: number
  updatedAt: string
}

/** One kind of set on a creator's profile, with the path of its first page (ApiUserSetKind). */
export interface ApiUserSetKind
{
  kind: MediuxSetKind | string
  path: string
  totalItems: number
  totalPages: number
}

/** The part of a movie's detail the app reads (ApiMovie). */
export interface ApiMovieDetail
{
  id: number
  title: string
  collection?: { id: number; title: string } | null
}

/** The part of a creator's profile the app reads (ApiUserProfile). */
export interface ApiUserProfile
{
  username: string
  avatar?: ApiImage | null
}
