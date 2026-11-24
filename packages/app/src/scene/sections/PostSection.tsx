import { POST_EFFECT_KINDS, type PostEffect } from '@zee-tool/engine'
import type { ParamDef } from '@zee-tool/engine'
import { BUTTON_CLASS, NumField, useSlice } from './sceneFields'
import type { SceneSectionProps } from './index'

type Kind = PostEffect['kind']
type Field = Omit<ParamDef, 'type' | 'default'>

const LABELS: Record<Kind, string> = {
  bloom: 'Bloom',
  vignette: 'Vignette',
  colorGrade: 'Color grade',
  pixelate: 'Pixelate',
  grain: 'Grain',
}

const FIELDS: Record<Kind, Field[]> = {
  bloom: [
    { key: 'strength', label: 'Strength', min: 0, max: 3, step: 0.01 },
    { key: 'radius', label: 'Radius', min: 0, max: 1, step: 0.01 },
    { key: 'threshold', label: 'Threshold', min: 0, max: 1, step: 0.01 },
  ],
  vignette: [
    { key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.01 },
    { key: 'softness', label: 'Softness', min: 0, max: 1, step: 0.01 },
  ],
  colorGrade: [
    { key: 'exposure', label: 'Exposure', min: -5, max: 5, step: 0.05 },
    { key: 'contrast', label: 'Contrast', min: 0, max: 2, step: 0.01 },
    { key: 'saturation', label: 'Saturation', min: 0, max: 2, step: 0.01 },
  ],
  pixelate: [{ key: 'size', label: 'Size', min: 1, max: 64, step: 1, integer: true }],
  grain: [{ key: 'amount', label: 'Amount', min: 0, max: 1, step: 0.01 }],
}

const DEFAULTS: Record<Kind, PostEffect> = {
  bloom: { kind: 'bloom', strength: 0.6, radius: 0.4, threshold: 0.85 },
  vignette: { kind: 'vignette', amount: 0.35, softness: 0.5 },
  colorGrade: { kind: 'colorGrade', exposure: 0, contrast: 1, saturation: 1 },
  pixelate: { kind: 'pixelate', size: 6 },
  grain: { kind: 'grain', amount: 0.15 },
}

function numberOf(effect: PostEffect, key: string): number {
  return (effect as unknown as Record<string, number>)[key] ?? 0
}

/** Post: ordered effect list with per-effect fields, add, remove and reorder. */
export function PostSection(props: SceneSectionProps) {
  const s = useSlice(props, 'post', 'Post')
  const effects = s.shown.effects

  const edit = (i: number, key: string, v: number) =>
    s.update((p) => ({ effects: p.effects.map((e, j) => (j === i ? ({ ...e, [key]: v } as PostEffect) : e)) }))
  const move = (i: number, by: -1 | 1) =>
    s.commit((p) => {
      const list = [...p.effects]
      const [item] = list.splice(i, 1)
      list.splice(i + by, 0, item!)
      return { effects: list }
    })

  return (
    <div className="flex flex-col gap-2">
      {effects.length === 0 && <p className="text-muted">No effects. Add one below.</p>}
      {effects.map((effect, i) => (
        <div key={i} data-testid={`scene-post-effect-${i}`} data-kind={effect.kind} className="flex flex-col gap-1.5 rounded-sm border border-border p-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="font-medium">{LABELS[effect.kind]}</span>
            <div className="flex gap-0.5">
              <button type="button" data-testid={`scene-post-up-${i}`} aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={BUTTON_CLASS}>
                ↑
              </button>
              <button
                type="button"
                data-testid={`scene-post-down-${i}`}
                aria-label="Move down"
                title="Move down"
                disabled={i === effects.length - 1}
                onClick={() => move(i, 1)}
                className={BUTTON_CLASS}
              >
                ↓
              </button>
              <button
                type="button"
                data-testid={`scene-post-remove-${i}`}
                aria-label="Remove effect"
                title="Remove effect"
                onClick={() => s.commit((p) => ({ effects: p.effects.filter((_, j) => j !== i) }))}
                className={`${BUTTON_CLASS} hover:text-danger`}
              >
                ×
              </button>
            </div>
          </div>
          {FIELDS[effect.kind].map((f) => (
            <NumField
              key={`${i}-${effect.kind}-${f.key}`}
              def={{ ...f, key: `post-${i}-${f.key}` }}
              value={numberOf(effect, f.key)}
              gesture={s.gesture}
              onValue={(v) => edit(i, f.key, v)}
            />
          ))}
        </div>
      ))}
      <select
        data-testid="scene-post-add"
        aria-label="Add effect"
        value=""
        onChange={(e) => {
          const kind = e.target.value as Kind
          if (!kind) return
          s.commit((p) => ({ effects: [...p.effects, { ...DEFAULTS[kind] }] }))
        }}
        className="h-6 w-full min-w-0 rounded-sm border border-transparent bg-panel-raised px-1 text-foreground outline-none hover:border-border focus-visible:border-accent"
      >
        <option value="">Add effect…</option>
        {POST_EFFECT_KINDS.map((k) => (
          <option key={k} value={k}>
            {LABELS[k]}
          </option>
        ))}
      </select>
    </div>
  )
}
