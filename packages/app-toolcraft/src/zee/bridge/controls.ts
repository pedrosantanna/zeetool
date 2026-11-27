// Shared builders of the bridge: control constructors and the section/value/leaf accumulator.
import type { ToolcraftProductDefinition } from '@/toolcraft/runtime'
import { encodeTarget } from './targets'
import { ZEE_CONTROL, type InspectorTab, type LeafPath, type ToolcraftDocument } from './types'

export type Control = Record<string, unknown> & { target: string; type: string }
export interface Section {
  id: string
  title: string
  controls: Record<string, Control>
}

const always = { mode: 'always' } as const

export interface SliderSpec {
  min: number
  max: number
  step: number
  unit?: string
  description?: string
}

/** A control body without `target`/`applicability`; the builder adds them. */
export type ControlBody = Record<string, unknown> & { type: string; label: string }

export const slider = (label: string, def: number, s: SliderSpec): ControlBody => ({
  type: 'slider',
  label,
  defaultValue: def,
  min: s.min,
  max: s.max,
  step: s.step,
  ...(s.unit ? { unit: s.unit } : {}),
  ...(s.description ? { description: s.description } : {}),
})
export const select = (label: string, def: string, options: readonly { value: string; label: string }[]): ControlBody => ({
  type: 'select',
  label,
  defaultValue: def,
  options: options.map((o) => ({ ...o })),
})
export const toggle = (label: string, def: boolean): ControlBody => ({ type: 'switch', label, defaultValue: def })
export const color = (label: string, def: string): ControlBody => ({ type: 'color', label, defaultValue: def })
export const vec3 = (label: string, def: readonly [number, number, number]): ControlBody => ({
  type: ZEE_CONTROL.vec3,
  label,
  defaultValue: [...def],
})

/** Collects sections, values and leaves, then assembles the Toolcraft definition. */
export class DocBuilder {
  readonly sections: Section[] = []
  readonly values: Record<string, unknown> = {}
  readonly leaves: Record<string, LeafPath> = {}
  readonly sectionTab: Record<string, InspectorTab> = {}

  open(id: string, title: string, tab: InspectorTab): Section {
    if (this.sectionTab[id] !== undefined) throw new Error(`Duplicate section id "${id}"`)
    const section: Section = { id, title, controls: {} }
    this.sections.push(section)
    this.sectionTab[id] = tab
    return section
  }

  /** A section whose whole body is a Zee custom component (by section id), with no value target of its own. */
  custom(id: string, title: string, tab: InspectorTab): void {
    const section = this.open(id, title, tab)
    const target = `section.${id}`
    section.controls[id] = { applicability: always, type: ZEE_CONTROL.section, component: id, label: title, target }
  }

  add(section: Section, leaf: LeafPath, body: ControlBody, value: unknown): string {
    const target = encodeTarget(leaf)
    if (this.leaves[target]) throw new Error(`Duplicate target "${target}"`)
    section.controls[target] = { applicability: always, ...body, target }
    this.values[target] = value
    this.leaves[target] = leaf
    return target
  }

  finish(title: string, schemaKey: string): ToolcraftDocument {
    const definition = {
      base: {
        canvas: { enabled: false },
        identity: { id: 'zee-tool', title: 'Zee Tool' },
        panels: { controls: { title, sections: this.sections } },
        persistence: { storage: 'none' },
        settingsTransfer: false,
        toolbar: { history: true },
      },
      modules: [],
    } as unknown as ToolcraftProductDefinition
    return { definition, values: this.values, leaves: this.leaves, sectionTab: this.sectionTab, schemaKey }
  }
}
