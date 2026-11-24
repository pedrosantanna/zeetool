// Returns a node under a key the contract does not allow.
export default function create({ tsl }) {
  return { colourNode: tsl.color(0xff0000) }
}
