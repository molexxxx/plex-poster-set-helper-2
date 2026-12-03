import { useEffect, useState } from 'react'
import type { SharedDataResult, SharedDataStatus } from '../../../../electron/ipc/types'
import { errorMessage } from '../../../utils/errorMessage'
import { sharedDataResultText } from '../settingsText'

/**
 * The shared data folder: where the library data lives while the Advanced
 * group is open, and choosing, changing, or leaving the folder.
 *
 * @param active - Whether the Advanced group is showing.
 * @param announce - Reads a result out to screen readers.
 * @param reloadConfig - Reads the config again after the data moves.
 * @returns The folder status, the path being typed (web), the busy flag and
 *   result note, and the actions.
 */
export function useSharedData(active: boolean, announce: (message: string) => void, reloadConfig: () => void)
{
  const [status, setStatus] = useState<SharedDataStatus | null>(null)
  const [draft, setDraft]   = useState('')
  const [busy, setBusy]     = useState(false)
  const [note, setNote]     = useState<{ text: string; error: boolean } | null>(null)

  useEffect(() =>
  {
    if (!active) return
    let live = true
    window.api.config.sharedData()
      .then(s =>
      {
        if (!live) return
        setStatus(s)
        setDraft(s.dir ?? '')
      })
      .catch(() => { /* the block keeps its last status */ })
    return () => { live = false }
  }, [active])

  async function run(action: () => Promise<SharedDataResult>, leaving = false)
  {
    setBusy(true)
    setNote(null)
    try
    {
      const res = await action()
      setStatus(res.status)
      setDraft(res.status.dir ?? '')
      const text = sharedDataResultText(res, leaving)
      if (text) setNote({ text, error: !res.ok })
      if (res.ok)
      {
        announce(text ?? 'Saved')
        reloadConfig()
      }
    }
    catch (err)
    {
      setNote({ text: errorMessage(err), error: true })
    }
    finally
    {
      setBusy(false)
    }
  }

  return {
    status,
    draft,
    setDraft,
    busy,
    note,
    /** Opens the folder picker (desktop). */
    pick: () => run(() => window.api.config.pickSharedData()),
    /** Uses the typed path (web). */
    applyTyped: () => run(() => window.api.config.useSharedData(draft)),
    /** Brings the data back to this computer. */
    stop: () => run(() => window.api.config.stopSharedData(), true),
  }
}

/** The shared data state and actions `useSharedData` returns. */
export type SharedData = ReturnType<typeof useSharedData>
