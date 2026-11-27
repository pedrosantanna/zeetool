import type { Look, SceneEnvironment, SceneFile, SceneInstance, SceneLighting } from '@zee-tool/engine'
import { useMemo } from 'react'
import { PanelSection } from '../../ui'
import { CameraSection } from '../../scene/sections/CameraSection'
import { EnvironmentSection } from '../../scene/sections/EnvironmentSection'
import { InstanceSection } from '../../scene/sections/InstanceSection'
import { LightingSection } from '../../scene/sections/LightingSection'
import { PostSection } from '../../scene/sections/PostSection'
import type { SceneSectionProps } from '../../scene/sections'
import { AdvancedSection } from './AdvancedSection'
import { useEdit, type Edit } from './controls'
import { SceneBackgroundSection, SceneRigSection } from './LightSection'
import { LookSection } from './LookSection'
import type { Appearance } from './lookModel'
import type { StyleThumbSource } from './PresetPreview'
import { ExplodeSection } from './ExplodeSection'
import { StylePanel } from './StylePanel'

/** One field of the scene file with the scene tab's live/commit/reload plumbing. */
function useSceneEdit<T>(props: SceneSectionProps, value: T, apply: (file: SceneFile, v: T) => SceneFile, label: string): Edit<T> {
  return useEdit<T>({
    value,
    externalChange: props.externalChange,
    live: (v) => {
      const next = apply(props.file, v)
      props.stage?.updateScene(next)
      props.onChange(next)
    },
    commit: (v) => props.onCommit(apply(props.file, v), label),
    reload: () => props.onReload(),
  })
}

const withLook = (file: SceneFile, look: Look | undefined): SceneFile => {
  const next = { ...file }
  if (look) next.look = look
  else delete next.look
  return next
}

/** Model tab of a scene: the selected instance (transform, visibility, animation) and the scene; camera under Advanced. */
export function SceneModelTab(props: SceneSectionProps) {
  const { file } = props
  return (
    <>
      <PanelSection title="Instance" storageKey="inspector.scene.instance">
        <InstanceSection {...props} />
      </PanelSection>
      <PanelSection title="Scene" storageKey="inspector.scene.info">
        <dl className="m-0 grid grid-cols-[minmax(0,38%)_1fr] gap-x-3 gap-y-1.5 text-label">
          <dt className="text-fg-muted">Name</dt>
          <dd className="m-0 truncate text-fg">{file.name}</dd>
          <dt className="text-fg-muted">Instances</dt>
          <dd className="m-0 text-fg zee-numeric">{file.instances.length}</dd>
          <dt className="text-fg-muted">Timeline</dt>
          <dd className="m-0 text-fg zee-numeric">
            {file.timeline.duration} s at {file.timeline.fps} fps{file.timeline.tracks.length ? `, ${file.timeline.tracks.length} tracks` : ''}
          </dd>
        </dl>
      </PanelSection>
      <AdvancedSection id="scene-model" groups={[{ id: 'camera', title: 'Camera', content: <CameraSection {...props} /> }]} />
    </>
  )
}

/** Visual tab of a scene: the scene's style with all its parameters, scene light and background; instance material under Advanced. */
export function SceneVisualTab(props: SceneSectionProps) {
  const { file, selected } = props
  const instance = selected === null ? undefined : file.instances.find((i) => i.id === selected)
  const look = useSceneEdit<Look | undefined>(props, file.look, withLook, 'Scene look')
  const rig = useSceneEdit<SceneLighting>(props, file.lighting, (f, lighting) => ({ ...f, lighting }), 'Lighting')
  const env = useSceneEdit<SceneEnvironment>(props, file.environment, (f, environment) => ({ ...f, environment }), 'Environment')
  const material = useSceneEdit<Appearance>(
    props,
    { materials: instance?.materials ?? [], look: undefined },
    (f, v) => ({
      ...f,
      instances: f.instances.map((i): SceneInstance => {
        if (i.id !== instance?.id) return i
        const { materials: _, ...rest } = i
        return v.materials.length > 0 ? { ...rest, materials: v.materials } : rest
      }),
    }),
    'Instance material',
  )
  const thumbs = useMemo<StyleThumbSource>(() => ({ file: null, baseUrl: '/' }), [])
  return (
    <>
      <StylePanel edit={look} thumbs={thumbs} />
      <ExplodeSection edit={look} parts={file.instances.length} noun="instances" />
      <SceneRigSection rig={rig} />
      <SceneBackgroundSection edit={env} />
      <AdvancedSection
        id="scene-visual"
        groups={[
          {
            id: 'instance-material',
            title: 'Instance material',
            content: (
              <LookSection edit={material} withLook={false} bare title="Material" disabledNote={instance ? undefined : 'Select an instance to change its material.'} />
            ),
          },
          { id: 'lighting', title: 'Lighting', content: <LightingSection {...props} /> },
          { id: 'environment', title: 'Environment', content: <EnvironmentSection {...props} /> },
          { id: 'post', title: 'Post effects', content: <PostSection {...props} /> },
        ]}
      />
    </>
  )
}

