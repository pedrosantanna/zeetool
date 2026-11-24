import { useRef } from 'react'
import {
  CHARACTER_STYLES,
  defaultObjectFile,
  type CharacterParams,
  type CharacterStyle,
  type MeshSource,
  type ObjectFile,
  type ParamDef,
} from '@zee-tool/engine'
import { ParamField } from './ParamField'
import { useObjectSlice, type ObjectSectionProps } from './objectSections'
import { BUTTON_CLASS, Segmented } from '../scene/sections/sceneFields'

type CharacterMesh = Extract<MeshSource, { kind: 'character' }>
type ParamKey = keyof CharacterParams

/** Trailing throttle of live mesh rebuilds (`stage.setObject`) while a field is dragged. */
export const CHARACTER_LIVE_THROTTLE_MS = 150

export const DEFAULT_CHARACTER_MESH: CharacterMesh = {
  kind: 'character',
  style: 'stylized',
  params: { height: 0.5, build: 0.5, genderPresentation: 0, headScale: 0.5, legLength: 0.5, shoulderWidth: 0.5 },
  skin: '#e8b996',
  outfit: '#3b5bdb',
}

/** A new character object: default body, procedural rig, the idle loop playing. */
export function newCharacterFile(id: string, name: string): ObjectFile {
  return {
    ...defaultObjectFile(id, name, structuredClone(DEFAULT_CHARACTER_MESH)),
    rig: { kind: 'procedural' },
    animations: [{ id: 'idle', source: { kind: 'loop', loop: 'idle' }, speed: 1, loop: true }],
    activeAnimation: 'idle',
  }
}

/** mulberry32: small, fast, deterministic. */
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const round2 = (v: number) => Math.round(v * 100) / 100

/** Body params from `seed` (same seed, same body): 0..1, genderPresentation -1..1, two decimals. */
export function randomCharacterParams(seed: number): CharacterParams {
  const next = rng(seed * 2654435761)
  return {
    height: round2(next()),
    build: round2(next()),
    genderPresentation: round2(next() * 2 - 1),
    headScale: round2(next()),
    legLength: round2(next()),
    shoulderWidth: round2(next()),
  }
}

const STYLE_LABEL: Record<CharacterStyle, string> = { stylized: 'Stylized', realistic: 'Realistic', videogame: 'Videogame' }

const PARAMS: { key: ParamKey; label: string; min: number }[] = [
  { key: 'height', label: 'Height', min: 0 },
  { key: 'build', label: 'Build', min: 0 },
  { key: 'genderPresentation', label: 'Masculine ↔ Feminine presentation', min: -1 },
  { key: 'headScale', label: 'Head size', min: 0 },
  { key: 'legLength', label: 'Leg length', min: 0 },
  { key: 'shoulderWidth', label: 'Shoulder width', min: 0 },
]

const numberDef = (key: string, label: string, min: number, value: number): ParamDef => ({
  key,
  label,
  type: 'number',
  default: value,
  min,
  max: 1,
  step: 0.01,
})

/**
 * Character generator panel (objects with `mesh.kind === 'character'`): style, body params, skin and
 * outfit colors, Randomize. Live edits rebuild the mesh through `onLive` (throttled); one commit per gesture.
 */
export function CharacterPanel(props: ObjectSectionProps) {
  const isCharacter = props.file.mesh.kind === 'character'
  const slice = useObjectSlice(props, 'mesh', 'Character', CHARACTER_LIVE_THROTTLE_MS)
  /** Randomize clicks so far: the seed of the next body. */
  const clicks = useRef(0)
  if (!isCharacter || slice.shown.kind !== 'character') return null
  const mesh = slice.shown

  const update = (patch: (m: CharacterMesh) => CharacterMesh) =>
    slice.update((m) => (m.kind === 'character' ? patch(m) : m))
  const commit = (patch: (m: CharacterMesh) => CharacterMesh, label: string) =>
    slice.commit((m) => (m.kind === 'character' ? patch(m) : m), label)

  return (
    <div className="flex flex-col gap-1.5">
      <Segmented<CharacterStyle>
        label="Style"
        value={mesh.style}
        options={CHARACTER_STYLES.map((s) => ({ value: s, label: STYLE_LABEL[s], testId: `character-style-${s}` }))}
        onPick={(style) => commit((m) => ({ ...m, style }), 'Character style')}
      />
      {PARAMS.map(({ key, label, min }) => (
        // The long presentation label goes above its field instead of being truncated.
        <div key={key} className={key === 'genderPresentation' ? '[&>div]:grid-cols-1' : undefined}>
          <ParamField
            testId={`character-param-${key}`}
            def={numberDef(key, label, min, mesh.params[key])}
            value={mesh.params[key]}
            onChange={(v) => update((m) => ({ ...m, params: { ...m.params, [key]: Number(v) } }))}
            onCommitGesture={() => slice.end('commit')}
            onCancelGesture={() => slice.end('cancel')}
          />
        </div>
      ))}
      {(['skin', 'outfit'] as const).map((key) => (
        <ParamField
          key={key}
          testId={`character-param-${key}`}
          def={{ key, label: key === 'skin' ? 'Skin' : 'Outfit', type: 'color', default: mesh[key] }}
          value={mesh[key]}
          onChange={(v) => update((m) => ({ ...m, [key]: String(v) }))}
          onCommitGesture={() => slice.end('commit')}
          onCancelGesture={() => slice.end('cancel')}
        />
      ))}
      <button
        type="button"
        data-testid="character-randomize"
        title="New random body proportions (style and colors are kept)"
        onClick={() => {
          clicks.current += 1
          const params = randomCharacterParams(clicks.current)
          commit((m) => ({ ...m, params }), 'Randomize character')
        }}
        className={`${BUTTON_CLASS} mt-1 self-start`}
      >
        Randomize
      </button>
    </div>
  )
}
