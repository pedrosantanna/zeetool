// Node-safe: part tags. A part of a model says what kind of thing it is so a look can give each kind its own surface.
// The tag rides on the existing `userData.part` string as `<tag>` or `<tag>:<name>` ("garment:sweater"): the whole
// string stays the part's identity (outline ids, exploded view), the text before the colon is the tag.

/** Kinds of part a look can give a surface to, in the order the UI lists them. */
export const PART_TAGS = ['skin', 'hair', 'garment', 'footwear', 'accessory', 'prop'] as const
export type PartTag = (typeof PART_TAGS)[number]

/** Key of `look.surfaces`: a tag, `default` (every part without an entry of its own) or one named part (`garment:sweater`). */
export type SurfaceKey = PartTag | 'default' | `${PartTag}:${string}`

/** `look.surfaces` keys: a tag, `default`, or `<tag>:<name>` with a lower-case name. */
export const SURFACE_KEY_PATTERN = new RegExp(`^(default|(${PART_TAGS.join('|')})(:[a-z0-9][a-z0-9-]*)?)$`)

/** Material slot names that carry a tag (the procedural character has one mesh with two slots). */
export const SLOT_PART_TAGS: Readonly<Record<string, PartTag>> = Object.freeze({ 'zee-skin': 'skin', 'zee-outfit': 'garment' })

export const isPartTag = (v: unknown): v is PartTag => typeof v === 'string' && (PART_TAGS as readonly string[]).includes(v)

export interface PartRef {
  /** The part string (`userData.part`, or the tag a material slot name stands for); null for an untagged mesh. */
  key: string | null
  /** The tag: the text before the colon when it is one of `PART_TAGS`; null otherwise. */
  tag: PartTag | null
}

/** The tag of a part string: `garment:sweater` → `garment`, `skin` → `skin`, `tape` → null. */
export function partTag(part: string | null | undefined): PartTag | null {
  if (typeof part !== 'string' || part === '') return null
  const i = part.indexOf(':')
  const head = i < 0 ? part : part.slice(0, i)
  return isPartTag(head) ? head : null
}

interface PartNode {
  userData?: Record<string, unknown>
  parent?: PartNode | null
}

/**
 * The part of a mesh's material slot: a tagged material slot name first (`zee-skin`), else the nearest
 * `userData.part` string on the mesh or an ancestor (the same walk the outline ids use).
 */
export function partOf(object: PartNode | null | undefined, materialName?: string | null): PartRef {
  if (materialName && Object.hasOwn(SLOT_PART_TAGS, materialName)) {
    const tag = SLOT_PART_TAGS[materialName]!
    return { key: tag, tag }
  }
  for (let n = object ?? null; n; n = n.parent ?? null) {
    const part = n.userData?.part
    if (typeof part === 'string' && part !== '') return { key: part, tag: partTag(part) }
  }
  return { key: null, tag: null }
}

/**
 * The entries of a `look.surfaces`-shaped record that apply to a part, most general first: `default`, the tag, the
 * part string. A caller merges them leaf by leaf, so `garment:sweater` can add a pattern to what `garment` says.
 */
export function surfaceEntriesFor<T>(surfaces: Readonly<Record<string, T>> | null | undefined, part: PartRef): T[] {
  if (!surfaces) return []
  const out: T[] = []
  if (Object.hasOwn(surfaces, 'default')) out.push(surfaces.default!)
  if (part.tag && Object.hasOwn(surfaces, part.tag)) out.push(surfaces[part.tag]!)
  if (part.key && part.key !== part.tag && partTag(part.key) && Object.hasOwn(surfaces, part.key)) out.push(surfaces[part.key]!)
  return out
}
