import { backgroundParams, boolParam, colorParam, floorParams, numParam, shadowParams, type StyleDef } from '../params.js'

/** Default line ink (S07: a cobalt ballpoint/marker blue). */
export const SKETCH_INK = '#1A5FE4'
/** Default wash the tint fills are mixed from (a lighter, slightly cyan cobalt, like the reference's marker tint). */
export const SKETCH_WASH = '#3A8CF0'
export const SKETCH_PAPER = '#FFFFFF'

const KEY = { azimuth: 35, elevation: 40 }

/**
 * One-ink construction sketch (S07; S12 through the `layout` preset). Four layers of one ink on paper: tint fills
 * chosen by face orientation to the key light (paper on faces toward it, a light tint on faces toward the sky, a mid
 * tint on faces away; flat on flat faces, two steps on curved ones), flat cast shadows in the shadow tint on the
 * ground and on the objects, and the line in three weights: a heavy silhouette, thinner interior and crease lines
 * (screen space, slightly wobbly) and hairline construction lines built from the meshes' straight feature edges,
 * each extended past its corners (some much further as guides). The albedo only modulates: a dark part sits one step
 * darker, a texture shows as a tint variation. The fills can sit a pixel or two off the lines (misregistration).
 */
export const sketchStyle: StyleDef = {
  id: 'sketch',
  label: 'Sketch',
  description: 'One-ink construction sketch: tinted tone fills under thick-thin lines that overshoot.',
  defaults: {
    background: { color: SKETCH_PAPER, dark: SKETCH_INK },
    light: { ...KEY, followCamera: false },
    shadow: 'flat',
    outline: { enabled: false, width: 2, crease: 35, color: SKETCH_INK },
  },
  params: [
    colorParam('material', 'ink', 'Ink', SKETCH_INK, { primary: true, description: 'Colour of every line.' }),
    colorParam('material', 'wash', 'Wash', SKETCH_WASH, { description: 'Colour the tint fills are mixed from (100% tint); paper is 0%.' }),
    numParam('material', 'light', 'Light tint', 0.5, 0, 1, 0.01, { primary: true, description: 'Tint of faces turned toward the sky / half toward the light.' }),
    numParam('material', 'mid', 'Mid tint', 0.8, 0, 1, 0.01, { primary: true, description: 'Tint of faces turned away from the light.' }),
    numParam('material', 'dark', 'Dark tint', 0.6, 0, 1, 0.01, { description: 'One step below the mid tint (dark parts in shade): mixed from the mid tint toward the ink.' }),
    numParam('material', 'lit', 'Paper threshold', 0.35, -1, 1, 0.01, { description: 'Faces whose light score is above this stay paper.' }),
    numParam('material', 'shade', 'Shade threshold', 0.02, -1, 1, 0.01, { description: 'Faces whose light score is below this take the mid tint.' }),
    numParam('material', 'sky', 'Top-face tint', 0.45, 0, 1, 0.01, { description: 'Pushes faces that look up into the light tint (light score minus this × up-facing).' }),
    numParam('material', 'albedo', 'Albedo steps', 1, 0, 2, 0.05, { description: 'Steps darker a part below the dark threshold sits (0 ignores the albedo).' }),
    numParam('material', 'albedoThreshold', 'Dark threshold', 0.42, 0, 1, 0.01, { description: 'Perceived lightness below which a part (or texel) counts as dark.' }),
    numParam('material', 'texture', 'Texture tint', 0.25, 0, 1, 0.01, { description: 'Continuous tint from the source lightness on top of the steps (keeps textures readable).' }),
    numParam('light:key', 'azimuth', 'Light azimuth', KEY.azimuth, -180, 180, 1, { unit: 'deg', primary: true }),
    numParam('light:key', 'elevation', 'Light elevation', KEY.elevation, 1, 90, 1, { unit: 'deg', description: 'Lower is a longer cast shadow.' }),
    boolParam('light:key', 'follow', 'Light follows camera', false),
    boolParam('light:key', 'shadow', 'Self shadows', true, { description: 'Parts cast flat shadows on each other in the shadow tint.' }),
    numParam('light:key', 'softness', 'Shadow softness', 0, 0, 1, 0.01, { description: 'Edge of the self shadows (shadow-map blur); a sketch keeps it crisp.' }),
    ...shadowParams({ type: 'flat', strength: 0.8 }, ['flat', 'none']),
    ...backgroundParams({ color: SKETCH_PAPER, dark: SKETCH_INK }, [], ['color']),
    ...floorParams({ on: false, color: '#E6E6E6', fade: 0 }),
    numParam('post:line', 'silhouette', 'Silhouette width', 5, 0, 12, 0.1, { unit: 'px', primary: true, description: 'Heavy outer contour against the paper.' }),
    numParam('post:line', 'inner', 'Inner line width', 2.2, 0, 6, 0.05, { unit: 'px', description: 'Lines between parts, creases and depth jumps.' }),
    numParam('post:line', 'crease', 'Crease angle', 35, 1, 180, 1, { unit: 'deg', description: 'Normals meeting at this angle or more draw an inner line.' }),
    boolParam('post:line', 'depth', 'Depth lines', true, { description: 'Inner line where a part passes in front of itself.' }),
    numParam('post:line', 'pressure', 'Pressure', 0.3, 0, 1, 0.01, { description: 'Swing of the silhouette weight along the stroke.' }),
    numParam('post:line', 'wobble', 'Wobble', 0.9, 0, 4, 0.05, { unit: 'px', description: 'Hand wobble of the screen-space lines.' }),
    numParam('post:line', 'wobbleScale', 'Wobble length', 70, 10, 400, 1, { unit: 'px', description: 'Length of one wobble along a line.' }),
    numParam('post:line', 'restroke', 'Re-stroke', 0.4, 0, 1, 0.01, { description: 'Share of the contour drawn a second time, thinner and slightly off the first stroke.' }),
    numParam('post:line', 'restrokeOffset', 'Re-stroke offset', 2.5, 0, 8, 0.1, { unit: 'px' }),
    numParam('post:print', 'offset', 'Fill offset', 2, 0, 6, 0.1, { unit: 'px', description: 'Misregistration of the tint fills against the lines.' }),
    numParam('post:print', 'angle', 'Fill offset angle', -35, -180, 180, 1, { unit: 'deg' }),
    numParam('post:print', 'drift', 'Fill drift', 1.5, 0, 6, 0.1, { unit: 'px', description: 'Slow variation of the offset across the page, so fills stop short of or cross the line in places.' }),
    numParam('post:construction', 'amount', 'Construction lines', 0.85, 0, 1, 0.01, { primary: true, description: 'Share of the straight feature edges drawn as hairlines that overshoot their corners (0 is off).' }),
    numParam('post:construction', 'overshoot', 'Overshoot', 0.18, 0, 1, 0.01, { description: 'Extension past each corner, as a fraction of the edge length (varies per line).' }),
    numParam('post:construction', 'width', 'Hairline width', 1.1, 0.2, 3, 0.05, { unit: 'px' }),
    numParam('post:construction', 'opacity', 'Hairline opacity', 0.85, 0, 1, 0.01),
    numParam('post:construction', 'crease', 'Edge angle', 50, 5, 180, 1, { unit: 'deg', description: 'Fold angle (summed across a bevel) above which a straight mesh edge is a construction edge.' }),
    numParam('post:construction', 'minLength', 'Shortest edge', 0.1, 0, 0.5, 0.005, { description: 'Straight edges shorter than this fraction of the mesh size draw no construction line (curved forms get few).' }),
    numParam('post:construction', 'guides', 'Guide lines', 0.2, 0, 1, 0.01, { description: 'Share of construction lines extended much further as guides.' }),
    numParam('post:construction', 'guideLength', 'Guide length', 0.7, 0, 3, 0.01, { description: 'Extension of a guide past each corner, as a fraction of the edge length.' }),
    numParam('post:construction', 'centres', 'Centre lines', 0.5, 0, 1, 0.01, { description: 'Share of the faces between two parallel edges that get a centre line.' }),
    numParam('post:construction', 'guideOpacity', 'Guide opacity', 0.45, 0, 1, 0.01),
    numParam('post:construction', 'jitter', 'Jitter', 1, 0, 6, 0.05, { unit: 'px', description: 'Each end of a hairline sits this far off the edge at most (hand-placed lines).' }),
    numParam('post:construction', 'taper', 'Taper', 0.3, 0, 1, 0.01, { description: 'Fades the tips of the hairlines (fraction of their half length).' }),
    numParam('post:construction', 'seed', 'Seed', 1, 0, 999, 1, { integer: true, description: 'Picks which edges draw, their overshoot and jitter.' }),
  ],
  presets: [
    {
      id: 'layout',
      label: 'Layout',
      description: 'Grey layout drawing (S12): thin even dark-grey line, white lit faces and tops, light grey shade faces, flat mid-grey cast shadows on white.',
      params: {
        'material.ink': '#4A4A4A',
        'material.wash': '#4A4A4A',
        'material.light': 0.26,
        'material.mid': 0.27,
        'material.dark': 0.25,
        'material.sky': 0.2,
        'material.albedo': 0.6,
        'material.texture': 0.15,
        'light:key.azimuth': -40,
        'light:key.elevation': 45,
        'shadow.strength': 0.4,
        'post:line.silhouette': 1.6,
        'post:line.inner': 1.4,
        'post:line.pressure': 0.1,
        'post:line.wobble': 0.6,
        'post:line.restroke': 0.15,
        'post:print.offset': 0,
        'post:print.drift': 0.5,
        'post:construction.amount': 0,
        'post:construction.overshoot': 0,
        'post:construction.guides': 0,
        'post:construction.centres': 0,
      },
    },
  ],
}
