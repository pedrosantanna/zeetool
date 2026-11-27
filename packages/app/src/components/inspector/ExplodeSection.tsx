import { resolveLook, type Look, type LookExplode } from '@zee-tool/engine'
import { PanelSection, Row, Segmented, Slider, Switch } from '../../ui'
import type { Edit } from './controls'
import { Note } from './controls'

/** Spread used when the view is switched on. */
export const EXPLODE_START: LookExplode = { amount: 1, axis: 'y' }

export interface ExplodeSectionProps {
  /** The look being edited (an object's or a scene's); `undefined` = the file has none. */
  edit: Edit<Look | undefined>
  /** How many parts can move (an object's parts, a scene's instances); `null` while unknown. Fewer than two disables the section. */
  parts: number | null
  /** What the parts are called in the hint. */
  noun?: 'parts' | 'instances'
}

const AXES = ['x', 'y', 'z'] as const

/** The look with `look.explode` replaced; no look yet starts from the defaults, and `undefined` drops the field (assembled). */
export function withExplode(look: Look | undefined, explode: LookExplode | undefined): Look {
  const { explode: _old, ...rest } = look ?? resolveLook()
  return explode ? { ...rest, explode } : rest
}

/**
 * Exploded view of the Visual tab: an on/off, the amount and the axis of `look.explode`. Every edit goes through
 * the look's edit (live while dragging, one commit at the end), like the style parameters. Off removes the field.
 * Disabled with a hint when there is nothing to spread (fewer than two parts).
 */
export function ExplodeSection({ edit, parts, noun = 'parts' }: ExplodeSectionProps) {
  const spec = edit.shown?.explode
  const on = spec !== undefined && spec.amount > 0
  const blocked = parts !== null && parts < 2
  const amount = spec?.amount ?? EXPLODE_START.amount
  const axis = spec?.axis ?? EXPLODE_START.axis
  const put = (explode: LookExplode | undefined) => (look: Look | undefined) => withExplode(look, explode)

  return (
    <PanelSection
      title="Exploded view"
      storageKey="inspector.visual.explode"
      actions={<Switch label="Exploded view" testId="explode-on" checked={on} disabled={blocked} onChange={(next) => edit.set(put(next ? { amount: spec?.amount || EXPLODE_START.amount, axis } : undefined))} />}
    >
      {blocked && <Note testId="explode-hint">{noun === 'parts' ? 'This object has a single part, so there is nothing to spread.' : 'A scene needs at least two instances to spread.'}</Note>}
      <Slider
        label="Amount"
        testId="explode-amount"
        value={on ? amount : 0}
        min={0}
        max={4}
        step={0.05}
        disabled={blocked}
        onChange={(v) => edit.update(put({ amount: v, axis }))}
        onCommit={(v) => {
          if (v <= 0) edit.set(put(undefined))
          else edit.end('commit')
        }}
      />
      <Row label="Axis">
        <Segmented
          label="Axis"
          size="sm"
          fullWidth
          disabled={blocked || spec === undefined}
          value={axis}
          onChange={(a) => edit.set(put({ amount: amount > 0 ? amount : EXPLODE_START.amount, axis: a as LookExplode['axis'] }))}
          options={AXES.map((a) => ({ value: a, label: a.toUpperCase() }))}
        />
      </Row>
    </PanelSection>
  )
}
