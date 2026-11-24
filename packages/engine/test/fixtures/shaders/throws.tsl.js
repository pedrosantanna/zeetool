export const params = [{ key: 'color', label: 'Color', type: 'color', default: '#ffffff' }]
export default function create() {
  throw new Error('factory exploded')
}
