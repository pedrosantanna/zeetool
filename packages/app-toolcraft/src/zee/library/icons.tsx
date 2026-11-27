import * as React from 'react'
import { CubeIcon, FilmSlateIcon, GearSixIcon, PaletteIcon } from '@phosphor-icons/react'
import type { LibraryFileKind } from './tree'

const ICONS: Record<LibraryFileKind, React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  object: CubeIcon,
  scene: FilmSlateIcon,
  look: PaletteIcon,
  system: GearSixIcon,
}

/** One icon per file type; a thumbnail replaces it when one is ready. */
export function LibraryIcon({ kind, thumb }: { kind: LibraryFileKind; thumb?: string }): React.JSX.Element {
  if (thumb) return <img alt="" className="size-4 shrink-0 rounded-sm object-cover" data-kind={kind} data-testid="library-thumb" draggable={false} src={thumb} />
  const Icon = ICONS[kind]
  return <span className="inline-flex" data-kind={kind} data-testid={`library-icon-${kind}`}><Icon aria-hidden className="size-3.5 shrink-0 opacity-70" /></span>
}
