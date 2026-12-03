import type { MediaKind } from '../../../electron/ipc/types'
import { MEDIA_KINDS } from '../../../electron/services/schedule/mediaKinds'
import ToggleGroup from './ToggleGroup'

const LABELS: Record<MediaKind, string> = { movie: 'Movies', show: 'TV shows', collection: 'Collections' }
const OPTIONS = MEDIA_KINDS.map(kind => ({ value: kind, label: LABELS[kind] }))

interface Props
{
  value: Iterable<MediaKind>
  onChange: (next: Set<MediaKind>) => void
  /** Accessible name when no visible label is linked through `ariaLabelledBy`. */
  label?: string
  ariaLabelledBy?: string
  ariaDescribedBy?: string
  disabled?: boolean
}

/** Movies, TV shows, and collections as toggle buttons, for limiting a sync to some kinds of title. At least one stays on. */
export default function MediaKindToggles({ label = 'Kinds of titles', ...rest }: Props)
{
  return <ToggleGroup options={OPTIONS} label={label} {...rest} />
}
