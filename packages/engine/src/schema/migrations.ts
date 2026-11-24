/**
 * Upgrades an object file JSON from an older schema version to the current one, before zod runs.
 * v1 -> v2: `version` becomes 2; every other v1 field is valid in v2 unchanged (`materials` was
 * reserved as `[]`, and `[]` is a valid v2 value).
 */
export function migrateObjectFile(json: Record<string, unknown>): Record<string, unknown> {
  if (json.version === 1) return { ...json, version: 2 }
  return json
}
