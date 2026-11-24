import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { objectFileSchema } from '../src/schema/object.js'
// @ts-expect-error plain .mjs script without type declarations
import { renderObjectSchemaDoc } from '../../../scripts/gen-schema-docs.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const docPath = path.resolve(here, '../../../skills/zee-object/references/object-schema.md')

describe('object schema reference', () => {
  it('is up to date with the zod schema', () => {
    const rendered: string = renderObjectSchemaDoc(z.toJSONSchema(objectFileSchema))
    const committed = fs.readFileSync(docPath, 'utf8')
    expect(committed, 'object-schema.md is stale: run `pnpm docs:schema`').toBe(rendered)
  })
})
