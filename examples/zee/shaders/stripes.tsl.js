// zee/shaders/stripes.tsl.js — no import statements
export const base = 'standard'
export const params = [
  { key: 'colorA', label: 'Color A', type: 'color', default: '#ff5a36' },
  { key: 'colorB', label: 'Color B', type: 'color', default: '#1d3557' },
  { key: 'count', label: 'Count', type: 'number', default: 8, min: 1, max: 64, integer: true },
]
export default function create({ tsl, uniforms }) {
  const { mix, step, fract, uv } = tsl
  return { colorNode: mix(uniforms.colorA, uniforms.colorB, step(0.5, fract(uv().x.mul(uniforms.count)))) }
}
