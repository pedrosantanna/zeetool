# Skills

Skills teach an AI agent how to work with Zee Tool. Each skill is a folder with a `SKILL.md` file (Agent Skills format): YAML frontmatter with `name` and `description`, followed by Markdown instructions. Skills use only files and the `zee-tool` CLI, so any agent that reads Markdown skills and runs shell commands can use them.

## Available

| Skill | Purpose |
| --- | --- |
| `zee-object` | Create or edit `*.object.json` files and their GLB meshes. |
| `zee-mesh` | Build procedural meshes from primitives, boolean operations, transforms and extrusions. |
| `zee-shader` | The material layer: shader presets, custom TSL modules and node graphs (`materials`), and how they combine with `look.style`. |
| `zee-render` | Render an object to PNG, WebP or JPG with a named preset (`zee-tool render`). |
| `zee-scene` | Compose scenes of object instances with camera, lighting, post effects and keyframed animation; render stills and videos. |
| `zee-rig` | Rig objects with a humanoid skeleton: GLB bone detection or a hand-written bone map. |
| `zee-animate` | Animate with procedural humanoid loops or GLB clips, deform meshes (bend, twist, taper, lattice) and play animations in scenes. |
| `zee-character` | Generate rigged humanoid characters from a style, proportions and colors. |
| `zee-style` | Make objects and scenes fit a visual style: build or adapt meshes (adapt ops, kit), set the style and camera with `zee-tool style`, exploded view. |
| `zee-export` | Export objects and scenes to GLB, glTF, OBJ, STL, PLY or USDZ, optimize for the web, and convert to FBX through Blender. |
| `zee-ui` | Extend a workspace with `zee.config.ts`, eject the app, write node-graph materials, and understand the Home, inventory and tab model. |

## Installing into a workspace

`npx zee-tool init` copies the skills into `zee/skills/` of the user's project. Claude Code loads them when that folder is symlinked or copied into `.claude/skills/`. For other agents, see your agent's documentation for the skills folder it reads.

## Maintaining

- Edit skills here, in `skills/`. `packages/cli/template/skills/` is a copy refreshed by `pnpm --filter zee-tool build`.
- `references/object-schema.md` (zee-object), `references/mesh-ops.md` (zee-mesh), `references/render-presets.md` (zee-render), `references/scene-schema.md` and `references/lighting-and-video.md` (zee-scene), `references/presets.md` and `references/styles.md` (zee-shader), `references/humanoid-bones.md` (zee-rig), `references/loops-and-deformers.md` (zee-animate), `references/character-params.md` (zee-character) and `references/formats.md` (zee-export) and `references/styles.md` (zee-style) are generated: run `pnpm docs:schema` after any change to those schemas or presets. To add a generated file, add a `{ out, render }` job to `buildDocJobs` in `scripts/gen-schema-docs.mjs` and a line to `packages/engine/test/schema-docs.test.ts`.
- `examples/zee/` must stay a byte copy of `packages/cli/template/`, skills included (`packages/cli/test/examples.test.ts` and `template-skills.test.ts` check it). After `pnpm --filter zee-tool build` refreshes the template: `rsync -a --delete --exclude renders/.thumbs packages/cli/template/ examples/zee/`.
