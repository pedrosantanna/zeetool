// A stylized character bust for the style sheet: sweater shoulders with a collar, a tall rounded-block head with a
// big nose, a moustache and round glasses, ears and a beanie. About 1.2 units tall, standing on y = 0, facing +z.
// Original design. Parts carry surface tags (`skin`, `hair`, `garment`, `accessory`) through the kit `part` option.
// No imports: `kit` is the engine's modelling kit (skills/zee-mesh).
export default function build(kit, params = {}) {
  const { THREE, palette: P } = kit
  const g = new THREE.Group()
  const add = (...objects) => objects.forEach((o) => g.add(o))

  const skin = P.peach[300]
  const skinShade = P.peach[400]
  const hair = P.peach[800]
  const sweater = P.indigo[600]
  const collar = P.lavender[200]
  const beanie = P.pistachio[500]
  const beanieCuff = P.pistachio[600]
  const frame = P.indigo[900]

  // Torso: wide shoulders with soft slopes, plus two rounded arm caps so the silhouette does not end in a box.
  const torsoH = 0.36
  add(
    kit.block(0.92, torsoH, 0.5, sweater, [0, 0, 0], { bevel: 0.15, seg: 8, part: 'garment:sweater' }),
  )
  // Collar ring and neck.
  const ring = kit.mesh(new THREE.TorusGeometry(0.155, 0.05, 20, 48), collar, { pos: [0, torsoH - 0.005, 0], rot: [Math.PI / 2, 0, 0], part: 'garment:collar' })
  ring.scale.set(1, 1.05, 1)
  add(ring)
  add(kit.cyl(0.115, 0.125, 0.2, skinShade, [0, torsoH + 0.05, 0], { part: 'skin:neck' }))

  // Head: tall rounded block.
  const headW = 0.54, headH = 0.6, headD = 0.5
  const headY = torsoH + 0.1 + headH / 2 // centre
  const front = headD / 2
  add(kit.roundedBox(headW, headH, headD, 0.11, skin, [0, headY, 0], { seg: 8, part: 'skin' }))

  // Ears.
  for (const s of [-1, 1]) {
    add(
      kit.roundedBox(0.06, 0.13, 0.09, 0.025, skin, [s * (headW / 2 + 0.018), headY - 0.02, -0.01], { part: 'skin' }),
    )
  }

  // Big nose.
  const nose = kit.sphere(0.1, skin, [0, headY - 0.06, front + 0.045], { seg: 32, part: 'skin' })
  nose.scale.set(0.82, 1.25, 1.05)
  add(nose)

  // Moustache: two curled lobes under the nose.
  for (const s of [-1, 1]) {
    const m = kit.roundedBox(0.15, 0.06, 0.07, 0.028, hair, [s * 0.082, headY - 0.17, front + 0.03], { part: 'hair:moustache' })
    m.rotation.z = s * 0.28
    add(m)
  }
  add(kit.roundedBox(0.09, 0.03, 0.04, 0.012, P.peach[600], [0, headY - 0.235, front + 0.002], { part: 'skin:lip' }))

  // Round glasses: torus rims, flat lenses, a bridge and temple arms to the ears.
  const gz = front + 0.02
  const gy = headY + 0.06
  for (const s of [-1, 1]) {
    add(
      kit.mesh(new THREE.TorusGeometry(0.088, 0.016, 16, 48), frame, { pos: [s * 0.165, gy, gz], part: 'accessory:glasses' }),
      kit.disc(0.088, 0.008, P.indigo[100], [s * 0.165, gy, gz], 'z', { part: 'accessory:lens', noShadow: true }),
      kit.block(0.032, 0.02, 0.3, frame, [s * (headW / 2 + 0.002), gy - 0.01, front - 0.14], { part: 'accessory:glasses' }),
      kit.block(0.05, 0.02, 0.02, frame, [s * 0.255, gy - 0.01, gz - 0.008], { part: 'accessory:glasses' }),
    )
    // Eyebrow above the rim.
    const brow = kit.roundedBox(0.15, 0.04, 0.045, 0.018, hair, [s * 0.165, gy + 0.135, front + 0.015], { part: 'hair:brow' })
    brow.rotation.z = s * -0.12
    add(brow)
  }
  add(kit.cyl(0.011, 0.011, 0.08, frame, [0, gy + 0.03, gz], { rot: [0, 0, Math.PI / 2], part: 'accessory:glasses' }))

  // Side hair under the beanie.
  for (const s of [-1, 1]) add(kit.roundedBox(0.05, 0.2, 0.22, 0.02, hair, [s * (headW / 2 - 0.005), headY + 0.17, -0.12], { part: 'hair' }))

  // Beanie: a snug rounded cap, a folded cuff and a pompom.
  const capY = headY + headH / 2 - 0.02
  add(
    kit.roundedBox(headW + 0.04, 0.2, headD + 0.04, 0.09, beanie, [0, capY + 0.1, 0], { seg: 8, part: 'garment:cap' }),
    kit.roundedBox(headW + 0.075, 0.1, headD + 0.075, 0.04, beanieCuff, [0, capY - 0.02, 0], { seg: 6, part: 'garment:cuff' }),
    kit.sphere(0.075, P.butter[100], [0, capY + 0.235, 0], { seg: 32, part: 'garment:pompom' }),
  )
  return g
}
