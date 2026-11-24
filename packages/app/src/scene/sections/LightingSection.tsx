import { LIGHTING_PRESETS, LIGHTING_PRESET_IDS } from '@zee-tool/engine'
import { NumField, Segmented, useSlice } from './sceneFields'
import type { SceneSectionProps } from './index'

/** Lighting: rig preset, intensity and rotation around Y. */
export function LightingSection(props: SceneSectionProps) {
  const s = useSlice(props, 'lighting', 'Lighting')
  const l = s.shown

  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label="Lighting preset"
        value={l.preset}
        options={LIGHTING_PRESET_IDS.map((id) => ({
          value: id,
          label: LIGHTING_PRESETS[id].label,
          testId: `scene-lighting-preset-${id}`,
        }))}
        onPick={(preset) => s.commit((x) => ({ ...x, preset }))}
      />
      <NumField
        def={{ key: 'lighting-intensity', label: 'Intensity', min: 0, max: 10, step: 0.05 }}
        value={l.intensity}
        gesture={s.gesture}
        onValue={(intensity) => s.update((x) => ({ ...x, intensity }))}
      />
      <NumField
        def={{ key: 'lighting-rotation', label: 'Rotation (°)', min: -180, max: 180, step: 1 }}
        value={l.rotation}
        gesture={s.gesture}
        onValue={(rotation) => s.update((x) => ({ ...x, rotation }))}
      />
    </div>
  )
}
