# Skills

Skills teach an AI agent how to work with Zee Tool. Each skill is a folder with a `SKILL.md` file (Agent Skills format): YAML frontmatter with `name` and `description`, followed by Markdown instructions. Skills use only files and the `zee-tool` CLI, so any agent that reads Markdown skills and runs shell commands can use them.

## Available

| Skill | Purpose |
| --- | --- |
| `zee-object` | Create or edit `*.object.json` files and their GLB meshes. |

Planned skills (see section 8 of `docs/superpowers/specs/2026-11-24-zee-tool-design.md`): `zee-mesh`, `zee-shader`, `zee-rig`, `zee-animate`, `zee-scene`, `zee-render`, `zee-export`, `zee-character`, `zee-ui`.

## Installing into a workspace

`npx zee-tool init` copies the skills into `zee/skills/` of the user's project. Claude Code loads them when that folder is symlinked or copied into `.claude/skills/`. For other agents, see your agent's documentation for the skills folder it reads.

## Maintaining

- Edit skills here, in `skills/`. `packages/cli/template/skills/` is a copy refreshed by `pnpm --filter zee-tool build`.
- `skills/zee-object/references/object-schema.md` is generated: run `pnpm docs:schema` after any change to the object schema.
