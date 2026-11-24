// A London high street corner: five shops on one block (painted fascias, brick or stucco upper floors with
// sash windows, some with awnings), a raised pavement with a kerb, a zebra crossing with Belisha beacons,
// centre-line dashes, double yellow lines, a lamp column, a K6 phone box, a pillar box, a litter bin, a bench,
// a café table outside one shop and a plane tree across the street, and a second zebra across the side street.
// People: two walk a loop round the junction on the pavements and both zebras (one with a dog, one with a bag),
// one sits on the bench, one at the café table, one waits at a shop door. The ground receives the cast shadows.
// Entry: the ground, then the shops drop in one after another, then the street furniture and the people.
// Idle: the awnings move very slightly and the people walk; with Reduce Motion everyone stands still.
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

  // --- Inlined from the reference pillarbox.js (model modules cannot import) ---
  const pillarboxModule = (() => {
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

    return { buildMini };
  })();

  // --- Inlined from the reference busstop.js (model modules cannot import) ---
  const busstopModule = (() => {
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

    return { buildMini };
  })();

  // --- Inlined from the reference litterbin.js (model modules cannot import) ---
  const litterbinModule = (() => {
    function parts(THREE, P, simple) {
      const k = kit;
      const iron = P.biscuit.darkMuted, gold = P.butter[400];
      const o = { seg: 8, rot: [0, Math.PI / 8, 0] }; // eight sides, one face towards +z
      const base = k.group([
        k.cyl(0.3, 0.32, 0.06, iron, [0, 0.03, 0], { ...o, part: 'base' }),
        k.cyl(0.26, 0.28, 0.05, iron, [0, 0.085, 0], { ...o, part: 'base' }),
      ]);
      const body = k.cyl(0.25, 0.23, 0.7, iron, [0, 0.11 + 0.35, 0], o);
      const band = k.cyl(0.262, 0.258, 0.11, gold, [0, 0.6, 0], o);
      const rims = k.group([
        k.cyl(0.258, 0.252, 0.03, iron, [0, 0.19, 0], { ...o, part: 'rim0' }),
        k.cyl(0.272, 0.272, 0.04, iron, [0, 0.83, 0], { ...o, part: 'rim1' }),
      ]);
      const opening = k.cyl(0.235, 0.235, 0.1, P.biscuit.fg, [0, 0.9, 0], o);
      const lid = k.group([
        k.cyl(0.28, 0.28, 0.04, iron, [0, 0.97, 0], { ...o, part: 'lid' }),
        k.lathe([[0.27, 0], [0.24, 0.07], [0.17, 0.13], [0.07, 0.16], [0, 0.165]], iron, [0, 0.99, 0], { seg: 8, rot: [0, Math.PI / 8, 0], part: 'lid' }),
      ]);
      const finial = k.group([
        k.cyl(0.025, 0.035, 0.05, iron, [0, 1.18, 0], { part: 'fin' }),
        k.sphere(0.045, gold, [0, 1.24, 0]),
      ]);
      if (simple) {
        rims.children[0].removeFromParent();
        return { base, body, band, rims, opening, lid };
      }
      return { base, body, band, rims, opening, lid, finial };
    }

    function buildMini(THREE, P) {
      const p = parts(THREE, P, true);
      return kit.mini([p.base, p.body, p.band, p.rims, p.opening, p.lid]);
    }

    return { buildMini };
  })();

  // --- Inlined from the reference bench.js (model modules cannot import) ---
  const benchModule = (() => {
    const L = 1.8;  // length (m)
    const SY = 0.44; // seat height
    const LEAN = 0.17; // back rake (rad)

    function parts(THREE, P, simple) {
      const k = kit;
      const iron = P.biscuit.darkMuted, wood = P.peach[500];
      // End frame in side view: z forward, y up. Legs and the seat rail leave an opening under the seat;
      // the back post rises from the rear leg, the armrest runs forward from it on a front post.
      const s = new THREE.Shape();
      [[0.27, 0], [0.2, 0], [0.16, 0.34], [-0.13, 0.34], [-0.19, 0], [-0.28, 0], [-0.24, SY],
        [-0.33, 0.95], [-0.25, 0.95], [-0.165, SY + 0.05], ...(simple ? [] : [[-0.15, 0.62], [0.2, 0.64], [0.27, 0.6], [0.24, 0.56], [0.2, SY + 0.01]]),
        [0.24, SY]].forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
      if (!simple) {
        const h = new THREE.Path();
        [[-0.1, SY + 0.06], [0.16, SY + 0.06], [0.16, 0.56], [-0.11, 0.57]].forEach(([x, y], i) => (i ? h.lineTo(x, y) : h.moveTo(x, y)));
        s.holes.push(h);
      }
      const end = x => {
        const m = k.extrude(s, 0.06, iron);
        m.geometry.rotateY(-Math.PI / 2);
        m.position.x = x;
        return m;
      };
      const ex = L / 2 - 0.14;
      const ends = [end(-ex), end(ex)];

      const seat = [], back = [];
      const n = simple ? 1 : 5, sd = 0.44 / n;
      for (let i = 0; i < n; i++) {
        seat.push(k.block(L, 0.045, sd - (simple ? 0 : 0.018), wood, [0, SY, 0.22 - sd * (i + 0.5)]));
      }
      const bn = simple ? 1 : 3;
      for (let i = 0; i < bn; i++) {
        const h = simple ? 0.3 : 0.085, y = simple ? SY + 0.2 : SY + 0.16 + i * 0.12;
        const b = k.box(L, h, 0.035, wood, [0, y + h / 2, -0.165 - (y + h / 2 - SY - 0.05) * Math.tan(LEAN) + 0.012], { rot: [-LEAN, 0, 0] });
        back.push(b);
      }
      return { ends, seat, back };
    }

    function buildMini(THREE, P) {
      const p = parts(THREE, P, true);
      return kit.mini([...p.ends, ...p.seat, ...p.back]);
    }

    return { buildMini };
  })();

  // --- Inlined from the reference cafetable.js (model modules cannot import) ---
  const cafetableModule = (() => {
    const TY = 0.74; // table top height (m)

    function parts(THREE, P, simple) {
      const k = kit, V = k.V;
      const ink = P.indigo[800], white = P.biscuit.card;
      const table = k.group([
        k.cyl(0.17, 0.2, 0.04, ink, [0, 0.02, 0], { part: 'tframe' }),
        k.cyl(0.025, 0.025, TY - 0.06, ink, [0, 0.04 + (TY - 0.06) / 2, 0], { part: 'tframe' }),
        k.cyl(0.32, 0.32, 0.035, white, [0, TY - 0.0175, 0]),
      ]);

      // A chair facing +z, its hoop back behind the seat; turned and placed by the caller.
      function chair(pos, rotY) {
        const c = k.group([
          k.cyl(0.19, 0.19, 0.04, P.butter[300], [0, 0.46, 0]),
        ], pos);
        if (simple) {
          c.add(k.cyl(0.025, 0.025, 0.44, ink, [0, 0.22, 0], { part: 'cframe' }));
          c.add(k.cyl(0.13, 0.13, 0.02, ink, [0, 0.01, 0], { part: 'cframe' }));
        } else {
          [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) =>
            c.add(k.capsule(V(0.12 * sx, 0.44, 0.12 * sz), V(0.16 * sx, 0.015, 0.16 * sz), 0.016, ink, { part: 'cframe' })));
          c.add(k.mesh(new THREE.TorusGeometry(0.15, 0.015, 12, 48), ink, { pos: [0, 0.2, 0], rot: [Math.PI / 2, 0, 0], part: 'cframe' }));
        }
        // Hoop back: uprights from the back of the seat to a half-ring rail.
        const R = 0.17;
        [1, -1].forEach(sx => c.add(k.capsule(V(0.14 * sx, 0.46, -0.09), V(0.15 * sx, 0.84, -0.08), 0.018, ink, { part: 'back' })));
        c.add(k.mesh(new THREE.TorusGeometry(R, simple ? 0.035 : 0.022, 12, 48, Math.PI), ink, { pos: [0, 0.84, 0], rot: [-Math.PI / 2, 0, 0], part: 'back' }));
        if (!simple) c.add(k.mesh(new THREE.TorusGeometry(R, 0.016, 12, 48, Math.PI), ink, { pos: [0, 0.7, 0], rot: [-Math.PI / 2, 0, 0], part: 'back' }));
        c.rotation.y = rotY;
        return c;
      }
      const chairs = [chair([-0.62, 0, 0.1], Math.PI / 2), chair([0.08, 0, -0.62], 0)];

      const cup = k.group([
        k.cyl(0.085, 0.07, 0.014, white, [0, 0.007, 0]),
        k.lathe([[0, 0], [0.045, 0], [0.062, 0.08], [0.054, 0.08], [0.04, 0.012], [0, 0.012]], P.peach[300], [0, 0.014, 0]),
        k.disc(0.05, 0.004, P.peach[700], [0, 0.074, 0], 'y', { noShadow: true }),
        k.mesh(new THREE.TorusGeometry(0.025, 0.008, 10, 32), P.peach[300], { pos: [0.068, 0.054, 0], rot: [0, 0, 0] }),
      ], [0.08, TY, 0.08]);

      // A-frame chalkboard: two boards leaning together, a dark slate inset on the front one.
      const bw = 0.42, bh = 0.68, lean = 0.2;
      const board = (sign) => {
        const b = k.group([k.box(bw, bh, 0.025, P.peach[500], [0, bh / 2, 0], { part: `ab${sign}` })]);
        if (sign > 0) {
          b.add(k.box(bw - 0.08, bh - 0.12, 0.01, P.indigo[900], [0, bh / 2 + 0.01, 0.016]));
          if (!simple) [0, 1, 2].forEach(i => b.add(k.box(0.24 - i * 0.05, 0.022, 0.004, white, [-0.02 * i, bh - 0.16 - i * 0.1, 0.023], { noShadow: true, part: 'chalk' })));
        }
        b.position.z = sign * Math.sin(lean) * bh; // the two tops meet over the middle
        b.rotation.x = -sign * lean;
        return b;
      };
      const aframe = k.group([board(1), board(-1)], [0.82, 0, -0.42]);
      aframe.rotation.y = 0.3;
      return { table, chairs, cup, aframe };
    }

    function buildMini(THREE, P) {
      const p = parts(THREE, P, true);
      return kit.mini([p.table, ...p.chairs]);
    }

    function buildMiniBoard(THREE, P) {
      const p = parts(THREE, P, true);
      p.aframe.position.set(0, 0, 0); p.aframe.rotation.y = 0;
      return kit.mini([p.aframe]);
    }

    return { buildMini, buildMiniBoard };
  })();

  // --- Inlined from the reference lamppost.js (model modules cannot import) ---
  const lamppostModule = (() => {
    function buildMini(THREE, P) {
      // Corner scale: 1 unit ≈ 2.5 m, base at y = 0.
      const k = kit, ink = P.biscuit.darkMuted;
      const g = new THREE.Group();
      g.add(k.group([
        k.cyl(0.07, 0.07, 0.1, ink, [0, 0.05, 0], { part: 'lamp' }),
        k.cyl(0.035, 0.035, 1.45, ink, [0, 0.725, 0], { part: 'lamp' }),
        k.block(0.16, 0.2, 0.16, P.butter[100], [0, 1.45, 0]),
        k.cyl(0, 0.15, 0.12, ink, [0, 1.71, 0], { seg: 4, rot: [0, Math.PI / 4, 0] }),
      ]));
      return g;
    }

    return { buildMini };
  })();

  // --- Inlined from the reference mannequin.js (model modules cannot import) ---
  const mannequinModule = (() => {
    const TB = 0.92; // torso bottom (m)

    function parts(THREE, P, simple) {
      const k = kit, V = k.V;
      const ink = P.indigo[800], wood = P.peach[500];
      const base = simple
        ? k.group([k.cyl(0.24, 0.26, 0.04, ink, [0, 0.02, 0])])
        : k.group([
          k.cyl(0.05, 0.06, 0.08, ink, [0, 0.2, 0], { part: 'base' }),
          ...[0, 1, 2].map(i => {
            const a = i * Math.PI * 2 / 3 + Math.PI / 6;
            return k.capsule(V(0, 0.2, 0), V(0.34 * Math.sin(a), 0.03, 0.34 * Math.cos(a)), 0.02, ink, { part: 'base' });
          }),
          ...[0, 1, 2].map(i => {
            const a = i * Math.PI * 2 / 3 + Math.PI / 6;
            return k.sphere(0.035, ink, [0.34 * Math.sin(a), 0.035, 0.34 * Math.cos(a)], { part: 'base' });
          }),
        ]);
      const pole = k.cyl(0.02, 0.02, TB - 0.2, ink, [0, 0.2 + (TB - 0.2) / 2, 0]);
      const collar = k.cyl(0.04, 0.04, 0.06, wood, [0, 0.62, 0]);
      // Torso: a profile of revolution, flattened front to back and broader across the shoulders.
      const torso = k.lathe([[0, 0], [0.17, 0], [0.2, 0.06], [0.205, 0.16], [0.16, 0.34], [0.155, 0.4],
        [0.18, 0.5], [0.195, 0.58], [0.2, 0.68], [0.185, 0.74], [0.12, 0.785], [0.06, 0.8], [0.055, 0.86], [0, 0.86]],
      P.butter[200], [0, TB, 0], { scale: [1.18, 1, 0.76], seg: simple ? 24 : 64 });
      const cap = k.group([
        k.cyl(0.075, 0.065, 0.03, wood, [0, TB + 0.875, 0], { part: 'cap' }),
        k.sphere(0.03, wood, [0, TB + 0.905, 0], { part: 'cap' }),
      ]);
      const plate = k.cyl(0.19, 0.19, 0.02, wood, [0, TB - 0.01, 0]);
      return { base, pole, collar, plate, torso, cap };
    }

    function buildMini(THREE, P) {
      const p = parts(THREE, P, true);
      return kit.mini([p.base, p.pole, p.torso]);
    }

    return { buildMini };
  })();

  // --- Inlined from the reference street.js (model modules cannot import) ---
  const streetModule = (() => {
    const { buildMini: phonebox } = phoneboxModule;
    const { buildMini: pillarbox } = pillarboxModule;
    const { buildMini: busstop } = busstopModule;
    const { buildMini: litterbin } = litterbinModule;
    const { buildMini: bench } = benchModule;
    const { buildMini: cafetable, buildMiniBoard: chalkboard } = cafetableModule;
    const { buildMini: lamppost } = lamppostModule;
    const { buildMini: mannequin } = mannequinModule;
    const MINIS = { phonebox, pillarbox, busstop, litterbin, bench, cafetable, chalkboard, lamppost, mannequin };

    const DIRS = { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 };
    const G = 0.8, U = 0.55; // ground floor and upper floor heights

    function street(THREE, P) {
      const k = kit;
      const white = P.biscuit.card, ink = P.indigo[800], glass = P.lavender[300], iron = P.biscuit.darkMuted;
      const WALLS = { stock: P.butter[300], brick: P.peach[400], stucco: P.butter[50], cream: P.butter[100] };

      // One street front, local frame. w: frontage width; y0: base; returns [meshes, awning or null].
      function front(w, y0, o) {
        const out = [];
        const fy = y0 + G - 0.2; // fascia bottom
        if (o.back) return [sashes(w, y0, o, out), null];
        // Shopfront surround painted in the shop's colour, the fascia in the same paint with white lettering.
        // A recessed front (o.rc > 0) sets the surround, window and door back under the upper floor, leaving room
        // for a mannequin in the window; the fascia stays on the building line.
        const r = o.rc || 0;
        out.push(k.block(w - 0.08, G - 0.2, 0.03, o.paint, [0, y0, 0.015 - r], { part: `sf${o.id}` }));
        out.push(k.block(w - 0.04, 0.2, 0.06, o.paint, [0, fy, 0.03]));
        out.push(k.block(Math.min(0.5, w * 0.45), 0.045, 0.01, white, [0, fy + 0.06, 0.065], { noShadow: true }));
        const dw = 0.17, gw = w - 0.08 - dw - 0.14;
        out.push(k.block(gw, G - 0.42, 0.02, glass, [-(w - 0.08) / 2 + 0.05 + gw / 2, y0 + 0.14, 0.04 - r]));
        out.push(k.block(dw, G - 0.3, 0.02, ink, [(w - 0.08) / 2 - 0.05 - dw / 2, y0 + 0.02, 0.04 - r]));
        if (o.mannequin) {
          const m = k.group([bake(mannequin(THREE, P))], [-(w - 0.08) / 2 + 0.05 + gw / 2, y0, 0.07 - r]);
          m.scale.setScalar(0.85);
          out.push(m);
        }
        sashes(w, y0, o, out);
        let aw = null;
        if (o.awning) {
          const L = 0.32, s = 0.15, v = 0.08, th = 0.025;
          const prof = [[0, 0], [L, -s], [L, -s - v], [L - th, -s - v], [L - th, -s * (L - th) / L - th], [0, -th]];
          aw = k.profile(prof, w - 0.14, o.awning, [0, fy - 0.005, 0.03]);
          out.push(aw);
        }
        return [out, aw];
      }
      // Sash windows: a white frame with two panes, two or three per floor.
      function sashes(w, y0, o, out) {
        const n = Math.max(1, Math.min(3, Math.floor(w / 0.42)));
        for (let f = 0; f < o.floors; f++) {
          const y = y0 + G + f * U + 0.12;
          for (let i = 0; i < n; i++) {
            const x = -w / 2 + (w / n) * (i + 0.5);
            out.push(k.block(0.2, 0.32, 0.02, white, [x, y, 0.01], { part: `sash${o.id}` }));
            out.push(k.block(0.14, 0.11, 0.012, glass, [x, y + 0.03, 0.026], { part: `pane${o.id}`, noShadow: true }));
            out.push(k.block(0.14, 0.11, 0.012, glass, [x, y + 0.18, 0.026], { part: `pane${o.id}`, noShadow: true }));
          }
        }
        return out;
      }

      // Bakes a static group: meshes that share a colour, an outline part and their shadow/ground flags are merged
      // into one mesh, so a scene of a few hundred parts draws in a few dozen calls. Meshes under `keep`
      // (animated ones, such as awnings) stay as they are. Each unnamed mesh keeps its own outline id in the
      // merged mesh only where it does not touch another of the same colour, which holds for these pieces.
      let bakeId = 0;
      function bake(group, keep = []) {
        group.updateMatrixWorld(true);
        const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), rel = new THREE.Matrix4();
        const kept = new Set();
        keep.forEach(o => o.traverse(x => kept.add(x)));
        const buckets = new Map(), victims = [];
        group.traverse(m => {
          if (!m.isMesh || kept.has(m)) return;
          const u = m.userData;
          const key = [m.material.color.getHexString(), u.part || '', !!u.noShadow, !!u.ground].join('|');
          if (!buckets.has(key)) buckets.set(key, { hex: `#${m.material.color.getHexString()}`, u, list: [] });
          rel.multiplyMatrices(inv, m.matrixWorld);
          const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
          g.applyMatrix4(rel);
          buckets.get(key).list.push(g);
          victims.push(m);
        });
        victims.forEach(m => { m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); });
        const id = bakeId++;
        buckets.forEach(({ hex, u, list }) => {
          const n = list.reduce((s, g) => s + g.attributes.position.count, 0);
          const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
          let o = 0;
          list.forEach(g => { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; g.dispose(); });
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
          group.add(k.mesh(geo, hex, { part: u.part || `bake${id}-${hex}`, noShadow: u.noShadow && !u.ground, ground: u.ground }));
        });
        return group;
      }

      let uid = 0;
      // A building on footprint [x0, x1] × [z0, z1]; fronts: list of '+x' | '-x' | '+z' | '-z'.
      // o: { y0, floors, wall: 'stock' | 'brick' | 'stucco' | 'cream', paint, awning (colour), chimney, roof }
      function building(x0, x1, z0, z1, o) {
        const id = uid++;
        const y0 = o.y0 || 0, floors = o.floors ?? 1, h = G + floors * U;
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, bw = x1 - x0, bd = z1 - z0;
        const wallC = WALLS[o.wall || 'stock'];
        // A recessed front pulls the ground floor back by RC on that side.
        const RC = 0.16, rd = o.recess ? o.fronts[0] : null;
        const gx0 = x0 + (rd === '-x' ? RC : 0), gx1 = x1 - (rd === '+x' ? RC : 0);
        const gz0 = z0 + (rd === '-z' ? RC : 0), gz1 = z1 - (rd === '+z' ? RC : 0);
        const g = k.group([
          k.block(gx1 - gx0, G, gz1 - gz0, o.ground || P.biscuit.card, [(gx0 + gx1) / 2, y0, (gz0 + gz1) / 2]),
          ...(floors ? [k.block(bw, floors * U, bd, wallC, [cx, y0 + G, cz])] : []),
          // Parapet roof: a coping in the wall colour round a flat roof.
          k.block(bw + 0.04, 0.06, bd + 0.04, o.roof || P.lavender[200], [cx, y0 + h, cz]),
        ]);
        if (o.chimney) g.add(k.group([
          k.block(0.26, 0.26, 0.14, wallC, [0, 0, 0]),
          k.cyl(0.03, 0.03, 0.08, P.peach[500], [-0.06, 0.3, 0]),
          k.cyl(0.03, 0.03, 0.08, P.peach[500], [0.06, 0.3, 0]),
        ], [cx + o.chimney[0] * bw / 2, y0 + h + 0.06, cz + o.chimney[1] * bd / 2]));
        const awnings = [];
        const OPP = { '+x': '-x', '-x': '+x', '+z': '-z', '-z': '+z' };
        // Backs: the faces opposite the fronts get sash windows on the upper floors (side walls stay blank).
        const backs = o.backs ? (o.fronts || []).map(d => OPP[d]) : [];
        [...(o.fronts || []), ...backs.map(d => `b${d}`)].forEach(e => {
          const back = e[0] === 'b', d = back ? e.slice(1) : e;
          const along = d === '+z' || d === '-z';
          const w = along ? bw : bd;
          const first = !back && d === rd;
          const [meshes, aw] = front(w, y0, { ...o, id, floors, back, rc: first ? RC : 0, mannequin: first && o.mannequin });
          if (aw) awnings.push(aw);
          const pos = d === '+z' ? [cx, 0, z1] : d === '-z' ? [cx, 0, z0] : d === '+x' ? [x1, 0, cz] : [x0, 0, cz];
          const f = k.group(meshes, pos);
          f.rotation.y = DIRS[d];
          g.add(f);
        });
        return { group: bake(g, awnings), awnings, h };
      }

      // --- Street furniture -----------------------------------------------------------------
      // A piece of street furniture standing at [x, y, z], turned by rot (radians) about y, baked into a few meshes.
      // Minis come at the scenes' scale (props-kit.js), base centre on the origin, front towards +z.
      function piece(name, [x, y, z], rot = 0) {
        const outer = k.group([bake(MINIS[name](THREE, P))], [x, y, z]);
        outer.rotation.y = rot;
        return outer;
      }
      // Belisha beacon: a black-and-white pole with an amber globe.
      const belisha = ([x, y, z]) => bake(k.group([
        ...[0, 1, 2, 3, 4].map(i => k.cyl(0.022, 0.022, 0.13, i % 2 ? white : iron, [0, 0.065 + i * 0.13, 0])),
        k.sphere(0.065, P.peach[300], [0, 0.72, 0]),
      ], [x, y, z]));
      // A London plane: a trunk and two crowns.
      const tree = ([x, y, z], s = 1) => k.group([
        k.cyl(0.045 * s, 0.055 * s, 0.55 * s, P.peach[600], [0, 0.275 * s, 0]),
        k.sphere(0.3 * s, P.pistachio[300], [0, 0.78 * s, 0]),
        k.sphere(0.2 * s, P.pistachio[400], [0.16 * s, 0.98 * s, 0.06 * s]),
      ], [x, y, z]);
      return { k, bake, building, piece, belisha, tree, white, ink };
    }
    return { street, G, U };
  })();

  // --- Inlined from the reference people.js (model modules cannot import) ---
  const peopleModule = (() => {
    const PS = 0.28; // people in the scenes: 1.7 m ≈ 0.48 units, a little smaller than the furniture scale
    const HIP = 0.84, SHOULDER = 1.38, ARM = 0.6, STRIDE = 1.3; // metres; STRIDE: ground covered by one leg cycle
    const THIGH = 0.42, SHIN = 0.42; // THIGH + SHIN = HIP: the sole of a straight leg is on the ground
    const HEM = 0.52; // a long coat's hem: above the knee of a standing figure, so only shin and shoe show below it

    // Geometries shared by every figure in one scene (the viewer disposes them once, with the scene).
    function shapes(THREE) {
      // A capsule hanging down from its pivot: the top cap centre sits on the origin, the bottom end at -reach.
      const limb = (r, reach) => { const g = new THREE.CapsuleGeometry(r, reach - r, 6, 20); g.translate(0, -(reach - r) / 2, 0); return g; };
      const cap = (r, t) => new THREE.SphereGeometry(r, 28, 14, 0, Math.PI * 2, 0, t);
      const box = (w, h, d, y = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, y, 0); return g; };
      const torso = new THREE.CapsuleGeometry(0.17, 0.44, 8, 24);
      torso.translate(0, 1.14, 0);
      // A long coat in two pieces: the body (from the chest down to the waist) hangs from the shoulders; the skirt is
      // an open flare that hangs from the hips, wide enough at the hem to clear a thigh at full stride.
      const lathe = (pts) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 24);
      const coat = lathe([[0.186, 0.9], [0.185, 0.95], [0.17, 1.3], [0.13, 1.48], [0, 1.54]]);
      const skirt = lathe([[0.3, HEM], [0.285, 0.62], [0.25, 0.74], [0.215, 0.86], [0.192, 0.96], [0.185, 1.0]]);
      const shoe = new THREE.BoxGeometry(0.11, 0.08, 0.25); shoe.translate(0, -0.04, 0.05);
      return {
        thigh: limb(0.075, THIGH), shin: limb(0.066, SHIN - 0.04), shoe, arm: limb(0.055, ARM), torso, coat, skirt,
        head: new THREE.SphereGeometry(0.125, 28, 14),
        bob: cap(0.14, Math.PI * 0.6), short: cap(0.134, Math.PI * 0.42),
        brim: new THREE.CylinderGeometry(0.2, 0.2, 0.025, 28), crown: new THREE.CylinderGeometry(0.115, 0.125, 0.12, 28),
        bag: box(0.26, 0.3, 0.12, -0.15),
        dogBody: box(0.16, 0.17, 0.46), dogHead: box(0.15, 0.15, 0.15), dogSnout: box(0.085, 0.07, 0.09),
        dogEar: box(0.04, 0.07, 0.03), dogLeg: box(0.05, 0.22, 0.05, -0.11), dogTail: limb(0.022, 0.16),
        lead: (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 6); g.translate(0, 0.5, 0); return g; })(),
      };
    }

    let uid = 0;
    function buildPerson(THREE, P, o = {}) {
      const k = kit, V = k.V, S = o.shapes || shapes(THREE), id = uid++;
      const coat = o.coat || P.indigo[600], legsC = o.legs || P.indigo[900], skin = o.skin || P.peach[400];
      const pose = o.pose || 'walk';
      const person = new THREE.Group(), rig = new THREE.Group();
      person.add(rig);
      const body = `pb${id}`, legPart = `pl${id}`;
      // Sitting lowers the upper body to the seat; the legs become a thigh and a shin.
      const seat = pose === 'sit' ? (o.seat || 0.5) : HIP, dy = seat - HIP;
      const legs = [];
      if (pose === 'sit') {
        [1, -1].forEach(s => {
          const knee = V(0.095 * s, seat + 0.02, 0.42), foot = V(0.1 * s, 0.06, 0.48);
          rig.add(k.capsule(V(0.085 * s, seat, 0.02), knee, 0.075, legsC, { part: legPart }));
          rig.add(k.capsule(knee, foot, 0.068, legsC, { part: legPart }));
        });
      } else {
        // Thigh from the hip, shin from the knee, a shoe at the ankle; stride() poses them. They share one outline
        // part, so no line is drawn at the knee or the ankle.
        [1, -1].forEach(s => {
          const thigh = k.mesh(S.thigh, legsC, { pos: [0.085 * s, HIP, 0], part: legPart });
          const shin = k.mesh(S.shin, legsC, { pos: [0, -THIGH, 0], part: legPart });
          const shoe = k.mesh(S.shoe, o.shoes || P.biscuit.darkMuted, { pos: [0, -SHIN + 0.08, 0], part: `ps${id}` });
          shin.add(shoe);
          thigh.add(shin);
          rig.add(thigh); legs.push({ thigh, shin, shoe });
        });
      }
      const upper = k.group([], [0, dy, 0]);
      rig.add(upper);
      // A long coat: the skirt hangs from the hips (a pivot at hip height, so it swings like cloth), the body from the
      // shoulders. Short coats are just the torso.
      let hem = null;
      if (o.long) {
        upper.add(k.mesh(S.coat, coat, { scale: [1, 1, 0.8], part: body }));
        hem = k.group([k.mesh(S.skirt, coat, { pos: [0, -HIP, 0], scale: [1, 1, 0.92], part: body })], [0, HIP + dy, 0]);
        rig.add(hem);
      } else upper.add(k.mesh(S.torso, coat, { scale: [1, 1, 0.74], part: body }));
      const arms = [1, -1].map(s => {
        const a = k.group([k.mesh(S.arm, coat, { part: body })], [0.215 * s, SHOULDER, 0]);
        upper.add(a);
        return a;
      });
      if (o.bag) arms[0].add(k.mesh(S.bag, o.bag, { pos: [0, -ARM - 0.02, 0.02] })); // left hand
      const head = k.mesh(S.head, skin, { pos: [0, 1.66, 0] });
      upper.add(head);
      const top = o.top || 'short', hairC = o.hair || P.biscuit.darkMuted;
      if (top === 'hat') {
        upper.add(k.mesh(S.brim, o.hatColour || P.indigo[800], { pos: [0, 1.745, 0], part: `ph${id}` }));
        upper.add(k.mesh(S.crown, o.hatColour || P.indigo[800], { pos: [0, 1.815, 0], part: `ph${id}` }));
      } else {
        const h = k.mesh(S[top], hairC, { pos: [0, 1.665, -0.005], rot: [top === 'bob' ? -0.45 : -0.35, 0, 0] });
        h.material.side = THREE.DoubleSide;
        upper.add(h);
      }
      // Arms at rest: a little away from the body. Sitting: forward onto the lap or the table.
      arms.forEach((a, i) => { a.rotation.z = (i ? -1 : 1) * 0.06; });
      if (pose === 'sit') arms.forEach(a => { a.rotation.x = -0.5 - (o.reach || 0) * 0.7; });
      if (o.lead) arms[1].rotation.x = -0.45;
      person.userData = { rig, legs, arms, upper, hem, lead: !!o.lead, bag: !!o.bag, pose };
      return person;
    }

    // One frame of the walk: phase in radians (2π per stride, two steps). Each leg follows the four poses of the
    // contact walk: contact (leg forward and straight, heel down), down (the weight lands, the knee gives, the hips are
    // lowest), passing (the swung leg's knee is bent and under the body) and up (the hips are highest, the toe leaves
    // the ground). The hips ride on whichever ankle is lower, so the planted foot stays on the ground; the arms swing
    // against the legs, and a long coat's skirt lags the legs and swings against the one in front.
    const AMP = 0.42, KNEE = 0.95, LAG = 0.5; // thigh swing (rad), knee bend at passing, coat lag (rad of phase, about 1.5 frames at 20 fps)
    function stride(person, phase, amp = AMP) {
      const u = person.userData;
      let low = 0;
      u.legs.forEach((leg, i) => {
        const psi = phase + (i ? 0 : Math.PI);                        // leg 1 swings forward when leg 0 is back
        const sn = Math.sin(psi), cs = Math.cos(psi);
        const f = amp * sn;                                           // thigh angle, positive = forward
        const kn = KNEE * Math.max(0, cs) + 0.14 * Math.max(0, -cs) * Math.max(0, sn); // swing bend, then the landing give
        const toe = -0.5 * Math.max(0, -sn) + 0.2 * Math.max(0, sn);  // shoe pitch: toe down at push-off, up at contact
        leg.thigh.rotation.x = -f;
        leg.shin.rotation.x = kn;
        leg.shoe.rotation.x = f - kn - toe;                           // keeps the shoe at its own pitch, whatever the leg does
        low = Math.min(low, -(THIGH * Math.cos(f) + SHIN * Math.cos(f - kn)));
      });
      const a = amp * Math.sin(phase) * (0.36 / AMP);
      u.arms[0].rotation.x = -a * (u.bag ? 0.35 : 0.8);
      if (!u.lead) u.arms[1].rotation.x = a * 0.8;
      const dy = -(HIP + low);                                        // 0 when the legs are straight under the hips
      u.rig.position.y = dy;
      if (u.hem) {
        // the skirt is pivoted at the hips, so it rides the bob too; it lags the legs and swings against the leg in front
        const lagged = phase - LAG;
        u.hem.position.y = HIP + 0;
        u.hem.rotation.x = 0.1 * Math.sin(lagged);
        u.hem.rotation.z = 0.05 * Math.cos(lagged);
      }
    }

    function buildDog(THREE, P, o = {}) {
      const k = kit, S = o.shapes || shapes(THREE), id = uid++;
      const c = o.coat || P.butter[400], dark = o.dark || P.peach[700];
      const dog = new THREE.Group(), rig = new THREE.Group();
      dog.add(rig);
      const b = `db${id}`, lp = `dl${id}`;
      rig.add(k.mesh(S.dogBody, c, { pos: [0, 0.3, 0], part: b }));
      rig.add(k.mesh(S.dogHead, c, { pos: [0, 0.44, 0.25], part: b }));
      rig.add(k.mesh(S.dogSnout, dark, { pos: [0, 0.41, 0.36] }));
      [1, -1].forEach(s => rig.add(k.mesh(S.dogEar, dark, { pos: [0.05 * s, 0.54, 0.22], rot: [0, 0, 0.25 * s] })));
      rig.add(k.mesh(S.dogTail, c, { pos: [0, 0.36, -0.21], rot: [-2.5, 0, 0], part: b }));
      const legs = [[1, 1], [-1, 1], [1, -1], [-1, -1]].map(([sx, sz]) => {
        const l = k.mesh(S.dogLeg, c, { pos: [0.05 * sx, 0.22, 0.17 * sz], part: lp });
        rig.add(l);
        return l;
      });
      dog.scale.setScalar(o.scale || 1);
      dog.userData = { rig, legs, collar: [0, 0.42, 0.18] };
      return dog;
    }

    // A trot: diagonal pairs swing together.
    function trot(dog, phase) {
      const u = dog.userData, a = 0.45 * Math.sin(phase);
      u.legs[0].rotation.x = a; u.legs[3].rotation.x = a;
      u.legs[1].rotation.x = -a; u.legs[2].rotation.x = -a;
      u.rig.position.y = 0.012 * Math.abs(Math.cos(phase));
    }

    // --- Walking loops in the scenes -----------------------------------------------------------
    // A closed polyline of [x, z] points in scene units, with arc-length lookup. at(s) writes x, z and the heading
    // (rotation about y for a figure facing +z) into `out`; the heading follows the chord over ±TURN, so the
    // figure turns smoothly through a corner instead of snapping. An open polyline (open: true) is a path from one
    // hidden point to another: it has no closing segment, and past either end it carries on along the end segment
    // (a dog trotting ahead of its owner keeps going past the end, out of sight, instead of jumping to the start).
    function loop(pts, open = false) {
      const n = pts.length, segs = open ? n - 1 : n, cum = new Float64Array(segs + 1);
      for (let i = 0; i < segs; i++) {
        const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % n];
        cum[i + 1] = cum[i] + Math.hypot(x1 - x0, z1 - z0);
      }
      const len = cum[segs];
      function point(s, out) {
        if (!open) s = ((s % len) + len) % len;
        let i = 0;
        while (i < segs - 1 && cum[i + 1] < s) i++;
        const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % n], f = (s - cum[i]) / (cum[i + 1] - cum[i] || 1);
        out.x = x0 + (x1 - x0) * f; out.z = z0 + (z1 - z0) * f;
      }
      const a = { x: 0, z: 0 }, b = { x: 0, z: 0 }, TURN = 0.08;
      return {
        len,
        open,
        at(s, out) {
          point(s, out);
          point(s - TURN, a); point(s + TURN, b);
          out.h = Math.atan2(b.x - a.x, b.z - a.z);
        },
      };
    }

    // walkers(THREE, P, scene, shapes) → { parts, update(t), reset() }. scene: { surface(x, z) → [feet y, shadow y], speed,
    // period, routes: [{ pts, open, people: [{ at (0–1 along the loop), dog: true | { coat }, ...buildPerson opts }] }] }.
    // Each figure (and each dog, and each lead) is its own entry part; update(t) places everyone at idle time t.
    // period (seconds): every route is walked once per period, each at its own speed (its length over the period), and
    // each stride and trot is rounded to a whole number of cycles per route, so a clip of that length loops with no jump.
    // An open route (open: true) runs from one hidden point to another; the walker goes from its end back to its start
    // in one step, out of sight.
    function walkers(THREE, P, scene, S) {
      const k = kit, parts = [], movers = [];
      const speed = scene.speed || 0.2, DOG = PS * 0.95, LEAD = 0.17; // dog trots this far ahead along the loop
      const tmp = { x: 0, z: 0, h: 0 };
      scene.routes.forEach(r => {
        const path = loop(r.pts, !!r.open);
        // With a period, a cycle length is rounded so the route holds a whole number of them.
        const whole = (c) => (scene.period ? path.len / Math.max(1, Math.round(path.len / c)) : c);
        r.people.forEach(p => {
          const fig = buildPerson(THREE, P, { ...p, shapes: S, lead: !!p.dog });
          fig.scale.setScalar(PS);
          const ref = { y: 0 };
          fig.traverse(m => { if (m.isMesh) m.userData.shadowRef = ref; });
          // Slightly different strides, so the walkers start together from a standing pose and drift out of step.
          const mv = { path, s0: p.at * path.len, fig, ref, dog: null, speed: scene.period ? path.len / scene.period : speed,
            step: whole(STRIDE * PS * (1 + 0.07 * movers.length)), trot: whole(0.5 * DOG) };
          parts.push(fig);
          if (p.dog) {
            const dog = buildDog(THREE, P, { shapes: S, ...(p.dog === true ? {} : p.dog) });
            dog.scale.multiplyScalar(DOG);
            const dref = { y: 0 };
            dog.traverse(m => { if (m.isMesh) m.userData.shadowRef = dref; });
            const lead = k.mesh(S.lead, P.indigo[900], { noShadow: true });
            lead.scale.set(0.004, 1, 0.004);
            mv.dog = dog; mv.dref = dref; mv.lead = lead;
            parts.push(dog, lead);
          }
          movers.push(mv);
        });
      });
      const up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
      function place(mv, clock) {
        let s = mv.s0 + mv.speed * clock;
        if (mv.path.open) s = ((s % mv.path.len) + mv.path.len) % mv.path.len; // the step back to the start is out of sight
        mv.path.at(s, tmp);
        const [y, sy] = scene.surface(tmp.x, tmp.z);
        mv.fig.position.set(tmp.x, y, tmp.z);
        mv.fig.rotation.y = tmp.h;
        mv.ref.y = sy;
        stride(mv.fig, ((s - mv.s0) / mv.step) * Math.PI * 2);
        if (!mv.dog) return;
        const fx = tmp.x, fz = tmp.z, fh = tmp.h, fy = y + mv.fig.userData.rig.position.y * PS;
        mv.path.at(s + LEAD, tmp);
        const [dy, dsy] = scene.surface(tmp.x, tmp.z);
        mv.dog.position.set(tmp.x, dy, tmp.z);
        mv.dog.rotation.y = tmp.h;
        mv.dref.y = dsy;
        trot(mv.dog, ((s - mv.s0) / mv.trot) * Math.PI * 2);
        // The lead runs from the right hand (arm held forward) to the collar.
        const hx = -0.215, hy = SHOULDER - ARM * Math.cos(0.45), hz = ARM * Math.sin(0.45);
        const ax = fx + PS * (hx * Math.cos(fh) + hz * Math.sin(fh)), az = fz + PS * (-hx * Math.sin(fh) + hz * Math.cos(fh));
        const ay = fy + PS * hy;
        const [, cy, cz] = mv.dog.userData.collar;
        const bx = tmp.x + DOG * cz * Math.sin(tmp.h), bz = tmp.z + DOG * cz * Math.cos(tmp.h), by = dy + DOG * cy;
        dir.set(bx - ax, by - ay, bz - az);
        const len = dir.length();
        mv.lead.position.set(ax, ay, az);
        mv.lead.quaternion.setFromUnitVectors(up, dir.multiplyScalar(1 / (len || 1)));
        mv.lead.scale.y = Math.max(len, 0.01);
      }
      movers.forEach(mv => place(mv, 0));
      return {
        parts,
        // t: the viewer's idle time, which restarts at 0 after each entry; reset() puts everyone back at the start,
        // where the entry measured them, so the replayed entry and the walk that follows line up.
        update(t) { for (let i = 0; i < movers.length; i++) place(movers[i], t); },
        reset() { for (let i = 0; i < movers.length; i++) place(movers[i], 0); },
      };
    }

    // A figure placed by the scene: standing at a door or sitting on a bench or chair. at: [x, y, z], h: heading.
    // Idle: a slight sway, so they are not frozen while the others walk.
    function still(THREE, P, S, o, [x, y, z], h) {
      const fig = buildPerson(THREE, P, { ...o, shapes: S });
      fig.scale.setScalar(PS);
      fig.position.set(x, y, z);
      fig.rotation.y = h;
      return fig;
    }
    function sway(fig, t, i = 0) {
      const u = fig.userData;
      if (u.pose === 'sit') u.upper.rotation.x = 0.03 * Math.sin(t * 0.7 + i);
      else u.rig.rotation.z = 0.02 * Math.sin(t * 0.8 + i);
    }

    // The gallery object: five figures in a row, walking on the spot (the last one stands).
    return { shapes, buildPerson, stride, buildDog, trot, walkers, still, sway, PS };
  })();

  const { street } = streetModule;
  const { PS, shapes, walkers, still, sway } = peopleModule;
  const model = {
    id: 'corner',
    name: { en: 'High street corner', pt: 'Esquina da rua comercial' },
    build(THREE, P) {
      const S = street(THREE, P), k = S.k;
      const g = new THREE.Group();
      const Y0 = 0.18, RY = 0.1, M = 0.008; // pavement top, road top, marking thickness
      const white = S.white, road = P.biscuit.muted, pave = P.butter[50], yellow = P.butter[100];

      // Ground: one road slab, the block's pavement and the far pavements, all raised 8 cm as kerbs.
      const ground = S.bake(k.group([
        k.block(5.2, RY, 5.2, road, [0, 0, 0], { ground: true, part: 'road' }),
        k.block(3.5, Y0 - RY, 3.5, pave, [-0.85, RY, -0.85], { ground: true, part: 'pave' }),
        k.block(0.7, Y0 - RY, 5.2, pave, [2.25, RY, 0], { ground: true, part: 'pave2' }),
        k.block(4.5, Y0 - RY, 0.7, pave, [-0.35, RY, 2.25], { ground: true, part: 'pave2' }),
      ]));
      // The street along x runs over z 0.9–1.9 and the street along z over x 0.9–1.9.
      // Zebra bars lie along the road and stack across it.
      const marks = S.bake(k.group([
        ...[1.0, 1.2, 1.4, 1.6, 1.8].map(z => k.block(0.5, M, 0.1, white, [-0.4, RY, z], { ground: true, part: 'zebra' })),
        ...[1.0, 1.2, 1.4, 1.6, 1.8].map(x => k.block(0.1, M, 0.5, white, [x, RY, -1.05], { ground: true, part: 'zebra' })),
        ...[-2.25, -1.6, -0.5, 0.15].map(z => k.block(0.05, M, 0.3, white, [1.4, RY, z], { ground: true, part: 'dash' })),
        ...[-2.3, -1.6].map(x => k.block(0.3, M, 0.05, white, [x, RY, 1.4], { ground: true, part: 'dash' })),
        ...[0.95, 1.01].map(z => k.block(1.8, M, 0.025, yellow, [-1.75, RY, z], { ground: true, part: 'yellow' })),
        ...[0.95, 1.01].flatMap(x => [[-2.0, 1.1], [-0.15, 1.0]].map(([z, l]) =>
          k.block(0.025, M, l, yellow, [x, RY, z], { ground: true, part: 'yellow' }))),
      ]));

      // Shops: [x0, x1, z0, z1, options]. The five footprints tile the block; fronts face the two streets.
      const shops = [
        [-0.7, 0.3, -0.7, 0.3, { fronts: ['+z', '+x'], floors: 2, wall: 'stucco', paint: P.indigo[800], awning: P.indigo[600], chimney: [-0.5, -0.5] }],
        [-1.6, -0.7, -1.6, 0.3, { fronts: ['+z'], floors: 1, wall: 'brick', paint: P.pistachio[800], awning: P.biscuit.card }], // café
        [-2.5, -1.6, -2.5, 0.3, { fronts: ['+z'], floors: 2, wall: 'stock', paint: P.lavender[700], chimney: [0, -0.6], recess: true, mannequin: true }], // clothes shop
        [-0.7, 0.3, -1.6, -0.7, { fronts: ['+x'], floors: 1, wall: 'cream', paint: P.peach[600], awning: P.peach[300] }],
        [-1.6, 0.3, -2.5, -1.6, { fronts: ['+x'], floors: 2, wall: 'brick', paint: P.indigo[600], awning: P.butter[400] }],
      ];
      const awnings = [];
      const buildings = shops.map(([x0, x1, z0, z1, o]) => {
        const b = S.building(x0, x1, z0, z1, { y0: Y0, ...o });
        awnings.push(...b.awnings);
        return b.group;
      });

      const furniture = [
        S.piece('lamppost', [0.72, Y0, 0.72]),
        S.piece('phonebox', [2.25, Y0, -2.2], -Math.PI / 2),
        S.piece('pillarbox', [-2.1, Y0, 0.66]),
        S.piece('litterbin', [0.66, Y0, -0.35]),
        S.piece('cafetable', [-1.15, Y0, 0.6], Math.PI / 2),
        S.piece('chalkboard', [-0.82, Y0, 0.78], 0.4),
        S.piece('bench', [2.3, Y0, -0.4], -Math.PI / 2),
        S.belisha([-0.4, Y0, 0.78]), S.belisha([-0.4, Y0, 2.02]),
        S.belisha([0.78, Y0, -1.05]), S.belisha([2.02, Y0, -1.05]),
      ];
      const tree = S.tree([2.25, Y0, -1.5]);

      // People. Walkers keep to a lane between the kerb and the furniture, turn inside the lamp column and cross
      // on the zebras beside the beacons. Feet follow the kerb down to the road; so does the shadow.
      const PS3 = shapes(THREE);
      const surface = (x, z) => {
        const d = Math.max(Math.min(0.9 - x, 0.9 - z), x - 1.9, z - 1.9); // > 0 on a pavement
        const f = Math.min(1, Math.max(0, (d + 0.025) / 0.05));
        return [RY + (Y0 - RY) * f * f * (3 - 2 * f), d > 0 ? Y0 : RY + M];
      };
      const walk = walkers(THREE, P, { surface, speed: 0.2, routes: [{
        pts: [[0.86, -0.9], [0.86, 0.4], [0.48, 0.8], [-0.22, 0.8], [-0.22, 2.22], [1.98, 2.22], [1.98, -0.9]],
        people: [
          { at: 0.05, coat: P.butter[400], legs: P.indigo[800], skin: P.peach[600], top: 'bob', hair: P.butter[700], long: true, dog: { coat: P.peach[500] } },
          { at: 0.55, coat: P.pistachio[500], legs: P.biscuit.darkMuted, skin: P.peach[300], top: 'short', hair: P.peach[700], bag: P.butter[300] },
        ],
      }] }, PS3);
      const SEAT = 0.194 / PS + 0.075; // bench and café chair seats, in the figures' metres
      const stills = [
        still(THREE, P, PS3, { pose: 'sit', seat: SEAT, coat: P.lavender[500], legs: P.indigo[900], skin: P.peach[200], top: 'hat' }, [2.33, Y0, -0.28], -Math.PI / 2),
        still(THREE, P, PS3, { pose: 'sit', seat: SEAT + 0.01, reach: 1, coat: P.peach[300], legs: P.lavender[800], skin: P.peach[700], top: 'bob', hair: P.indigo[900] }, [-1.11, Y0, 0.86], Math.PI),
        still(THREE, P, PS3, { pose: 'stand', coat: P.peach[400], legs: P.indigo[900], skin: P.peach[200], top: 'short', hair: P.peach[700] }, [-1.775, Y0, 0.36], Math.PI + 0.6), // at the clothes shop door
      ];

      const parts = [[ground, 0], [marks, 0.1],
        ...buildings.map((b, i) => [b, 0.22 + i * 0.13]),
        ...furniture.map((f, i) => [f, 0.92 + i * 0.04]), [tree, 1.0],
        ...[...stills, ...walk.parts].map((o, i) => [o, 1.35 + i * 0.05])]
        .map(([object, delay]) => { g.add(object); return { object, delay }; });
      g.userData.awnings = awnings;
      g.userData.walk = walk;
      g.userData.stills = stills;
      return { group: g, parts, ground: Y0 };
    },
    reset(g) { g.userData.walk.reset(); g.userData.stills.forEach(f => sway(f, 0)); },
    idle(g, t) {
      g.userData.awnings.forEach((a, i) => { a.rotation.x = 0.018 * Math.sin(t * 1.4 + i * 1.3); });
      g.userData.walk.update(t);
      g.userData.stills.forEach((f, i) => sway(f, t, i * 2));
    },
  };

  // Zee contract: return the group; parts carry userData.entryDelay, the root carries userData.idle(root, t).
  const built = model.build(THREE, P);
  for (const { object, delay } of built.parts) object.userData.entryDelay = delay;
  if (built.ground !== undefined) built.group.userData.groundY = built.ground;
  if (model.idle) built.group.userData.idle = (root, t) => model.idle(root, t);
  return built.group;
}
