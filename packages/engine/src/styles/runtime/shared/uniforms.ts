import { Color } from 'three'
import { uniform } from 'three/tsl'
import type { UniformNode } from 'three/webgpu'
import { type StyleParamDef, styleParamId, type StyleParamValues } from '../../params.js'

/**
 * Generic parameter plumbing: one uniform per parameter of a style, created once and written on every `update`, so
 * changing a value never rebuilds a material or the post graph. Numbers and booleans (0/1) are floats, colours are
 * linear `Color` uniforms (the #rrggbb value is sRGB), selects are the option index as a float.
 */
export class StyleUniforms {
  private readonly floats = new Map<string, UniformNode<'float'>>()
  private readonly colors = new Map<string, UniformNode<'color'>>()
  private readonly defs = new Map<string, StyleParamDef>()

  constructor(defs: readonly StyleParamDef[], values: StyleParamValues = {}) {
    for (const d of defs) {
      const id = styleParamId(d)
      this.defs.set(id, d)
      if (d.type === 'color') this.colors.set(id, uniform(new Color()) as unknown as UniformNode<'color'>)
      else this.floats.set(id, uniform(0) as unknown as UniformNode<'float'>)
    }
    this.write(values)
  }

  /** Float uniform of a number, boolean (0/1) or select (option index) parameter. Throws for an unknown id. */
  float(id: string): UniformNode<'float'> {
    const u = this.floats.get(id)
    if (!u) throw new Error(`No float parameter "${id}"`)
    return u
  }

  /** Linear colour uniform of a colour parameter. Throws for an unknown id. */
  color(id: string): UniformNode<'color'> {
    const u = this.colors.get(id)
    if (!u) throw new Error(`No colour parameter "${id}"`)
    return u
  }

  has(id: string): boolean {
    return this.defs.has(id)
  }

  /** Writes every value (missing ids keep the parameter default). */
  write(values: StyleParamValues): void {
    for (const [id, d] of this.defs) {
      const v = values[id] ?? d.default
      if (d.type === 'color') (this.colors.get(id)!.value as Color).set(typeof v === 'string' ? v : String(d.default))
      else if (d.type === 'select') {
        const i = (d.options ?? []).findIndex((o) => o.value === v)
        this.floats.get(id)!.value = Math.max(0, i)
      } else this.floats.get(id)!.value = typeof v === 'boolean' ? (v ? 1 : 0) : Number(v)
    }
  }
}
