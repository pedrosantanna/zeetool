// Static checks on workspace JS modules (`*.tsl.js` shaders, `*.model.js` models). No three.js, Node-safe:
// exported from the engine root so the CLI and the dev server share one implementation.

/**
 * Token scan for module imports: strips comments and string/template contents, then looks for
 * `import` as a statement or call and `export ... from`. The module is never executed.
 */
export function hasModuleImports(source: string): boolean {
  let out = ''
  for (let i = 0; i < source.length; ) {
    const c = source[i] as string
    const n = source[i + 1]
    if (c === '/' && n === '/') {
      while (i < source.length && source[i] !== '\n') i++
    } else if (c === '/' && n === '*') {
      const end = source.indexOf('*/', i + 2)
      i = end < 0 ? source.length : end + 2
    } else if (c === '"' || c === "'" || c === '`') {
      i++
      while (i < source.length && source[i] !== c) i += source[i] === '\\' ? 2 : 1
      i++
      out += '""'
    } else {
      out += c
      i++
    }
  }
  return /(^|[^\w$.])import(?![\w$])\s*(?:[\w${*"]|\()/.test(out) || /(^|[^\w$.])export\b[^;]*?\bfrom\s*""/.test(out)
}
