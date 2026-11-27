// The inverse of the bridge: fold edited control values into the file.
import {
  compactLook,
  getStyleDef,
  isStyleId,
  type Look,
  type LookParamValue,
  type StyleId,
} from '@zee-tool/engine'
import { assignParams, selectStyle, styleIdOf } from '@zee-app/components/inspector/styleModel'
import { getLeaf, setLeaf } from './targets'
import { lookOrDefault } from './lookControls'
import type { LeafPath, ToolcraftDocument, ZeeDocument } from './types'

/** Colour controls may hand back `{ hex }`; everything else passes through. */
function plain(v: unknown): unknown {
  return v && typeof v === 'object' && !Array.isArray(v) && 'hex' in v ? String((v as { hex: unknown }).hex) : v
}

function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'string' && typeof b === 'string') return a.toLowerCase() === b.toLowerCase()
  return JSON.stringify(a) === JSON.stringify(b)
}

/** True when `v` has the shape of the value the control currently holds. */
function fits(v: unknown, current: unknown): boolean {
  if (Array.isArray(current)) return Array.isArray(v) && v.length === current.length && v.every((n) => typeof n === 'number' && Number.isFinite(n))
  if (typeof current === 'number') return typeof v === 'number' && Number.isFinite(v)
  return typeof v === typeof current
}

export function applyToolcraftEdit<D extends ZeeDocument>(doc: D, td: ToolcraftDocument, edits: Record<string, unknown>): D['file'] {
  const file = doc.file
  let next: Record<string, unknown> = file as unknown as Record<string, unknown>
  let style: StyleId | undefined
  const params: Record<string, LookParamValue> = {}
  const explode: { amount?: number; axis?: 'x' | 'y' | 'z' } = {}
  const generic: [LeafPath, unknown][] = []
  let lookTouched = false

  for (const [target, raw] of Object.entries(edits)) {
    const leaf = td.leaves[target]
    if (!leaf) continue
    const value = plain(raw)
    if (sameValue(value, td.values[target]) || !fits(value, td.values[target])) continue
    if (leaf[0] === 'look') {
      lookTouched = true
      if (leaf[1] === 'style') {
        if (isStyleId(value)) style = value
        else lookTouched = false
      } else if (leaf[1] === 'params') params[String(leaf[2])] = value as LookParamValue
      else if (leaf[1] === 'explode') {
        if (leaf[2] === 'amount') explode.amount = value as number
        else explode.axis = value as 'x' | 'y' | 'z'
      }
    } else if (leaf[0] === 'motion' || getLeaf(file, leaf) !== undefined) generic.push([leaf, value])
  }

  for (const [leaf, value] of generic) {
    if (leaf[0] === 'motion' && !next.motion) next = { ...next, motion: { entry: false, idle: false } }
    next = setLeaf(next, leaf, value)
  }

  if (lookTouched) {
    let look: Look | undefined = file.look
    const current = styleIdOf(look)
    if (style !== undefined && style !== current) look = selectStyle(look, style)
    const id = styleIdOf(look)
    if (Object.keys(params).length > 0) look = assignParams(look, getStyleDef(id), params)
    if (explode.amount !== undefined || explode.axis !== undefined) {
      const base = lookOrDefault(look)
      const ex = { amount: explode.amount ?? base.explode?.amount ?? 0, axis: explode.axis ?? base.explode?.axis ?? 'y' }
      const { explode: _drop, ...rest } = base
      look = ex.amount === 0 && ex.axis === 'y' ? rest : { ...rest, explode: ex }
    }
    if (look && look !== file.look) next = { ...next, look: compactLook(look) }
  }
  return next as unknown as D['file']
}
