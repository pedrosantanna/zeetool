import { LIGHTING_PRESET_IDS, type Look, type LookShadow, type SceneEnvironment, type SceneLighting } from '@zee-tool/engine'
import { Chip, ColorSwatch, NumberField, PanelSection, Row, Segmented, Select, SwatchRow, normalizeHex } from '../../ui'
import { Note, SwitchRow, type Edit } from './controls'
import { BACKGROUNDS, CUSTOM_LIGHT, LIGHT_PRESETS, RIG_DESCRIPTIONS, backgroundFor, backgroundOf, lightPresetOf, lookOrBase, rigLabel } from './lookModel'

const patchLook = (fn: (l: Look) => Look) => (base: Look | undefined) => fn(lookOrBase(base))

/** Key light of the look: named presets with a one-line description, azimuth, elevation, follow camera. */
function KeyLight({ edit }: { edit: Edit<Look | undefined> }) {
  const light = lookOrBase(edit.shown).light
  const preset = lightPresetOf(light)
  const info = LIGHT_PRESETS.find((p) => p.id === preset)
  const setLight = (patch: Partial<Look['light']>, live = false) => {
    const fn = patchLook((l) => ({ ...l, light: { ...l.light, ...patch } }))
    if (live) edit.update(fn)
    else edit.set(fn)
  }
  return (
    <>
      <Row label="Light" hint={info ? info.description : `Azimuth ${light.azimuth}°, elevation ${light.elevation}°.`}>
        <Select
          label="Light"
          testId="look-light-preset"
          className="w-full"
          value={preset}
          onChange={(id) => {
            const p = LIGHT_PRESETS.find((x) => x.id === id)
            if (p) setLight({ azimuth: p.azimuth, elevation: p.elevation })
          }}
          options={[
            ...LIGHT_PRESETS.map((p) => ({ value: p.id, label: p.label })),
            ...(preset === CUSTOM_LIGHT ? [{ value: CUSTOM_LIGHT, label: 'Custom' }] : []),
          ]}
        />
      </Row>
      <Row label="Azimuth">
        <NumberField
          label="Azimuth"
          testId="look-light-azimuth"
          value={light.azimuth}
          min={-180}
          max={180}
          integer
          unit="°"
          onChange={(azimuth) => setLight({ azimuth }, true)}
          onCommit={() => edit.end('commit')}
          className="w-full"
        />
      </Row>
      <Row label="Elevation">
        <NumberField
          label="Elevation"
          testId="look-light-elevation"
          value={light.elevation}
          min={1}
          max={90}
          integer
          unit="°"
          onChange={(elevation) => setLight({ elevation }, true)}
          onCommit={() => edit.end('commit')}
          className="w-full"
        />
      </Row>
      <SwitchRow label="Light follows the camera" testId="look-light-follow" checked={light.followCamera} onChange={(followCamera) => setLight({ followCamera })} />
    </>
  )
}

export interface LightSectionProps {
  look: Edit<Look | undefined>
  /** Scenes: the light rig (preset, intensity). The key light rows then show only when the scene has a look. */
  rig?: Edit<SceneLighting>
}

export function LightSection({ look, rig }: LightSectionProps) {
  return (
    <PanelSection title="Light" storageKey="inspector.visual.light">
      {rig && (
        <>
          <Row label="Rig" hint={RIG_DESCRIPTIONS[rig.shown.preset]}>
            <Select
              label="Light rig"
              testId="scene-light-rig"
              className="w-full"
              value={rig.shown.preset}
              onChange={(preset) => rig.set((x) => ({ ...x, preset }))}
              options={LIGHTING_PRESET_IDS.map((id) => ({ value: id, label: rigLabel(id) }))}
            />
          </Row>
          <Row label="Intensity">
            <NumberField
              label="Light intensity"
              testId="scene-light-intensity"
              value={rig.shown.intensity}
              min={0}
              max={10}
              step={0.05}
              onChange={(intensity) => rig.update((x) => ({ ...x, intensity }))}
              onCommit={() => rig.end('commit')}
              className="w-full"
            />
          </Row>
        </>
      )}
      {(!rig || look.shown) && <KeyLight edit={look} />}
    </PanelSection>
  )
}

/** Object background: the look's colour (with its dark tone), or Automatic (the stage's). */
export function BackgroundSection({ edit }: { edit: Edit<Look | undefined> }) {
  const value = backgroundOf(edit.shown)
  const colors = BACKGROUNDS.map((b) => b.color)
  const set = (color: string, live = false) => {
    const fn = patchLook((l) => ({ ...l, background: backgroundFor(color) }))
    if (live) edit.update(fn)
    else edit.set(fn)
  }
  return (
    <PanelSection title="Background" storageKey="inspector.visual.background">
      <div className="flex items-start gap-1.5">
        <SwatchRow label="Background" auto colors={value !== 'auto' && !colors.includes(value) ? [...colors, value] : colors} value={value} onChange={(c) => set(c)} className="min-w-0 flex-1" />
        <ColorSwatch
          label="Custom background"
          testId="look-background-custom"
          value={value === 'auto' ? '#f4f1ed' : value}
          onChange={(c) => {
            const hex = normalizeHex(c)
            if (hex) set(hex, true)
          }}
          onCommit={() => edit.end('commit')}
        />
      </div>
      <Note>Automatic follows the canvas. A transparent background is an export option.</Note>
    </PanelSection>
  )
}

const ENV_KINDS = [
  { value: 'studio', label: 'Studio' },
  { value: 'sky', label: 'Sky' },
  { value: 'none', label: 'None' },
] as const

/** Scene background: Automatic (the environment), a colour, or transparent; and the environment kind. */
export function SceneBackgroundSection({ edit }: { edit: Edit<SceneEnvironment> }) {
  const env = edit.shown
  const value = env.background === 'color' ? env.color.toLowerCase() : env.background === 'transparent' ? 'transparent' : 'auto'
  const colors = BACKGROUNDS.map((b) => b.color)
  const pick = (next: SceneEnvironment, live = false) => {
    if (live) edit.update(() => next)
    else edit.set(() => next)
  }
  return (
    <PanelSection title="Background" storageKey="inspector.visual.background">
      <div className="flex items-start gap-1.5">
        <SwatchRow
          label="Background"
          auto
          colors={value !== 'auto' && value !== 'transparent' && !colors.includes(value) ? [...colors, value] : colors}
          value={value}
          onChange={(c) => pick(c === 'auto' ? { ...env, background: 'environment' } : { ...env, background: 'color', color: c })}
          className="min-w-0 flex-1"
        />
        <ColorSwatch
          label="Custom background"
          testId="scene-background-custom"
          value={env.color}
          onChange={(c) => {
            const hex = normalizeHex(c)
            if (hex) pick({ ...env, background: 'color', color: hex }, true)
          }}
          onCommit={() => edit.end('commit')}
        />
      </div>
      <div>
        <Chip data-testid="scene-background-transparent" selected={value === 'transparent'} onClick={() => pick({ ...env, background: value === 'transparent' ? 'environment' : 'transparent' })}>
          Transparent
        </Chip>
      </div>
      <Row label="Environment">
        <Segmented
          label="Environment"
          size="sm"
          fullWidth
          value={env.kind === 'hdri' ? 'studio' : env.kind}
          onChange={(kind) => pick({ ...env, kind })}
          options={ENV_KINDS}
        />
      </Row>
      {env.kind === 'hdri' && <Note>An HDRI lights this scene; change it under Advanced.</Note>}
    </PanelSection>
  )
}

const SHADOWS: { value: LookShadow; label: string }[] = [
  { value: 'flat', label: 'Flat' },
  { value: 'contact', label: 'Contact' },
  { value: 'none', label: 'None' },
]

const SHADOW_NOTES: Record<LookShadow, string> = {
  flat: 'A hard cast shadow on the ground in the background’s dark tone.',
  contact: 'A soft blob right under the model.',
  none: 'No ground shadow.',
}

export function ShadowSection({ edit }: { edit: Edit<Look | undefined> }) {
  const shadow = edit.shown?.shadow ?? 'none'
  return (
    <PanelSection title="Shadow" storageKey="inspector.visual.shadow">
      <Segmented
        label="Shadow"
        fullWidth
        value={shadow}
        onChange={(s) => edit.set(patchLook((l) => ({ ...l, shadow: s })))}
        options={SHADOWS}
      />
      <Note>{SHADOW_NOTES[shadow]}</Note>
    </PanelSection>
  )
}
