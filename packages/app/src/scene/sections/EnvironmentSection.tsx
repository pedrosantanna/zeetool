import { useState } from 'react'
import { ENVIRONMENT_KINDS, type EnvironmentKind } from '@zee-tool/engine'
import { FIELD_CLASS, FIELD_INPUT_CLASS, ParamField } from '../../components/ParamField'
import { NumField, Row, Segmented, useSlice } from './sceneFields'
import type { SceneSectionProps } from './index'

const KIND_LABELS: Record<EnvironmentKind, string> = { studio: 'Studio', sky: 'Sky', hdri: 'HDRI', none: 'None' }
const BACKGROUNDS = [
  { value: 'environment', label: 'Environment' },
  { value: 'color', label: 'Color' },
  { value: 'transparent', label: 'Transparent' },
] as const

/** Environment: kind (with HDRI path), intensity, background (color) and blur. */
export function EnvironmentSection(props: SceneSectionProps) {
  const s = useSlice(props, 'environment', 'Environment')
  const e = s.shown
  /** HDRI picked but no path yet: the file stays valid until a path is committed. */
  const [pendingHdri, setPendingHdri] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const kind: EnvironmentKind = pendingHdri ? 'hdri' : e.kind

  const pickKind = (next: EnvironmentKind) => {
    if (next === 'hdri' && !e.hdri) {
      setPendingHdri(true)
      return
    }
    setPendingHdri(false)
    s.commit((x) => ({ ...x, kind: next }))
  }

  const commitPath = () => {
    if (draft === null) return
    const t = draft.trim()
    setDraft(null)
    if (t === '' || t === e.hdri) return
    setPendingHdri(false)
    s.commit((x) => ({ ...x, kind: 'hdri', hdri: t }))
  }

  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label="Environment kind"
        value={kind}
        options={ENVIRONMENT_KINDS.map((k) => ({ value: k, label: KIND_LABELS[k], testId: `scene-env-kind-${k}` }))}
        onPick={pickKind}
      />
      {kind === 'hdri' && (
        <Row label="HDRI path">
          <div className={FIELD_CLASS}>
            <input
              data-testid="scene-env-hdri"
              aria-label="HDRI path"
              placeholder="./sky.hdr"
              autoComplete="off"
              spellCheck={false}
              value={draft ?? e.hdri ?? ''}
              onChange={(ev) => setDraft(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') {
                  ev.preventDefault()
                  commitPath()
                } else if (ev.key === 'Escape') {
                  setDraft(null)
                }
              }}
              onBlur={commitPath}
              className={`${FIELD_INPUT_CLASS} pl-1 font-mono text-[11px]`}
            />
          </div>
        </Row>
      )}
      <NumField
        def={{ key: 'env-intensity', label: 'Intensity', min: 0, max: 10, step: 0.05 }}
        value={e.intensity}
        gesture={s.gesture}
        onValue={(intensity) => s.update((x) => ({ ...x, intensity }))}
      />
      <Segmented
        label="Background"
        value={e.background}
        options={BACKGROUNDS.map((b) => ({ ...b, testId: `scene-env-background-${b.value}` }))}
        onPick={(background) => s.commit((x) => ({ ...x, background }))}
      />
      <ParamField
        def={{ key: 'env-color', label: 'Color', type: 'color', default: e.color }}
        value={e.color}
        onChange={(v) => s.update((x) => ({ ...x, color: String(v) }))}
        onCommitGesture={() => s.gesture.end('commit')}
        onCancelGesture={() => s.gesture.end('cancel')}
      />
      <NumField
        def={{ key: 'env-blur', label: 'Blur', min: 0, max: 1, step: 0.01 }}
        value={e.blur}
        gesture={s.gesture}
        onValue={(blur) => s.update((x) => ({ ...x, blur }))}
      />
    </div>
  )
}
