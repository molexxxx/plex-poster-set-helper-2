/**
 * MediUX's hosts, link shapes, and image URLs. The site moved from mediux.pro
 * to mediux.io in December 2026 and kept its set, boxset, and artwork ids, so
 * links and applied-art history written before the move still resolve.
 *
 * This module has no Node imports: the renderer reads links with it too.
 */

/** The website. */
export const MEDIUX_ORIGIN = 'https://mediux.io'
/** The public JSON API. */
export const MEDIUX_API_ORIGIN = 'https://api.mediux.io'
/** The image host. */
export const MEDIUX_IMAGE_ORIGIN = 'https://img.mediux.io'

const SITE_HOSTS: readonly string[] = ['mediux.io', 'www.mediux.io', 'mediux.pro', 'www.mediux.pro']

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const UUID_ONLY = new RegExp(`^${UUID}$`, 'i')
const FORMER_ASSET_URL = new RegExp(`^https?://api\\.mediux\\.pro/assets/(${UUID})(?:[?#].*)?$`, 'i')
const ASSET_URL = new RegExp(`^https?://img\\.mediux\\.io/assets/[a-z0-9]+/(${UUID})\\.[a-z0-9]+(?:[?#].*)?$`, 'i')

/** The kinds of set the app reads. */
export type MediuxSetKind = 'showSet' | 'movieSet' | 'collectionSet'

const SET_KIND_PATHS: Record<string, MediuxSetKind> = {
  'show-set': 'showSet',
  'movie-set': 'movieSet',
  'collection-set': 'collectionSet',
}

/** What a MediUX link points at. */
export type MediuxLink =
  | { kind: 'set'; id: string; setKind?: MediuxSetKind }
  | { kind: 'boxset'; id: string }
  | { kind: 'show' | 'movie' | 'collection'; id: string }
  | { kind: 'creator'; username: string }

/**
 * Tells whether a host serves MediUX pages, at its current or former address.
 *
 * @param host - Hostname to check.
 * @returns true for mediux.io, mediux.pro, and their subdomains.
 */
export function isMediuxHost(host: string): boolean
{
  const h = host.toLowerCase()
  return h === 'mediux.io' || h.endsWith('.mediux.io') || h === 'mediux.pro' || h.endsWith('.mediux.pro')
}

/**
 * Reads a MediUX page link: a set, a boxset, a show, movie, or collection
 * page, or a creator's page. Links to the former mediux.pro address and its
 * /user/<name>/sets creator pages are read the same way.
 *
 * @param url - Link to read; a missing scheme is treated as https.
 * @returns What the link points at, or null for any other host, credentials
 *   in the URL, a non-default port, or a page the app does not read.
 */
export function parseMediuxLink(url: string): MediuxLink | null
{
  let parsed: URL
  try
  {
    parsed = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`)
  }
  catch
  {
    return null
  }
  if (!SITE_HOSTS.includes(parsed.hostname.toLowerCase())) return null
  if (parsed.username || parsed.password || parsed.port) return null

  const [head, second] = parsed.pathname.split('/').filter(Boolean)
  if (!head || !second) return null
  const section = head.toLowerCase()

  if (section === 'user' || section === 'users')
  {
    let username: string
    try
    {
      username = decodeURIComponent(second).trim().toLowerCase()
    }
    catch
    {
      return null
    }
    return username && !/[\s/\\?#]/.test(username) ? { kind: 'creator', username } : null
  }

  if (!/^\d{1,12}$/.test(second)) return null
  const id = String(Number(second))
  if (section === 'sets') return { kind: 'set', id }
  if (section === 'boxsets') return { kind: 'boxset', id }
  if (section === 'shows') return { kind: 'show', id }
  if (section === 'movies') return { kind: 'movie', id }
  if (section === 'collections') return { kind: 'collection', id }
  const setKind = SET_KIND_PATHS[section]
  return setKind ? { kind: 'set', id, setKind } : null
}

/**
 * Reads the creator a MediUX profile link names, in text typed or pasted into
 * a search or follow box. Unlike {@link parseMediuxLink}, the username keeps
 * the case it was written in, for display.
 *
 * @param text - Text that may hold a link such as mediux.io/users/Name or mediux.pro/user/Name/sets.
 * @returns The username, or null when the text holds no MediUX profile link.
 */
export function mediuxCreatorName(text: string): string | null
{
  const match = /mediux\.(?:io|pro)\/users?\/([^/?#\s]+)/i.exec(text)
  if (!match) return null
  try
  {
    return decodeURIComponent(match[1])
  }
  catch
  {
    return match[1]
  }
}

/**
 * Builds the page address of a set.
 *
 * @param id - The set's id.
 * @returns The set's page on mediux.io.
 */
export function mediuxSetUrl(id: string | number): string
{
  return `${MEDIUX_ORIGIN}/sets/${id}`
}

/**
 * Builds the page address of a creator.
 *
 * @param username - The creator's username.
 * @returns The creator's page on mediux.io.
 */
export function mediuxCreatorUrl(username: string): string
{
  return `${MEDIUX_ORIGIN}/users/${encodeURIComponent(username.trim().toLowerCase())}`
}

/**
 * Builds the page address a parsed link points at.
 *
 * @param link - A link from {@link parseMediuxLink}.
 * @returns The page on mediux.io.
 */
export function mediuxLinkUrl(link: MediuxLink): string
{
  switch (link.kind)
  {
    case 'set': return mediuxSetUrl(link.id)
    case 'boxset': return `${MEDIUX_ORIGIN}/boxsets/${link.id}`
    case 'show': return `${MEDIUX_ORIGIN}/shows/${link.id}`
    case 'movie': return `${MEDIUX_ORIGIN}/movies/${link.id}`
    case 'collection': return `${MEDIUX_ORIGIN}/collections/${link.id}`
    case 'creator': return mediuxCreatorUrl(link.username)
  }
}

/**
 * Rewrites a MediUX link to its current address, so a link saved before the
 * site moved opens the same page and compares equal to a new one.
 *
 * @param url - Link to rewrite.
 * @returns The page on mediux.io, or null when the link is not a MediUX page.
 */
export function canonicalMediuxUrl(url: string): string | null
{
  const link = parseMediuxLink(url)
  return link ? mediuxLinkUrl(link) : null
}

/**
 * Builds the address of an artwork file as its creator uploaded it.
 *
 * @param id - The file's id.
 * @param extension - The file's extension, as the API gives it.
 * @returns The address, or null when either part is malformed.
 */
export function mediuxAssetUrl(id: string, extension: string): string | null
{
  if (!UUID_ONLY.test(id) || !/^[a-z0-9]{1,5}$/i.test(extension)) return null
  return `${MEDIUX_IMAGE_ORIGIN}/assets/original/${id.toLowerCase()}.${extension.toLowerCase()}`
}

/**
 * Builds the address of an artwork file's 300 pixel wide thumbnail.
 *
 * @param id - The file's id.
 * @returns The thumbnail address.
 */
export function mediuxThumbUrl(id: string): string
{
  return `${MEDIUX_IMAGE_ORIGIN}/assets/w300/${id.toLowerCase()}.avif`
}

/**
 * Builds the address of a creator's avatar.
 *
 * @param id - The avatar image's id.
 * @returns The avatar address.
 */
export function mediuxAvatarUrl(id: string): string
{
  return `${MEDIUX_IMAGE_ORIGIN}/users/w92/${id.toLowerCase()}.avif`
}

/**
 * Reads the artwork id out of an image address, in the form the image host
 * serves now or the form api.mediux.pro served before the move.
 *
 * @param url - Image address.
 * @returns The lowercased id, or null when the address is not MediUX artwork.
 */
export function mediuxAssetId(url: string): string | null
{
  const match = ASSET_URL.exec(url) ?? FORMER_ASSET_URL.exec(url)
  return match ? match[1].toLowerCase() : null
}
