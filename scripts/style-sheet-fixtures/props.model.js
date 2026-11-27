// Street corner props for the style sheet: `params.prop` picks one of tree, bench, lamp, crate, cone, plant, kiosk.
// Chunky toy proportions, rounded edges, one palette colour per part, parts named so outlines separate them.
// Every prop stands on y = 0, centred on x/z = 0, between 0.5 and 1.6 units tall. Original design.
// No imports: `kit` is the engine's modelling kit (skills/zee-mesh).
export default function build(kit, params = {}) {
  const { THREE, palette: P } = kit
  const g = new THREE.Group()
  const prop = params.prop ?? 'tree'
  const add = (...objects) => objects.forEach((o) => g.add(o))

  if (prop === 'tree') {
    add(
      kit.mesh(new THREE.CylinderGeometry(0.1, 0.15, 0.62, 32), P.peach[600], { pos: [0, 0.31, 0], part: 'trunk' }),
      kit.sphere(0.5, P.pistachio[500], [0, 0.98, 0], { part: 'crown' }),
      kit.sphere(0.37, P.pistachio[400], [0.36, 0.84, 0.14], { part: 'crown' }),
      kit.sphere(0.34, P.pistachio[600], [-0.3, 1.2, -0.08], { part: 'crown' }),
      kit.sphere(0.3, P.pistachio[500], [0.06, 1.3, 0.12], { part: 'crown' }),
    )
  } else if (prop === 'bench') {
    const wood = P.peach[500]
    const frame = P.indigo[700]
    for (const z of [-0.13, 0.02, 0.17]) add(kit.block(1.3, 0.055, 0.13, wood, [0, 0.38, z], { bevel: 0.02, part: 'seat' }))
    for (const y of [0.62, 0.78]) add(kit.block(1.3, 0.1, 0.045, wood, [0, y, -0.25], { bevel: 0.02, part: 'back' }))
    for (const x of [-0.55, 0.55]) {
      add(
        kit.block(0.07, 0.4, 0.46, frame, [x, 0, 0.0], { bevel: 0.025, part: 'frame' }),
        kit.block(0.07, 0.5, 0.07, frame, [x, 0.38, -0.25], { bevel: 0.025, part: 'frame' }),
        kit.block(0.1, 0.06, 0.42, frame, [x + (x < 0 ? -0.045 : 0.045), 0.52, -0.02], { bevel: 0.025, part: 'arm' }),
      )
    }
  } else if (prop === 'lamp') {
    add(
      kit.cyl(0.14, 0.17, 0.12, P.indigo[800], [0, 0.06, 0], { part: 'base' }),
      kit.cyl(0.045, 0.06, 1.42, P.indigo[700], [0, 0.78, 0], { part: 'post' }),
      kit.sphere(0.07, P.indigo[700], [0, 1.5, 0], { part: 'post' }),
      kit.block(0.46, 0.06, 0.06, P.indigo[700], [0.2, 1.46, 0], { bevel: 0.025, part: 'post' }),
      kit.roundedBox(0.26, 0.09, 0.26, 0.04, P.indigo[800], [0.46, 1.5, 0], { part: 'shade' }),
      kit.sphere(0.085, P.butter[100], [0.46, 1.4, 0], { part: 'bulb', noShadow: true }),
      kit.cyl(0.07, 0.07, 0.04, P.butter[300], [0, 0.3, 0], { part: 'band' }),
    )
  } else if (prop === 'crate') {
    const S = 0.62
    const body = P.butter[300]
    const wood = P.peach[600]
    add(kit.roundedBox(S - 0.05, S - 0.05, S - 0.05, 0.02, body, [0, S / 2, 0], { part: 'body' }))
    const t = 0.07
    const o = S / 2 + 0.005
    // Frame strips and a diagonal brace on the four side faces.
    for (const [ry, off] of [[0, 0], [Math.PI / 2, 0], [Math.PI, 0], [-Math.PI / 2, 0]]) {
      const face = new THREE.Group()
      face.position.y = S / 2
      face.rotation.y = ry
      const z = o + off
      for (const x of [-1, 1]) face.add(kit.box(t, S, 0.05, wood, [x * (S / 2 - t / 2), 0, z], { bevel: 0.015, part: 'frame' }))
      for (const y of [-1, 1]) face.add(kit.box(S - 2 * t, t, 0.05, wood, [0, y * (S / 2 - t / 2), z], { bevel: 0.015, part: 'frame' }))
      const inner = S - 2 * t
      const brace = kit.box(Math.hypot(inner, inner) + 0.03, 0.06, 0.04, wood, [0, 0, z - 0.004], { bevel: 0.012, part: 'frame' })
      brace.rotation.z = Math.PI / 4
      face.add(brace)
      g.add(face)
    }
    add(kit.roundedBox(S, 0.05, S, 0.02, wood, [0, S - 0.015, 0], { part: 'frame' }))
  } else if (prop === 'cone') {
    const rb = 0.2, rt = 0.04, h = 0.66, y0 = 0.07
    const r = (y) => rb + (rt - rb) * ((y - y0) / h)
    add(
      kit.roundedBox(0.52, 0.07, 0.52, 0.03, P.indigo[700], [0, 0.035, 0], { part: 'base' }),
      kit.cyl(rt, rb, h, P.peach[300], [0, y0 + h / 2, 0], { part: 'cone' }),
    )
    const sy = y0 + 0.3
    const sh = 0.12
    add(kit.cyl(r(sy + sh / 2) + 0.008, r(sy - sh / 2) + 0.008, sh, P.biscuit.card, [0, sy, 0], { part: 'stripe' }))
    add(kit.cyl(rt * 0.8, rt, 0.04, P.peach[600], [0, y0 + h + 0.015, 0], { part: 'tip' }))
  } else if (prop === 'plant') {
    add(
      kit.cyl(0.24, 0.17, 0.34, P.peach[400], [0, 0.17, 0], { part: 'pot' }),
      kit.cyl(0.265, 0.265, 0.07, P.peach[500], [0, 0.345, 0], { part: 'rim' }),
      kit.cyl(0.22, 0.22, 0.02, P.butter[800], [0, 0.375, 0], { part: 'soil' }),
    )
    const leaf = [P.pistachio[500], P.pistachio[400], P.pistachio[600]]
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.3
      const tilt = 0.5 + (i % 3) * 0.16
      const len = 0.46 + (i % 2) * 0.12
      const l = kit.sphere(0.12, leaf[i % 3], [0, 0, 0], { part: 'leaves', seg: 24 })
      l.scale.set(0.55, len / 0.12 / 2, 0.22)
      const pivot = new THREE.Group()
      pivot.position.set(0, 0.38, 0)
      pivot.rotation.set(0, a, 0)
      const lean = new THREE.Group()
      lean.rotation.z = -tilt
      l.position.y = len / 2 - 0.04
      lean.add(l)
      pivot.add(lean)
      g.add(pivot)
    }
    add(kit.sphere(0.07, P.butter[300], [0.02, 0.58, 0.02], { part: 'bud' }))
  } else if (prop === 'kiosk') {
    const W = 1.3, D = 0.85, H = 0.98
    add(
      kit.block(W, H, D, P.lavender[400], [0, 0, 0], { bevel: 0.05, part: 'body' }),
      kit.block(W + 0.12, 0.1, D + 0.12, P.indigo[700], [0, H, 0], { bevel: 0.04, part: 'roof' }),
      kit.block(W + 0.04, 0.1, D + 0.04, P.indigo[800], [0, 0, 0], { bevel: 0.03, part: 'plinth' }),
      // Service window and counter on the front (+z).
      kit.box(0.92, 0.4, 0.02, P.indigo[900], [0, 0.66, D / 2 + 0.002], { part: 'window' }),
      kit.block(1.1, 0.06, 0.26, P.peach[300], [0, 0.4, D / 2 + 0.1], { bevel: 0.02, part: 'counter' }),
      kit.block(0.36, 0.05, 0.24, P.biscuit.card, [-0.28, 0.46, D / 2 + 0.1], { bevel: 0.012, part: 'news1' }),
      kit.block(0.3, 0.05, 0.22, P.butter[100], [-0.24, 0.51, D / 2 + 0.1], { bevel: 0.012, part: 'news2' }),
      kit.block(0.18, 0.18, 0.14, P.indigo[300], [0.3, 0.46, D / 2 + 0.1], { bevel: 0.03, part: 'jar' }),
      // Sign on the roof.
      kit.block(0.9, 0.24, 0.07, P.butter[100], [0, H + 0.1, 0.1], { bevel: 0.03, part: 'sign' }),
      kit.block(0.5, 0.045, 0.02, P.indigo[800], [-0.1, H + 0.2, 0.15], { part: 'text' }),
      kit.block(0.32, 0.045, 0.02, P.indigo[800], [-0.19, H + 0.12, 0.15], { part: 'text' }),
      kit.block(0.1, 0.1, 0.02, P.peach[400], [0.3, H + 0.14, 0.15], { part: 'logo' }),
    )
    // Striped awning above the window, slanting down toward the front.
    const awning = new THREE.Group()
    awning.position.set(0, 0.97, D / 2 + 0.02)
    awning.rotation.x = 0.5
    const n = 7
    const w = (W + 0.1) / n
    for (let i = 0; i < n; i++) {
      awning.add(
        kit.box(w, 0.045, 0.44, i % 2 ? P.biscuit.card : P.peach[400], [(i - (n - 1) / 2) * w, 0, 0.2], { bevel: 0.012, part: i % 2 ? 'stripeB' : 'stripeA' }),
      )
    }
    g.add(awning)
  }
  return g
}
