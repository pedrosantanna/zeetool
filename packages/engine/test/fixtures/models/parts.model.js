// Fixture: three parts (base, post, cap) with entry delays 0, 0.1 and 0.5, for the entry-motion tests.
// Zee Tool model module. No imports: `kit` is the engine's modelling kit (skills/zee-mesh).
export default function build(kit, params = {}) {
  const { THREE, palette: P } = kit;
  const g = new THREE.Group();

  const base = kit.group([kit.block(1.4, 0.2, 1.0, P.butter[300], [0, 0, 0], { part: 'base' })]);
  const post = kit.group([kit.block(0.3, 0.8, 0.3, P.indigo[600], [0, 0.2, 0], { part: 'post' })]);
  const cap = kit.group([kit.block(0.6, 0.15, 0.6, P.peach[300], [0, 1.0, 0], { part: 'cap' })]);

  const parts = [[base, 0], [post, 0.1], [cap, 0.5]];
  for (const [object, delay] of parts) {
    object.userData.entryDelay = delay;
    g.add(object);
  }
  g.userData.idle = (root, t) => {
    cap.position.y = Math.sin(t * 2) * 0.02;
  };
  return g;
}
