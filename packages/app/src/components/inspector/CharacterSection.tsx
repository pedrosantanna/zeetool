import { PanelSection } from '../../ui'
import { CharacterPanel } from '../CharacterPanel'
import type { ObjectSectionProps } from '../objectSections'

/** Character objects: style, body proportions, skin and outfit, Randomize. */
export function CharacterSection(props: ObjectSectionProps) {
  if (props.file.mesh.kind !== 'character') return null
  return (
    <PanelSection title="Character" storageKey="inspector.model.character">
      <CharacterPanel {...props} />
    </PanelSection>
  )
}
