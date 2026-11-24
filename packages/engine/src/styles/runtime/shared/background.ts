import { Color } from 'three'
import { clamp, cos, dot, float, length, mix, pow, screenSize, screenUV, select, sin, uniform, vec2, vec3 } from 'three/tsl'
import { BACKGROUND_KINDS, type BackgroundKind, type StyleParamValues } from '../../params.js'
import type { AnyNode } from '../types.js'

export interface BackgroundSettings {
  kind: BackgroundKind
  /** #rrggbb: solid colour, gradient start (top / centre) or zenith. */
  color: string
  /** #rrggbb: gradient end (bottom / edge) or horizon. */
  color2: string
  /** Linear gradient direction in degrees (0 = top to bottom, 90 = left to right). */
  angle: number
}

/**
 * A background node with every kind behind uniforms (switching kind or colour never rebuilds): solid, linear and
 * radial screen-space gradients, and a sky (zenith → horizon, eased toward the horizon). Colours mix in linear space.
 * Give `node` to the runtime's `backgroundNode`; the binding leaves it out of transparent renders.
 */
export class StyleBackground {
  readonly node: AnyNode
  private readonly kind = uniform(0)
  private readonly a = uniform(new Color())
  private readonly b = uniform(new Color())
  private readonly angle = uniform(0)

  constructor(settings: Partial<BackgroundSettings> = {}) {
    const uv = screenUV
    const aspect = screenSize.x.div(screenSize.y)
    const dir = vec2(sin(this.angle), cos(this.angle))
    const tLinear = clamp(dot(uv.sub(0.5), dir).add(0.5), 0, 1)
    const tRadial = clamp(length(uv.sub(0.5).mul(vec2(aspect, 1))).div(0.75), 0, 1)
    const tSky = pow(clamp(uv.y, 0, 1), float(1.6))
    const t = select(this.kind.lessThan(0.5), float(0), select(this.kind.lessThan(1.5), tLinear, select(this.kind.lessThan(2.5), tRadial, tSky)))
    this.node = vec3(mix(this.a, this.b, t))
    this.set({ kind: 'solid', color: '#ffffff', color2: '#ffffff', angle: 0, ...settings })
  }

  set(s: Partial<BackgroundSettings>): void {
    if (s.kind !== undefined) this.kind.value = Math.max(0, BACKGROUND_KINDS.indexOf(s.kind))
    if (s.color !== undefined) (this.a.value as Color).set(s.color)
    if (s.color2 !== undefined) (this.b.value as Color).set(s.color2)
    if (s.angle !== undefined) this.angle.value = (s.angle * Math.PI) / 180
  }

  /** Reads `background.kind`, `background.color`, `background.color2` and `background.angle` from the values. */
  update(values: StyleParamValues): void {
    const kind = values['background.kind']
    const s: Partial<BackgroundSettings> = {}
    if (typeof kind === 'string' && (BACKGROUND_KINDS as readonly string[]).includes(kind)) s.kind = kind as BackgroundKind
    if (typeof values['background.color'] === 'string') s.color = values['background.color']
    if (typeof values['background.color2'] === 'string') s.color2 = values['background.color2']
    else if (typeof values['background.color'] === 'string') s.color2 = values['background.color']
    if (typeof values['background.angle'] === 'number') s.angle = values['background.angle']
    this.set(s)
  }
}
