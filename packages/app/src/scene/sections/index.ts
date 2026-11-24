import type { FC } from 'react'
import type { SceneFile } from '@zee-tool/engine'
import type { SceneReport, Stage } from '@zee-tool/engine/stage'
import { InstanceSection } from './InstanceSection'
import { CameraSection } from './CameraSection'
import { LightingSection } from './LightingSection'
import { EnvironmentSection } from './EnvironmentSection'
import { PostSection } from './PostSection'

/** Props every scene drawer section receives (the active scene tab's state). */
export interface SceneSectionProps {
  /** Workspace path of the scene file (`instance.object` is relative to it). */
  scenePath: string
  /** The scene as shown: the committed file with any gesture in progress applied. */
  file: SceneFile
  /** Selected instance id, or null. */
  selected: string | null
  /** The Stage's last `setScene` report (per-instance errors and warnings); null until the first one. */
  report: SceneReport | null
  stage: Stage | null
  /** Live edit during a gesture: shown and sent to the Stage (`updateScene`), not saved. */
  onChange(next: SceneFile): void
  /** End of a gesture: saves the file and records `label` in the undo history. */
  onCommit(next: SceneFile, label: string): void
  /** End of a gesture after `externalChange` moved: re-read the file instead (disk wins). */
  onReload(): void
  /** Bumped on every `scene-changed` event for this scene (pass to `useGesture` / `TransformSection`). */
  externalChange: number
}

export interface SceneSectionDef {
  id: string
  title: string
  Component: FC<SceneSectionProps>
}

/** Drawer sections of a scene tab, in order. Each later task fills in its own component file. */
export const sceneSections: SceneSectionDef[] = [
  { id: 'instance', title: 'Instance', Component: InstanceSection },
  { id: 'camera', title: 'Camera', Component: CameraSection },
  { id: 'lighting', title: 'Lighting', Component: LightingSection },
  { id: 'environment', title: 'Environment', Component: EnvironmentSection },
  { id: 'post', title: 'Post', Component: PostSection },
]
