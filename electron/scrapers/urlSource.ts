import { isMediuxHost } from './mediux/mediuxSite'

export type ScraperSource = 'posterdb' | 'mediux' | 'unknown'

/**
 * Classifies a URL by its scraping source site. MediUX links are recognized
 * at mediux.io and at mediux.pro, the address the site used before.
 *
 * Matches on the parsed hostname rather than a substring, so evil.com/?mediux.io
 * and mediux.io.evil.com are rejected.
 *
 * @param url - URL to inspect; a missing scheme is treated as https.
 * @returns posterdb, mediux, or unknown.
 */
export function classifyUrl(url: string): ScraperSource
{
  let host: string
  try
  {
    host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase()
  }
  catch
  {
    return 'unknown'
  }
  if (host === 'theposterdb.com' || host.endsWith('.theposterdb.com')) return 'posterdb'
  if (isMediuxHost(host)) return 'mediux'
  return 'unknown'
}
