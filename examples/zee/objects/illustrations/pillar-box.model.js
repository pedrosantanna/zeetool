// A pillar box: a red cylinder on a black plinth band, a slightly overhanging domed cap with a rim,
// a dark posting slot under a little hood, a plain white plate where the collection times go and a
// small door outline. The red is the palette's destructive red, as in the telephone box. No idle.
//
// Zee Tool model module, ported from the Snuffle illustration library (the maintainer's own work).
// No imports: `kit` is the engine's modelling kit and `kit.THREE` is three.js core (skills/zee-mesh).
export default function build(kit, params = {}) {
  const { THREE, palette: P } = kit;

  // --- Inlined from the reference phonebox.js (model modules cannot import) ---
  const phoneboxModule = (() => {
    const RED = '#BA2B28';
    const W = 0.9; // body width (m)

    function parts(THREE, P, simple) {
      const k = kit;
      const glass = P.indigo[100], white = P.biscuit.card;
      const plinth = k.block(W + 0.1, 0.1, W + 0.1, RED, [0, 0, 0]);
      const body = k.block(W, 1.86, W, RED, [0, 0.1, 0]);

      // One glazed face, drawn on +z and turned into place: glass standing proud of the body and,
      // in the full model, three columns and six rows of panes.
      const gw = 0.62, gh = 1.36, gy = 0.34, z = W / 2;
      function face(rotY, door) {
        const id = `grid${rotY}`;
        const f = k.group([k.block(gw, gh, 0.02, glass, [0, gy, z + 0.01])]);
        if (!simple) {
          for (let i = 1; i < 3; i++) f.add(k.block(0.03, gh, 0.02, RED, [-gw / 2 + gw / 3 * i, gy, z + 0.03], { part: id }));
          for (let i = 1; i < 6; i++) f.add(k.block(gw, 0.03, 0.02, RED, [0, gy + gh / 6 * i - 0.015, z + 0.03], { part: id }));
          if (door) f.add(k.block(0.03, 0.14, 0.03, P.indigo[900], [gw / 2 + 0.05, 0.96, z + 0.015]));
        }
        f.rotation.y = rotY;
        return f;
      }
      const glazing = simple ? [face(0), face(Math.PI / 2)] : [face(0, true), face(Math.PI / 2), face(-Math.PI / 2)];

      const SW = W + 0.04;
      const sign = k.group([k.block(SW, 0.22, SW, RED, [0, 1.96, 0])]);
      [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(r => {
        const s = k.block(0.66, 0.11, 0.015, white, [0, 2.015, SW / 2 + 0.0075], { part: 'strip' });
        const h = k.group([s]); h.rotation.y = r; sign.add(h);
      });
      const cornice = k.block(W + 0.12, 0.05, W + 0.12, RED, [0, 2.18, 0]);

      // Roof: two half cylinders crossing at right angles, flattened into segmental arches.
      const R = (W + 0.1) / 2, L = W + 0.1;
      const gx = new THREE.CylinderGeometry(R, R, L, 64, 1, false, 0, Math.PI); gx.rotateZ(Math.PI / 2);
      const gz = new THREE.CylinderGeometry(R, R, L, 64, 1, false, Math.PI / 2, Math.PI); gz.rotateX(Math.PI / 2);
      const roof = k.group([
        k.mesh(gx, RED, { pos: [0, 2.23, 0], scale: [1, 0.44, 1], part: 'roof' }),
        k.mesh(gz, RED, { pos: [0, 2.23, 0], scale: [1, 0.44, 1], part: 'roof' }),
      ]);
      const crowns = k.group([
        k.disc(0.06, 0.02, P.butter[400], [0, 2.33, L / 2 + 0.01], 'z', { part: 'crown' }),
        k.disc(0.06, 0.02, P.butter[400], [L / 2 + 0.01, 2.33, 0], 'x', { part: 'crown' }),
        k.disc(0.06, 0.02, P.butter[400], [0, 2.33, -L / 2 - 0.01], 'z', { part: 'crown' }),
        k.disc(0.06, 0.02, P.butter[400], [-L / 2 - 0.01, 2.33, 0], 'x', { part: 'crown' }),
      ]);
      return { plinth, body, glazing, sign, cornice, roof, crowns };
    }

    function buildMini(THREE, P) {
      const p = parts(THREE, P, true);
      return kit.mini([p.plinth, p.body, ...p.glazing, p.sign, p.cornice, p.roof]);
    }

    return { buildMini, RED };
  })();

  const { RED } = phoneboxModule;
  function parts(THREE, P, simple) {
    const k = kit;
    const R = 0.28, H = 1.2;
    const plinth = k.cyl(R + 0.01, R + 0.02, 0.12, P.indigo[900], [0, 0.06, 0]);
    const body = k.cyl(R, R, H - 0.12, RED, [0, 0.12 + (H - 0.12) / 2, 0]);
    const cap = k.group([
      k.cyl(R + 0.04, R + 0.04, 0.05, RED, [0, H + 0.025, 0], { part: 'cap' }),
      k.lathe([[R + 0.02, 0], [R - 0.02, 0.08], [R * 0.6, 0.15], [0, 0.18]], RED, [0, H + 0.05, 0], { part: 'cap' }),
    ]);
    // Front details sit on the curved face towards +z.
    const z = R;
    const slot = k.group([
      k.box(0.26, 0.04, 0.12, RED, [0, H - 0.12, z - 0.01], { part: 'hood' }),
      k.box(0.22, 0.035, 0.08, P.biscuit.fg, [0, H - 0.165, z - 0.02]),
    ]);
    // Plate and door: thin curved shells just proud of the body.
    const shell = (r, h, a, hex, y) => k.mesh(new THREE.CylinderGeometry(r, r, h, 48, 1, false, -a / 2, a), hex, { pos: [0, y, 0] });
    const plate = shell(R + 0.008, 0.11, 0.6, P.biscuit.card, H - 0.3);
    const door = shell(R + 0.005, 0.42, 1.2, RED, 0.62);
    return simple ? { plinth, body, cap, slot } : { plinth, body, cap, slot, plate, door };
  }

  function buildMini(THREE, P) {
    const p = parts(THREE, P, true);
    return kit.mini([p.plinth, p.body, p.cap, p.slot]);
  }

  const model = {
    id: 'pillarbox',
    name: { en: 'Pillar box', pt: 'Caixa de correio' },
    build(THREE, P) {
      const g = new THREE.Group();
      const p = parts(THREE, P, false);
      return { group: g, parts: kit.collect(g, [
        [p.plinth, 0], [p.body, 0.1], [p.cap, 0.22], [p.door, 0.32], [p.slot, 0.4], [p.plate, 0.48],
      ]) };
    },
  };

  // Zee contract: return the group; parts carry userData.entryDelay, the root carries userData.idle(root, t).
  const built = model.build(THREE, P);
  for (const { object, delay } of built.parts) object.userData.entryDelay = delay;
  if (built.ground !== undefined) built.group.userData.groundY = built.ground;
  if (model.idle) built.group.userData.idle = (root, t) => model.idle(root, t);
  return built.group;
}
