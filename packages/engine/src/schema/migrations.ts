/**
 * Upgrades an object file JSON from an older schema version to the current one, before zod runs.
 * v1 -> v2: `version` becomes 2; every other v1 field is valid in v2 unchanged.
 * v2 -> v3: `version` becomes 3 and `activeAnimation: null` is added; `rig`, `deformers` and
 * `animations` were reserved as null / [] / [] and are valid v3 values unchanged.
 */
export function migrateObjectFile(json: Record<string, unknown>): Record<string, unknown> {
  let out = json
  if (out.version === 1) out = { ...out, version: 2 }
  if (out.version === 2) out = { ...out, version: 3, activeAnimation: out.activeAnimation ?? null }
  return out
}
