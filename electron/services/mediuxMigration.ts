import type { AppConfig } from '../ipc/types'
import { canonicalMediuxUrl, mediuxAssetId, mediuxThumbUrl } from '../scrapers/mediux/mediuxSite'

/** The saved data that holds MediUX addresses. */
type MediuxData = Pick<AppConfig, 'scheduledJobs' | 'linkedSets' | 'appliedPosters'>

const FORMER_IMAGE_HOST = /^https?:\/\/api\.mediux\.pro\//i

function moveLinks(urls: string[]): string[]
{
  return [...new Set(urls.map(u => canonicalMediuxUrl(u) ?? u))]
}

function sameList(a: string[], b: string[]): boolean
{
  return a.length === b.length && a.every((u, i) => u === b[i])
}

/**
 * Rewrites saved MediUX addresses from mediux.pro to mediux.io, where the
 * site moved in December 2026. Scheduled-job and linked-set links keep
 * opening the right page, and applied-art thumbnails load from the image host
 * that replaced api.mediux.pro. Set and artwork ids did not change, so
 * nothing is looked up. Applied poster URLs are left as recorded; they are
 * compared by artwork id (see appliedUrlKey).
 *
 * @param data - Scheduled jobs, linked sets, and applied-art history.
 * @returns The keys that changed, or null when nothing held a former address.
 */
export function moveMediuxAddresses(data: Partial<MediuxData>): Partial<MediuxData> | null
{
  const out: Partial<MediuxData> = {}

  const jobs = data.scheduledJobs ?? []
  const movedJobs = jobs.map(job =>
  {
    const urls = moveLinks(job.urls ?? [])
    return sameList(urls, job.urls ?? []) ? job : { ...job, urls }
  })
  if (movedJobs.some((job, i) => job !== jobs[i])) out.scheduledJobs = movedJobs

  const links = data.linkedSets ?? {}
  let linksMoved = false
  const movedLinks: Record<string, string[]> = {}
  for (const [key, urls] of Object.entries(links))
  {
    movedLinks[key] = moveLinks(urls)
    if (!sameList(movedLinks[key], urls)) linksMoved = true
  }
  if (linksMoved) out.linkedSets = movedLinks

  const applied = data.appliedPosters ?? []
  const movedApplied = applied.map(record =>
  {
    if (!record.thumb || !FORMER_IMAGE_HOST.test(record.thumb)) return record
    const id = mediuxAssetId(record.thumb)
    return id ? { ...record, thumb: mediuxThumbUrl(id) } : record
  })
  if (movedApplied.some((record, i) => record !== applied[i])) out.appliedPosters = movedApplied

  return Object.keys(out).length ? out : null
}
