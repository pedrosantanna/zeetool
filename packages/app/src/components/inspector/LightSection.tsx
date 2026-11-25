import { LIGHTING_PRESET_IDS, type SceneEnvironment, type SceneLighting } from '@zee-tool/engine'
import { Chip, ColorSwatch, NumberField, PanelSection, Row, Segmented, Select, SwatchRow, normalizeHex } from '../../ui'
import { Note, type Edit } from './controls'
import { BACKGROUNDS, RIG_DESCRIPTIONS, rigLabel } from './lookModel'

/** Scene light rig: preset and overall intensity (the style's own lights are under Parameters). */
export function SceneRigSection({ rig }: { rig: Edit<SceneLighting> }) {
  return (
    <PanelSection title="Scene light" storageKey="inspector.visual.light">
      {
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
      }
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
    <PanelSection title="Scene background" storageKey="inspector.visual.scenebg">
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
