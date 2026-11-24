import { Color } from 'three'
import { uniform } from 'three/tsl'
import type { UniformNode } from 'three/webgpu'
import type { ParamValue } from '../schema/material.js'
import type { ParamDef } from './params.js'

/**
 * One uniform per number, color and boolean param. Booleans are `float` 0/1 uniforms (WGSL uniform
 * buffers cannot hold `bool`), so toggling them never recompiles. Texture params are not uniforms;
 * callers handle them.
 */
export interface ParamUniforms {
  color: Record<string, UniformNode<'color'>>
  num: Record<string, UniformNode<'float'>>
  /** Writes resolved values into the existing uniforms (`.value` only, no allocation for numbers). */
  write(values: Record<string, ParamValue>): void
}

export function createParamUniforms(defs: ParamDef[], values: Record<string, ParamValue>): ParamUniforms {
  const color: Record<string, UniformNode<'color'>> = {}
  const num: Record<string, UniformNode<'float'>> = {}
  for (const def of defs) {
    const v = values[def.key]
    if (def.type === 'color') color[def.key] = uniform(new Color(v as string))
    else if (def.type === 'number') num[def.key] = uniform(v as number)
    else if (def.type === 'boolean') num[def.key] = uniform(v ? 1 : 0)
  }
  return {
    color,
    num,
    write(next) {
      for (const def of defs) {
        const v = next[def.key]
        if (def.type === 'color') color[def.key]?.value.set(v as string)
        else if (def.type === 'number') {
          const u = num[def.key]
          if (u) u.value = v as number
        } else if (def.type === 'boolean') {
          const u = num[def.key]
          if (u) u.value = v ? 1 : 0
        }
      }
    },
  }
}
