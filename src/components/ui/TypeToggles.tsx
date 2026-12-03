import type { ArtworkType } from '../../../electron/ipc/types'
import { ARTWORK_TYPES } from '../../../electron/services/schedule/artworkTypes'
import ToggleGroup from './ToggleGroup'

const LABELS: Record<ArtworkType, string> = { poster: 'Posters', backdrop: 'Backdrops', title_card: 'Title cards' }
const OPTIONS = ARTWORK_TYPES.map(type => ({ value: type, label: LABELS[type] }))

interface Props {
  value: Iterable<ArtworkType>
  onChange: (next: Set<ArtworkType>) => void
  /** Accessible name when no visible label is linked through `ariaLabelledBy`. */
  label?: string
  ariaLabelledBy?: string
  ariaDescribedBy?: string
  disabled?: boolean
  className?: string
}

/** Posters, backdrops, and title cards as toggle buttons. At least one stays on. */
export default function TypeToggles({ label = 'Artwork types', ...rest }: Props) {
  return <ToggleGroup options={OPTIONS} label={label} {...rest} />
}
