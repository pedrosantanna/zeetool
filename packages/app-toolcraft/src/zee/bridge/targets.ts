// Reversible mapping between a leaf path in a file and a Toolcraft control target.
// A target is made of [a-z0-9._-] only: segments are joined with '.', numbers (array indexes) are plain digits and
// every other character of a string segment is escaped with '_':
//   uppercase letter -> `_` + lowercase letter    `_` -> `_0`    `:` -> `_1`    `.` -> `_2`
//   anything else (and a leading digit)           -> `_-` + two hex digits
import type { LeafPath } from './types'

const CANONICAL_INDEX = /^(0|[1-9][0-9]*)$/
const ALPHABET = /^[a-z0-9._-]+$/

function encodeSegment(seg: string | number): string {
  if (typeof seg === 'number') {
    if (!Number.isInteger(seg) || seg < 0) throw new Error(`Leaf index must be a non-negative integer, got ${seg}`)
    return String(seg)
  }
  if (seg === '') throw new Error('Leaf segment must not be empty')
  let out = ''
  for (let i = 0; i < seg.length; i++) {
    const ch = seg[i]!
    if ((ch >= 'a' && ch <= 'z') || ch === '-' || (ch >= '0' && ch <= '9' && i > 0)) out += ch
    else if (ch >= 'A' && ch <= 'Z') out += `_${ch.toLowerCase()}`
    else if (ch === '_') out += '_0'
    else if (ch === ':') out += '_1'
    else if (ch === '.') out += '_2'
    else {
      const code = ch.charCodeAt(0)
      if (code > 255) throw new Error(`Leaf segment "${seg}" has a character outside Latin-1`)
      out += `_-${code.toString(16).padStart(2, '0')}`
    }
  }
  return out
}

function decodeSegment(s: string): string | number {
  if (s === '') throw new Error('Empty target segment')
  if (CANONICAL_INDEX.test(s)) return Number(s)
  let out = ''
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!
    if (ch === '_') {
      const n = s[i + 1]
      if (n !== undefined && n >= 'a' && n <= 'z') out += n.toUpperCase()
      else if (n === '0') out += '_'
      else if (n === '1') out += ':'
      else if (n === '2') out += '.'
      else if (n === '-') {
        const hex = s.slice(i + 2, i + 4)
        if (!/^[0-9a-f]{2}$/.test(hex)) throw new Error(`Bad escape in target segment "${s}"`)
        out += String.fromCharCode(parseInt(hex, 16))
        i += 2
      } else throw new Error(`Bad escape in target segment "${s}"`)
      i += 1
    } else out += ch
  }
  if (encodeSegment(out) !== s) throw new Error(`Target segment "${s}" is not canonical`)
  return out
}

export function encodeTarget(leaf: LeafPath): string {
  if (leaf.length === 0) throw new Error('A leaf path needs at least one segment')
  return leaf.map(encodeSegment).join('.')
}

export function decodeTarget(target: string): LeafPath {
  if (!ALPHABET.test(target)) throw new Error(`Target "${target}" is outside [a-z0-9._-]`)
  return target.split('.').map(decodeSegment)
}

type Json = Record<string | number, unknown>

export function getLeaf(root: unknown, path: LeafPath): unknown {
  let cur: unknown = root
  for (const seg of path) {
    if (cur === null || typeof cur !== 'object') return undefined
    cur = (cur as Json)[seg]
  }
  return cur
}

/** Immutable set: copies the objects and arrays along the path, shares the rest. The parents must exist. */
export function setLeaf<T>(root: T, path: LeafPath, value: unknown): T {
  if (path.length === 0) return value as T
  const [head, ...rest] = path as [string | number, ...(string | number)[]]
  const parent = root as unknown as Json
  if (parent === null || typeof parent !== 'object') throw new Error(`Cannot set ${String(head)} on a non-object`)
  const child = rest.length === 0 ? value : setLeaf(parent[head], rest, value)
  if (Array.isArray(parent)) {
    const copy = parent.slice()
    copy[head as number] = child
    return copy as unknown as T
  }
  return { ...parent, [head]: child } as unknown as T
}
