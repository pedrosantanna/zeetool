import { STUB_DEFAULTS, type StyleDef } from '../params.js'

/** Catalog stub: the parameters, defaults and runtime come with the task that builds this style. */
export const ditherStyle: StyleDef = {
  id: 'dither',
  label: 'Dither',
  description: 'Cel bands in a small fixed palette with ordered dithering.',
  params: [],
  defaults: STUB_DEFAULTS,
}
