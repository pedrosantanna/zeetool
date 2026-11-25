import { STUB_DEFAULTS, type StyleDef } from '../params.js'

/** Catalog stub: the parameters, defaults and runtime come with the task that builds this style. */
export const posterStyle: StyleDef = {
  id: 'poster',
  label: 'Poster',
  description: 'Hard-edge painting: three flat tones per hue, no gradients.',
  params: [],
  defaults: STUB_DEFAULTS,
}
