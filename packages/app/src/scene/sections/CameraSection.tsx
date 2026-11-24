import { defaultSceneFile, type SceneCamera } from '@zee-tool/engine'
import { BUTTON_CLASS, NumField, Segmented, useSlice } from './sceneFields'
import type { SceneSectionProps } from './index'

/** Camera: projection, field of view, and the saved view (Set from view / Reset view). */
export function CameraSection(props: SceneSectionProps) {
  const { stage } = props
  const s = useSlice(props, 'camera', 'Camera')
  const cam = s.shown

  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label="Projection"
        value={cam.projection}
        options={[
          { value: 'perspective', label: 'Perspective', testId: 'scene-camera-projection-perspective' },
          { value: 'orthographic', label: 'Orthographic', testId: 'scene-camera-projection-orthographic' },
        ]}
        onPick={(projection) => s.commit((c) => ({ ...c, projection }))}
      />
      <NumField
        def={{ key: 'camera-fov', label: 'Field of view', min: 10, max: 120, step: 1 }}
        value={cam.fov}
        gesture={s.gesture}
        onValue={(fov) => s.update((c) => ({ ...c, fov }))}
      />
      <div className="flex gap-1">
        <button
          type="button"
          data-testid="scene-camera-from-view"
          disabled={!stage}
          onClick={() => {
            if (!stage) return
            const view: SceneCamera = stage.cameraFromView()
            s.replace(view)
          }}
          className={BUTTON_CLASS}
        >
          Set from view
        </button>
        <button
          type="button"
          data-testid="scene-camera-reset"
          onClick={() => s.replace(defaultSceneFile('x', 'x').camera)}
          className={BUTTON_CLASS}
        >
          Reset view
        </button>
      </div>
    </div>
  )
}
