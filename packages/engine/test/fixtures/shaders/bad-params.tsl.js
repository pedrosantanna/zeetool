// `default` is not a #rrggbb color, so validateParamDefs rejects the declaration.
export const params = [{ key: 'tint', label: 'Tint', type: 'color', default: 'red' }]
export default function create({ uniforms }) {
  return { colorNode: uniforms.tint }
}
