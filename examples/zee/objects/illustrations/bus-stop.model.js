// A London bus stop flag: a pole on a small base and, at the top, a white flag plate with a plain
// red ring and a bar across it, standing for the stop sign without any lettering, and a small
// timetable case lower down. The red is the telephone box's. No idle.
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
    const ink = P.indigo[800], white = P.biscuit.card;
    const base = k.cyl(0.1, 0.12, 0.06, ink, [0, 0.03, 0]);
    const pole = k.cyl(0.04, 0.04, 2.9, ink, [0, 1.45, 0]);
    // Flag: a plate on the +x side of the pole, its faces towards ±z.
    const fx = 0.3, fy = 2.5;
    const flag = k.group([
      k.box(0.5, 0.56, 0.03, white, [fx, fy, 0]),
      k.mesh(new THREE.TorusGeometry(0.15, 0.04, 16, 64), RED, { pos: [fx, fy + 0.04, 0.02], part: 'ring' }),
      k.box(0.42, 0.08, 0.02, ink, [fx, fy + 0.04, 0.035]),
    ]);
    if (!simple) flag.add(k.box(0.06, 0.06, 0.06, ink, [0.04, fy, 0], { part: 'clamp' }));
    const timetable = k.group([
      k.box(0.3, 0.4, 0.04, ink, [0.0, 1.45, 0.06], { part: 'tt' }),
      k.box(0.24, 0.32, 0.01, P.indigo[100], [0.0, 1.45, 0.085]),
    ]);
    return { base, pole, flag, timetable };
  }

  function buildMini(THREE, P) {
    const p = parts(THREE, P, true);
    return kit.mini([p.base, p.pole, p.flag]);
  }

  const model = {
    id: 'busstop',
    name: { en: 'Bus stop', pt: 'Ponto de ônibus' },
    build(THREE, P) {
      const g = new THREE.Group();
      const p = parts(THREE, P, false);
      return { group: g, parts: kit.collect(g, [[p.base, 0], [p.pole, 0.1], [p.timetable, 0.24], [p.flag, 0.34]]) };
    },
  };

  // Zee contract: return the group; parts carry userData.entryDelay, the root carries userData.idle(root, t).
  const built = model.build(THREE, P);
  for (const { object, delay } of built.parts) object.userData.entryDelay = delay;
  if (built.ground !== undefined) built.group.userData.groundY = built.ground;
  if (model.idle) built.group.userData.idle = (root, t) => model.idle(root, t);
  return built.group;
}
