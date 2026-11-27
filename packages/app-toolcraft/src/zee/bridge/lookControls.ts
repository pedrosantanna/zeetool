// The Look and Explode sections shared by object and scene documents, derived from the style catalog.
import {
  LOOK_DEFAULTS,
  STYLE_IDS,
  resolveLook,
  resolveLookStyle,
  styleParamId,
  type Look,
  type StyleDef,
  type StyleId,
  type StyleParamDef,
} from '@zee-tool/engine'
import { color, select, slider, toggle, type ControlBody, type DocBuilder, type Section } from './controls'
import type { StyleCatalog } from './types'

export function lookOrDefault(look: Look | undefined): Look {
  return look ?? resolveLook({ ...LOOK_DEFAULTS, light: { ...LOOK_DEFAULTS.light }, outline: { ...LOOK_DEFAULTS.outline } })
}

function groupTitle(group: string, def: StyleDef): string {
  if (group === 'material') return 'Material'
  if (group === 'shadow') return 'Shadow'
  if (group === 'background') return 'Background'
  if (group === 'outline') return 'Outline'
  if (group.startsWith('light:')) {
    const id = group.slice(6)
    return `${def.lights?.find((l) => l.id === id)?.label ?? id} light`
  }
  if (group.startsWith('post:')) return `Post: ${group.slice(5)}`
  return group
}

/** `light:key` -> `look.light-key` (section ids admit [a-z0-9] segments joined by . _ -). */
export const groupSectionId = (group: string): string => `look.${group.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`

function paramControl(p: StyleParamDef): ControlBody {
  const description = p.description ? { description: p.description } : {}
  switch (p.type) {
    case 'number': {
      const step = p.integer ? Math.max(1, p.step ?? 1) : (p.step ?? 0.01)
      return { ...slider(p.label, p.default as number, { min: p.min ?? 0, max: p.max ?? 1, step, ...(p.unit ? { unit: p.unit === 'deg' ? '°' : p.unit } : {}) }), ...description }
    }
    case 'color':
      return { ...color(p.label, p.default as string), ...description }
    case 'boolean':
      return { ...toggle(p.label, p.default as boolean), ...description }
    case 'select':
      return { ...select(p.label, p.default as string, p.options ?? []), ...description }
  }
}

/** Adds `look` (style picker plus the style's primary params) and one `look.<group>` section per other param group. Returns the style id. */
export function addLookSections(b: DocBuilder, file: { look?: Look }, catalog: StyleCatalog): StyleId {
  const look = lookOrDefault(file.look)
  const { def, values } = resolveLookStyle(look)
  const styleDef = catalog[def.id] ?? def
  const main: Section = b.open('look', 'Look', 'visual')
  b.add(
    main,
    ['look', 'style'],
    select('Style', 'source', STYLE_IDS.map((id) => ({ value: id, label: catalog[id].label }))),
    styleDef.id,
  )
  const groups = new Map<string, Section>()
  for (const p of styleDef.params) {
    const id = styleParamId(p)
    const value = values[id] ?? p.default
    if (p.primary) {
      b.add(main, ['look', 'params', id], paramControl(p), value)
      continue
    }
    let section = groups.get(p.group)
    if (!section) {
      section = b.open(groupSectionId(p.group), groupTitle(p.group, styleDef), 'visual')
      groups.set(p.group, section)
    }
    b.add(section, ['look', 'params', id], paramControl(p), value)
  }
  return styleDef.id
}

/** The `explode` section (look.explode). Absent explode reads as amount 0 along y. */
export function addExplodeSection(b: DocBuilder, file: { look?: Look }): void {
  const section = b.open('explode', 'Explode', 'visual')
  const ex = file.look?.explode
  b.add(section, ['look', 'explode', 'amount'], slider('Amount', 0, { min: 0, max: 4, step: 0.05 }), ex?.amount ?? 0)
  b.add(
    section,
    ['look', 'explode', 'axis'],
    select('Axis', 'y', [
      { value: 'x', label: 'X' },
      { value: 'y', label: 'Y' },
      { value: 'z', label: 'Z' },
    ]),
    ex?.axis ?? 'y',
  )
}
