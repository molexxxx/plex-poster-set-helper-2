import { FolderSync, Unlink } from 'lucide-react'
import Button from '../../../components/ui/Button'
import Spinner from '../../../components/ui/Spinner'
import type { SharedData } from '../hooks/useSharedData'
import { sharedDataText } from '../settingsText'
import Block from './Block'
import Row from './Row'
import controls from './controls.module.css'
import rowStyles from './settingsRows.module.css'
import styles from './SharedDataBlock.module.css'

/**
 * Shared data: the folder that holds the library data several computers
 * share, with choosing, changing, and leaving it. The desktop app picks the
 * folder in a dialog; the web UI takes a path as the server sees it.
 */
export default function SharedDataBlock({ shared, isWeb }: { shared: SharedData; isWeb: boolean })
{
  const { status, draft, setDraft, busy, note, pick, applyTyped, stop } = shared
  const dir = status?.dir
  const description = note
    ? <span className={note.error ? rowStyles.rowError : undefined}>{note.text}</span>
    : <span className={status && dir && !status.available ? rowStyles.rowError : undefined}>{sharedDataText(status)}</span>
  const icon = busy ? <Spinner size="xs" color="current" /> : <FolderSync size={13} />
  const stopButton = dir && (
    <Button variant="secondary" size="sm" icon={<Unlink size={13} />} onClick={() => void stop()} disabled={busy}>
      Stop sharing
    </Button>
  )

  return (
    <Block
      title="Shared data"
      anchor="shared-data"
      description="Keep your applied art history, linked sets, title mappings, and followed and hidden creators in a folder your other computers can reach, such as a OneDrive, Dropbox, or Google Drive folder, so every copy of the app pointed at it remembers the same work. Sign-in, the server address, schedules, and settings stay on each computer. Let the folder finish syncing before you switch computers."
    >
      {isWeb ? (
        <Row stacked label="Data folder" description={description}>
          <div className={controls.inputRow}>
            <input
              className={`${controls.textInput} ${controls.mono}`}
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && draft.trim() && draft.trim() !== dir) void applyTyped() }}
              placeholder="Folder path on the server, such as /shared"
              aria-label="Shared data folder path"
              spellCheck={false}
            />
            <Button variant="secondary" size="sm" icon={icon} onClick={() => void applyTyped()} disabled={busy || !draft.trim() || draft.trim() === dir}>
              Use folder
            </Button>
            {stopButton}
          </div>
        </Row>
      ) : (
        <>
          <Row label="Data folder" description={description}>
            <Button variant="secondary" size="sm" icon={icon} onClick={() => void pick()} disabled={busy || !status}>
              {dir ? 'Change…' : 'Choose folder…'}
            </Button>
            {stopButton}
          </Row>
          {dir && (
            <Row stacked label="Folder">
              <code className={styles.path} title={status?.file}>{dir}</code>
            </Row>
          )}
        </>
      )}
    </Block>
  )
}
