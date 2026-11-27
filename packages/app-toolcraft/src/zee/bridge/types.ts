// Types of the document bridge. Node-safe: no React, no DOM, no three/webgpu.
import type { Look, ObjectFile, SceneFile, StyleDef, StyleId } from '@zee-tool/engine'
import { defineToolcraftCustomControlType } from '@/toolcraft/runtime/schema/custom-control-type'
import type { ToolcraftProductDefinition } from '@/toolcraft/runtime'

export type ZeeDocument =
  | { kind: 'object'; path: string; file: ObjectFile }
  | { kind: 'scene'; path: string; file: SceneFile }
// 8B.13 adds: | { kind: 'look'; path: string; file: LookFile }

export type InspectorTab = 'model' | 'visual' | 'export'

export type StyleCatalog = Readonly<Record<StyleId, StyleDef>>

export interface BridgeContext {
  /** Scene tabs: the selected instance id (changes which controls exist). */
  selection: string | null
  /** 8B.13: the shared look a ref uses; null when none or unknown. Not read yet. */
  shared?: Look | null
}

/** A path into the file: ['transform','position'], ['look','params','light:key.azimuth'], ['camera','fov']. */
export type LeafPath = readonly (string | number)[]

export interface ToolcraftDocument {
  definition: ToolcraftProductDefinition
  /** Control values keyed by target (custom sections have none). */
  values: Record<string, unknown>
  /** target -> leaf in the file */
  leaves: Record<string, LeafPath>
  /** section id -> tab */
  sectionTab: Record<string, InspectorTab>
  /** Same key = same control set; the host remounts the root on a new key. */
  schemaKey: string
}

export const ZEE_CONTROL = {
  vec3: defineToolcraftCustomControlType('zeeVec3'),
  /** A whole custom section body, picked by the control's `component` id (the section id). */
  section: defineToolcraftCustomControlType('zeeSection'),
} as const
