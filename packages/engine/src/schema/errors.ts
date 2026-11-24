/** Thrown when a file fails schema validation. `path` is the offending file's path. */
export class SchemaError extends Error {
  readonly path: string
  readonly issues: { path: string; message: string }[]

  constructor(path: string, issues: { path: string; message: string }[]) {
    const first = issues[0]
    super(`${path}: ${first ? `${first.path}: ${first.message}` : 'invalid file'}`)
    this.name = 'SchemaError'
    this.path = path
    this.issues = issues
  }
}
