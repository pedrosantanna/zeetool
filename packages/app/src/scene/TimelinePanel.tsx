import type { SceneFile } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'

export interface TimelinePanelProps {
  file: SceneFile
  stage: Stage | null
  selected: string | null
  /** Saves an edit and records `label` in the undo history. */
  onCommit(next: SceneFile, label: string): void
}

/** Timeline under a scene tab's viewport. Stub: filled in by a later task. */
export function TimelinePanel(_props: TimelinePanelProps) {
  return null
}
