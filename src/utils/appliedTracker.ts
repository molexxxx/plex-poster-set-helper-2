import type { AppliedRecord } from '../../electron/ipc/types'
import { appliedUrlKey } from '../../electron/services/schedule/appliedArt'
import { setKey } from './posterGroups'

export { appliedUrlKey }

/** Identity of the set a record came from, or null for manual uploads. */
function recordSetKey(r: AppliedRecord): string | null {
  return r.setId ? setKey({ id: r.setId, source: r.source }) : null
}

/**
 * Records an applied poster set in local history - the single source of truth
 * for the "Applied / in library" markers and the Reset Posters page. Deduped by
 * the Plex item + set (manual uploads have no setId, so they dedupe per item);
 * the per-poster `posterUrls` are merged so multiple uploads to the same
 * set/item accumulate rather than overwrite.
 *
 * @param rec - The applied set to record; merged with any existing record for
 *   the same item + set.
 */
export async function recordApplied(rec: AppliedRecord) {
  return recordAppliedBatch([rec])
}

/**
 * Records several applied entries in one write. The merge happens in the main
 * process, so the renderer never has to fetch and resend the whole history,
 * and a scheduled run writing at the same moment cannot be overwritten.
 *
 * @param recs - Applied entries; merged per item + set with existing history.
 * @throws When the write fails, so a caller can tell the user.
 */
export async function recordAppliedBatch(recs: AppliedRecord[]) {
  if (!recs.length) return
  await window.api.applied.record(recs)
}

/**
 * Records an applied entry where no UI is waiting on the result; a failure
 * goes to the console instead of being lost.
 *
 * @param rec - The applied set to record.
 */
export function recordAppliedQuietly(rec: AppliedRecord): Promise<void> {
  return recordApplied(rec).catch((err: unknown) => { console.error('Applied-art history was not saved', err) })
}

/**
 * Key used to tell if a title already has applied art.
 *
 * @param title - Media title.
 * @param year - Release year, when known.
 * @returns The "title|year" key, lowercased.
 */
export function appliedKey(title: string, year?: number): string {
  return `${title.toLowerCase()}|${year ?? ''}`
}

/**
 * A snapshot of what's been applied - interchangeable across Manual Scrape and
 * the Library Browser.
 */
export interface AppliedIndex {
  /** Every set ever applied (current or previously), by setKey(). */
  setKeys: Set<string>
  /** Any title (title|year) that has custom art, regardless of set/source. */
  titles: Set<string>
  /** Every poster image ever applied, by appliedUrlKey(); look posters up with that key, not their raw URL. */
  posterUrls: Set<string>
  /** itemKey to the current set's setKey() (latest applied). */
  currentByItem: Map<string, string>
  /** Poster images belonging to the current set per item, by appliedUrlKey(). */
  currentPosterUrls: Set<string>
}

/**
 * Builds the applied index from local history.
 *
 * @returns Lookup sets/maps over everything recorded as applied.
 */
export async function loadAppliedIndex(): Promise<AppliedIndex> {
  const c = await window.api.config.get()
  const recs = c.appliedPosters ?? []

  // The most-recently-applied record per item is the one currently live in Plex;
  // older records for the same item were overwritten (downloaded, not current)
  const latestPerItem = new Map<string, typeof recs[number]>()
  for (const r of recs) {
    const at = Date.parse(r.appliedAt) || 0
    const cur = latestPerItem.get(r.itemKey)
    if (!cur || at > (Date.parse(cur.appliedAt) || 0)) latestPerItem.set(r.itemKey, r)
  }
  const currentByItem = new Map<string, string>()
  const currentPosterUrls = new Set<string>()
  for (const [item, r] of latestPerItem) {
    const key = recordSetKey(r)
    if (key) currentByItem.set(item, key)
    for (const u of r.posterUrls ?? []) currentPosterUrls.add(appliedUrlKey(u))
  }

  return {
    setKeys: new Set(recs.map(recordSetKey).filter((k): k is string => k !== null)),
    titles: new Set(recs.map(r => appliedKey(r.title, r.year))),
    posterUrls: new Set(recs.flatMap(r => r.posterUrls ?? []).map(appliedUrlKey)),
    currentByItem,
    currentPosterUrls,
  }
}
