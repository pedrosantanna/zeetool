---
name: zee-ui
description: Extend a Zee Tool workspace with zee.config.ts (presets, budgets), decide when to eject the app, write node-graph materials, and understand the Home, inventory and tab model of the UI.
---

# zee-ui

How the app is shaped and how to extend it without touching its source. Agents act through files and the `zee-tool` CLI, never through the DOM.

## When to use

- The user wants their own material or render presets, or stricter triangle and texture budgets.
- The user wants a node-graph material (a pattern or rim glow no preset has).
- The user wants to change the app itself, or asks where something is in the UI.

## Extend with zee.config.ts

`zee/zee.config.ts` is optional; everything in it is optional. A broken file shows a `zee.config.ts: <message>` banner in the app and the defaults stay. Invalid entries are skipped and reported; the rest still applies.

```ts
import { defineZeeConfig } from '@zee-tool/engine'

export default defineZeeConfig({
  presets: {
    // Shown in the Material preset bar after the built-ins.
    materials: [{ id: 'red-clay', label: 'Red clay', base: 'clay', params: { color: '#c0392b' } }],
    // Shown under "Workspace" in the Render dialog (and usable with `render --preset banner`).
    render: [
      { id: 'banner', label: 'Banner', group: 'social', width: 1500, height: 500, format: 'png', transparent: false, supersample: 2 },
    ],
    video: [
      { id: 'story-30', label: 'Story 30', group: 'social', width: 1080, height: 1920, fps: 30, container: 'mp4', codec: 'avc', bitrateMbps: 12 },
    ],
  },
  // Defaults for `zee-tool validate`; --max-tris and --max-texture win.
  budgets: { maxTriangles: 200_000, maxTexture: 2048 },
})
```

- Material `base` is `pbr | toon | pixel | matcap | clay | glass`; `params` are in `zee-shader` `references/presets.md`.
- Render `group` is `social | screen | icon`, `format` is `png | webp | jpg`, `supersample` is 1, 2 or 4. Video `group` is `social | screen | master | gif`; `codec` is `avc | vp9` and `bitrateMbps` is required unless `container` is `gif`.
- Ids must be unique and must not reuse a built-in preset id.
- Lighting presets and drawer panels are planned. They do not exist yet; do not write them.

## Eject (rare)

Prefer `zee.config.ts`. Eject only when the user must change the app's code.

```bash
npx zee-tool eject          # or: npx zee-tool init --eject
npx zee-tool eject --force  # re-eject; replaces zee/app/ including edits
```

Eject copies the packaged app into `zee/app/` (`src/`, `index.html`, a generated `package.json`, `tsconfig.json` and `vite.config.ts`, plus an `EJECTED.md`). Tests and build output are not copied. From then on `zee-tool dev` serves `zee/app/`. It is one way: it does not receive app updates. Delete `zee/app/` to go back. Commit before `--force`.

## Graph materials

A material may be a node graph instead of a preset or module: `{ "id", "graph": { "nodes", "edges", "output" } }` in the object's `materials`. At most 128 nodes, exactly one `output` node, `output` names it. Edges are `<nodeId>.<port>`; an input takes at most one edge. Unconnected inputs use the node's `params` values or defaults. This graph (three nodes) passes the schema:

```json
{
  "id": "rim-glow",
  "graph": {
    "nodes": [
      { "id": "rim", "type": "fresnel", "params": { "power": 3 }, "position": [0, 0] },
      { "id": "tint", "type": "color", "params": { "color": "#44aaff" }, "position": [0, 120] },
      { "id": "out", "type": "output", "params": { "roughness": 0.4 }, "position": [260, 40] }
    ],
    "edges": [
      { "from": "tint.color", "to": "out.color" },
      { "from": "rim.value", "to": "out.emissive" }
    ],
    "output": "out"
  }
}
```

- Node types: `uv time position normal color float vec3 texture noise fresnel mix add multiply subtract step smoothstep sin remap output`. Ports are declared in `GRAPH_NODES` (`packages/engine/src/shaders/graph/nodes.ts`).
- `output` inputs: `color`, `roughness`, `metalness`, `emissive`, `opacity`.
- `color` converts to `vec3`; `float` broadcasts to any vector type. The compiler rejects type mismatches and cycles; the app shows the error on the material, and the object renders with the default grey until it is fixed.
- `position` is only the editor layout. Ids are kebab-case.

## The UI model (for agents that drive it)

- **Home** is the first tab. It lists every asset as a card with a thumbnail, grouped as Scenes, Objects and Characters, with a search box (name or id) and a sort (name or recent change). Clicking a card opens it in a tab.
- **Inventory** is the left panel with the same assets. Files appear and disappear as the agent writes them: a file watcher reloads the tab.
- **Creating and importing happen only through you, the agent.** The app has no New or Import button: write the files (`zee-object`, `zee-scene`, `zee-character`) and they appear in Home and the Library live. The empty states tell the human to ask their agent.
- **Tabs**: one per open object or scene; only the active one renders. Middle-click or Cmd/Ctrl+W closes a tab.
- **Drawer** (right) holds Figma-style sections for the selection (transform, material, animation, deformers). **Timeline** (bottom) shows when the selection animates.
- Every edit the human makes is written back to the same JSON file, so re-read the file before editing it. Nothing lives only in memory.
- Do not script the DOM. Change files, then run `validate`, `render` or `export`.
