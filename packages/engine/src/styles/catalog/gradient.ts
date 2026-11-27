import { backgroundParams, colorParam, floorParams, lightParams, numParam, outlineParams, shadowParams, type StyleDef, type StyleLightSpec } from '../params.js'
import { hueRampParams, rampCoordinateParams, rampNormalParam } from '../runtime/gradient/params.js'

const LIGHTS: StyleLightSpec[] = [
  // A broad soft light from above: only the low-contrast shading and (in `soft` shadow mode) the shadow come from it.
  { id: 'key', label: 'Top light', kind: 'soft', color: '#fff3e2', intensity: 1, azimuth: 25, elevation: 80, softness: 1, shadow: true },
]

/**
 * Hand-painted gradients (reference S11, a tree set on a brown floor): every object carries its own top-to-bottom ramp
 * with a hue shift (lighter and warmer at the top, darker and cooler at the bottom), lit by a soft top light with a
 * faint warm bounce under overhangs, no specular, no outline; a soft dark ellipse under each object on a mid-dark warm
 * floor that fills the frame. The texture map and vertex colours stay the albedo the ramp works on.
 */
export const gradientStyle: StyleDef = {
  id: 'gradient',
  label: 'Gradient',
  description: 'Hand-painted gradients: hue-shifted top-to-bottom ramps and soft blob shadows.',
  lights: LIGHTS,
  defaults: {
    background: { color: '#7a4d3a', dark: '#3a2118' },
    light: { azimuth: 25, elevation: 80, followCamera: false },
    shadow: 'contact',
    outline: { enabled: false, width: 1, crease: 35, color: '#2a140e' },
  },
  params: [
    ...rampCoordinateParams({ space: 'object', span: 0, midpoint: 0.5, curve: 1 }),
    rampNormalParam(0.6, true),
    ...hueRampParams({ topShift: 28, bottomShift: 32, warmHue: 70, coolHue: 300, topLight: 0.12, bottomLight: 0.13, topChroma: 1.2, bottomChroma: 1.25 }, ['topShift', 'bottomShift', 'topLight', 'bottomLight']),
    numParam('material', 'shade', 'Top light contrast', 0.36, 0, 1, 0.01, { primary: true, description: 'How much the soft top light darkens surfaces turned away from it (the ramp carries most of the shading).' }),
    numParam('material', 'wrap', 'Light wrap', 0.7, 0, 1, 0.01, { description: 'Wraps the light around the form: 1 is the broadest, smoothest Lambert.' }),
    numParam('material', 'contact', 'Floor contact', 0.4, 0, 1, 0.01, { description: 'Darkens a narrow band of every object where it meets the floor (ambient occlusion at the contact).' }),
    numParam('material', 'contactWidth', 'Contact width', 0.06, 0.005, 0.5, 0.005, { description: 'Height of the contact band, relative to the content height.' }),
    colorParam('material', 'bounceColor', 'Bounce colour', '#ffa05c', { description: 'Warm light bounced up from the floor onto downward-facing surfaces.' }),
    numParam('material', 'bounce', 'Bounce', 0.2, 0, 1, 0.01, { primary: true, description: 'Strength of the bounce on the lower edges of the forms.' }),
    ...lightParams(LIGHTS[0]!, ['azimuth', 'elevation']),
    ...shadowParams({ type: 'contact', strength: 0.7 }, ['contact', 'soft', 'none'], ['type', 'strength']),
    colorParam('shadow', 'color', 'Shadow colour', '#3a1e14', { description: 'Dark tone in the floor hue; it multiplies into the floor, never grey.' }),
    numParam('shadow', 'size', 'Shadow size', 1.3, 0.3, 3, 0.01, { description: 'Blob radius relative to the object footprint (contact mode).' }),
    numParam('shadow', 'softness', 'Shadow softness', 0.55, 0, 1, 0.01, { description: 'Edge falloff of the blob: 0 is a crisp ellipse, 1 a haze (contact mode).' }),
    ...backgroundParams({ color: '#7a4d3a', dark: '#3a2118' }, [], ['color']),
    ...floorParams({ on: true, color: '#7a4d3a', fade: 0 }, ['floorColor']),
    ...outlineParams({ enabled: false, width: 1, crease: 35, color: '#2a140e' }),
  ],
}
