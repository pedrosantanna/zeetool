import {
  ILLUSTRATION_BACKGROUNDS,
  LIGHTING_PRESETS,
  LOOK_INK,
  LOOP_IDS,
  MOTION_IDS,
  autoDarkTone,
  resolveLook,
  type AnimationSpec,
  type LightingPresetId,
  type Look,
  type LookLight,
  type LoopId,
  type MaterialSpec,
  type MotionId,
  type ObjectFile,
  type ParamValue,
  type ShaderPreset,
} from '@zee-tool/engine'

/**
 * Pure helpers behind the intent-based inspector: which "style" a material list and look amount to, and
 * the file edits that choosing a style, colour, light, background, shadow or motion makes. No React.
 */

export type StyleId = 'source' | 'pbr' | 'toon' | 'clay' | 'glass' | 'matcap' | 'pixel' | 'illustration' | 'plush'

export interface StyleInfo {
  id: StyleId
  label: string
  /** One line under the grid when the style is selected. */
  description: string
}

export const STYLES: readonly StyleInfo[] = [
  { id: 'source', label: 'Source', description: 'The mesh keeps its own materials and colours.' },
  { id: 'pbr', label: 'PBR', description: 'Physically based: realistic light, metal and roughness.' },
  { id: 'toon', label: 'Toon', description: 'Cel shading in flat bands, with an optional outline.' },
  { id: 'clay', label: 'Clay', description: 'Matte sculpting clay with a soft rim.' },
  { id: 'glass', label: 'Glass', description: 'Clear, refractive glass.' },
  { id: 'matcap', label: 'Matcap', description: 'Baked studio lighting from a sphere image; ignores the lights.' },
  { id: 'pixel', label: 'Pixel', description: 'Few colour levels in chunky screen pixels.' },
  { id: 'illustration', label: 'Illustration', description: 'Two tones, ink outlines and a flat cast shadow.' },
  { id: 'plush', label: 'Plush', description: 'Soft low-contrast bands with a fuzzy rim.' },
]

/** Styles whose shading the look applies to the mesh's own materials (`materials: []`). */
export const LOOK_STYLE_IDS = ['illustration', 'plush'] as const
const isLookStyle = (s: string): s is 'illustration' | 'plush' => s === 'illustration' || s === 'plush'

/** The main controls of each style, shown under the colour (keys of PRESET_PARAMS). */
export const STYLE_CONTROLS: Partial<Record<StyleId, readonly string[]>> = {
  pbr: ['metalness', 'roughness'],
  clay: ['roughness', 'rim'],
  glass: ['transmission', 'roughness'],
  matcap: ['matcap'],
  pixel: ['pixelSize', 'levels'],
  toon: ['bands', 'softness', 'outlinePx'],
  illustration: ['shade', 'k'],
  plush: ['bands', 'softness', 'fuzz'],
}

export interface Appearance {
  materials: MaterialSpec[]
  look: Look | undefined
}

/** The style of an object (or instance override): the first preset material, else the look style, else source. `custom` = a shader module or graph. */
export function styleOf(materials: readonly MaterialSpec[] | undefined, look?: Look): StyleId | 'custom' {
  const m = materials?.[0]
  if (m && 'preset' in m) return m.preset
  if (m) return 'custom'
  // Files store the legacy plush look as the felt style; this inspector still calls it plush (until the Visual tab).
  if (look && look.style === 'felt') return 'plush'
  if (look && isLookStyle(look.style)) return look.style
  return 'source'
}

/** The base colour of the first preset material, or `'auto'` (the preset default / the mesh's own colours). */
export function colorOf(materials: readonly MaterialSpec[] | undefined): string {
  const m = materials?.[0]
  if (m && 'preset' in m && typeof m.params.color === 'string') return m.params.color.toLowerCase()
  return 'auto'
}

/** A fresh look for objects that had none: outlines and the flat shadow only for the illustration style. */
export function baseLook(style: Look['style'] = 'source'): Look {
  return style === 'illustration' ? resolveLook({ style }) : resolveLook({ style, outline: { enabled: false }, shadow: 'contact' })
}

/** The look to edit (light, background, shadow): the file's, else a neutral one. */
export function lookOrBase(look: Look | undefined): Look {
  return look ?? baseLook('source')
}

const presetMaterial = (id: string, preset: ShaderPreset, params: Record<string, ParamValue>): MaterialSpec => ({ id, preset, params })

/**
 * Choosing a style. `withLook` false (a scene instance) keeps everything in the material: illustration and plush become
 * material presets and `source` removes the override. Objects use the look for illustration/plush on their own colours.
 */
export function applyStyle(current: Appearance, style: StyleId, withLook = true): Appearance {
  const id = current.materials[0]?.id ?? 'main'
  const color = colorOf(current.materials)
  const params: Record<string, ParamValue> = color === 'auto' ? {} : { color }
  if (!withLook) {
    return { materials: style === 'source' ? [] : [presetMaterial(id, style, params)], look: current.look }
  }
  if (isLookStyle(style)) {
    const base = current.look ?? baseLook(style)
    const look: Look = style === 'illustration' ? { ...base, style, outline: { ...base.outline, enabled: true } } : { ...base, style }
    return { materials: color === 'auto' ? [] : [presetMaterial(id, style, params)], look }
  }
  const look = current.look ? { ...current.look, style: 'source' as const, outline: { ...current.look.outline, enabled: false } } : undefined
  return { materials: style === 'source' ? [] : [presetMaterial(id, style, params)], look }
}

/** Choosing a colour (`'auto'` = the preset default, or the mesh's own colours for the look styles). */
export function applyColor(current: Appearance, style: StyleId, color: string, withLook = true): Appearance {
  if (style === 'source') return current
  const m = current.materials[0]
  const id = m?.id ?? 'main'
  const params: Record<string, ParamValue> = m && 'preset' in m && m.preset === style ? { ...m.params } : {}
  if (color === 'auto') delete params.color
  else params.color = color
  if (withLook && isLookStyle(style) && color === 'auto') return { ...current, materials: [] }
  return { ...current, materials: [presetMaterial(id, style, params), ...current.materials.slice(1)] }
}

/** One parameter of the first preset material. */
export function applyParam(materials: readonly MaterialSpec[], key: string, value: ParamValue): MaterialSpec[] {
  const m = materials[0]
  if (!m || !('preset' in m)) return [...materials]
  return [{ ...m, params: { ...m.params, [key]: value } }, ...materials.slice(1)]
}

// ---------------------------------------------------------------------------------------------
// Light
// ---------------------------------------------------------------------------------------------

export interface LightPreset {
  id: string
  label: string
  description: string
  azimuth: number
  elevation: number
}

/** Named key lights (azimuth/elevation of the look's light). */
export const LIGHT_PRESETS: readonly LightPreset[] = [
  { id: 'key-left', label: 'Key left', description: 'High from the front left, 30° round and 62° up. Short shadows to the back right.', azimuth: -30, elevation: 62 },
  { id: 'key-right', label: 'Key right', description: 'The same key from the front right; shadows fall to the back left.', azimuth: 30, elevation: 62 },
  { id: 'overhead', label: 'Overhead', description: 'Straight from above: the shadow sits under the object.', azimuth: 0, elevation: 88 },
  { id: 'front', label: 'Front', description: 'Low from the camera side: flat, even faces and few shadows.', azimuth: 0, elevation: 30 },
  { id: 'side', label: 'Side', description: 'Low from the right: long shadows that model the form.', azimuth: 90, elevation: 25 },
  { id: 'back', label: 'Back', description: 'From behind and above: a bright rim, the front in shade.', azimuth: 160, elevation: 40 },
]

export const CUSTOM_LIGHT = 'custom'

export function lightPresetOf(light: LookLight): string {
  return LIGHT_PRESETS.find((p) => p.azimuth === light.azimuth && p.elevation === light.elevation)?.id ?? CUSTOM_LIGHT
}

/** One line per scene lighting rig, shown under the select. */
export const RIG_DESCRIPTIONS: Record<LightingPresetId, string> = {
  studio: 'Key, fill and back light with a soft sky: the all-round default.',
  softbox: 'One broad soft light from above: gentle, product-like.',
  rim: 'Two lights from behind: bright edges, dark faces.',
  flat: 'Even light from everywhere: no shading, true colours.',
  dramatic: 'One hard light low from the side: deep contrast.',
  outdoor: 'Sun and sky: warm key, cool fill.',
  none: 'No rig: only the environment lights the scene.',
}

export const rigLabel = (id: LightingPresetId) => LIGHTING_PRESETS[id].label

// ---------------------------------------------------------------------------------------------
// Background
// ---------------------------------------------------------------------------------------------

/** Background swatches: the illustration backgrounds plus white, each with the dark tone shade and shadow mix toward. */
export const BACKGROUNDS: readonly { name: string; color: string; dark: string }[] = [
  { name: 'White', color: '#ffffff', dark: LOOK_INK },
  ...ILLUSTRATION_BACKGROUNDS.map((b) => ({ name: b.name, color: b.color.toLowerCase(), dark: b.dark })),
]

/** `'auto'` or the look background's colour (lower case, to match the swatches). */
export function backgroundOf(look: Look | undefined): string {
  return !look || look.background === 'auto' ? 'auto' : look.background.color.toLowerCase()
}

/** A look background for a colour: the swatch's own dark tone, else ink (or indigo on very dark colours). */
export function backgroundFor(color: string): Look['background'] {
  if (color === 'auto') return 'auto'
  const c = color.toLowerCase()
  const known = BACKGROUNDS.find((b) => b.color === c)
  return { color: c, dark: known?.dark ?? autoDarkTone(c) }
}

// ---------------------------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------------------------

export type MotionChoice = 'none' | MotionId | LoopId

export const MOTION_LABELS: Record<MotionChoice, string> = {
  none: 'None',
  spin: 'Spin',
  float: 'Float',
  bounce: 'Bounce',
  sway: 'Sway',
  pulse: 'Pulse',
  idle: 'Idle',
  walk: 'Walk',
  run: 'Run',
  jump: 'Jump',
  wave: 'Wave',
  dance: 'Dance',
}

/** The choices for an object: none and the motion presets; characters also get their loops. */
export function motionChoices(file: ObjectFile): MotionChoice[] {
  return ['none', ...MOTION_IDS, ...(file.mesh.kind === 'character' ? LOOP_IDS : [])]
}

const isMotion = (v: string): v is MotionId => (MOTION_IDS as readonly string[]).includes(v)
const isLoop = (v: string): v is LoopId => (LOOP_IDS as readonly string[]).includes(v)

function choiceOf(a: AnimationSpec): MotionChoice | null {
  if (a.source.kind === 'motion') return a.source.motion
  if (a.source.kind === 'loop') return a.source.loop
  return null
}

/** What plays: `none`, a motion preset or loop, or `custom` (a GLB clip). */
export function activeMotion(file: Pick<ObjectFile, 'animations' | 'activeAnimation'>): MotionChoice | 'custom' {
  const a = file.animations.find((x) => x.id === file.activeAnimation)
  if (!a) return 'none'
  return choiceOf(a) ?? 'custom'
}

/** Speed of the playing animation (1 when none plays). */
export function activeSpeed(file: Pick<ObjectFile, 'animations' | 'activeAnimation'>): number {
  return file.animations.find((x) => x.id === file.activeAnimation)?.speed ?? 1
}

/** A preset entry this inspector added (id = the motion name), safe to replace when another preset is picked. */
const isOwnMotionEntry = (a: AnimationSpec) => a.source.kind === 'motion' && a.id === a.source.motion

function uniqueAnimationId(base: string, taken: readonly AnimationSpec[]): string {
  const ids = new Set(taken.map((a) => a.id))
  if (!ids.has(base)) return base
  let n = 2
  while (ids.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}

/** Choosing a motion: plays an existing entry with that source or adds one; a replaced preset entry of this inspector is dropped. */
export function applyMotion(file: ObjectFile, choice: MotionChoice): Pick<ObjectFile, 'animations' | 'activeAnimation'> {
  const prev = file.animations.find((x) => x.id === file.activeAnimation)
  let animations = file.animations
  if (prev && isOwnMotionEntry(prev) && choiceOf(prev) !== choice) animations = animations.filter((a) => a !== prev)
  if (choice === 'none') return { animations, activeAnimation: null }
  const existing = animations.find((a) => choiceOf(a) === choice)
  if (existing) return { animations, activeAnimation: existing.id }
  const speed = prev?.speed ?? 1
  const source: AnimationSpec['source'] = isMotion(choice) ? { kind: 'motion', motion: choice } : { kind: 'loop', loop: isLoop(choice) ? choice : 'idle' }
  const entry: AnimationSpec = { id: uniqueAnimationId(choice, animations), source, speed, loop: true }
  return { animations: [...animations, entry], activeAnimation: entry.id }
}

/** Speed of the playing animation, clamped to the schema range. */
export function applySpeed(file: Pick<ObjectFile, 'animations' | 'activeAnimation'>, speed: number): AnimationSpec[] {
  const s = Math.min(4, Math.max(0.1, Math.round(speed * 100) / 100))
  return file.animations.map((a) => (a.id === file.activeAnimation ? { ...a, speed: s } : a))
}

/** Entry/idle toggles; both off removes `motion` (absent = neither plays). */
export function applyPartMotion(motion: ObjectFile['motion'], key: 'entry' | 'idle', on: boolean): ObjectFile['motion'] {
  const next = { entry: motion?.entry ?? false, idle: motion?.idle ?? false, [key]: on }
  return next.entry || next.idle ? next : undefined
}

/** An object file with `look`/`motion` set, or removed when undefined (the schema has them optional). */
export function withOptional(file: ObjectFile, patch: { look?: Look | undefined; motion?: ObjectFile['motion'] }): ObjectFile {
  const next: ObjectFile = { ...file }
  for (const key of ['look', 'motion'] as const) {
    if (!(key in patch)) continue
    const v = patch[key]
    if (v === undefined) delete next[key]
    else (next as unknown as Record<string, unknown>)[key] = v
  }
  return next
}
