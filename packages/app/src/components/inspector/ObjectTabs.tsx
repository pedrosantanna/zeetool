import { useMemo, type ReactNode } from 'react'
import type { Look, MaterialSpec, ObjectFile } from '@zee-tool/engine'
import type { Stage } from '@zee-tool/engine/stage'
import { PanelSection } from '../../ui'
import type { ObjectSectionProps } from '../objectSections'
import { AdvancedSection } from './AdvancedSection'
import { CharacterSection } from './CharacterSection'
import { Note, useEdit } from './controls'
import { MotionSection } from './MotionSection'
import { withOptional } from './lookModel'
import type { StyleThumbSource } from './PresetPreview'
import { ExplodeSection } from './ExplodeSection'
import { StylePanel } from './StylePanel'

/** What the object tabs need from the app: the file, its Stage, and the commit/reload/live plumbing of App.tsx. */
export interface ObjectTabProps extends ObjectSectionProps {
  stage: Stage | null
  /** Live material edit (straight to the Stage, not the file). */
  onMaterialsLive(materials: MaterialSpec[]): void
}

const MESH_LABEL: Record<ObjectFile['mesh']['kind'], string> = {
  glb: 'GLB file',
  primitive: 'Primitive',
  procedural: 'Procedural',
  character: 'Character',
  model: 'Code model',
}

function meshSource(file: ObjectFile): string {
  const m = file.mesh
  switch (m.kind) {
    case 'glb':
      return m.src
    case 'primitive':
      return m.primitive
    case 'character':
      return `Character (${m.style})`
    case 'model':
      return m.module
    default:
      return 'Procedural'
  }
}

/** Object info: name, id, mesh source and the Stage's warnings (mesh, material, rig problems). */
export function ObjectInfoSection({ file, warnings }: { file: ObjectFile; warnings: readonly string[] }) {
  return (
    <PanelSection title="Object" storageKey="inspector.model.object">
      <dl className="m-0 grid grid-cols-[minmax(0,38%)_1fr] gap-x-3 gap-y-1.5 text-label">
        <dt className="text-fg-muted">Name</dt>
        <dd className="m-0 truncate text-fg">{file.name}</dd>
        <dt className="text-fg-muted">ID</dt>
        <dd className="m-0 truncate font-mono text-fg">{file.id}</dd>
        <dt className="text-fg-muted">{MESH_LABEL[file.mesh.kind]}</dt>
        <dd className="m-0 truncate text-fg" title={meshSource(file)}>
          {meshSource(file)}
        </dd>
        <dt className="text-fg-muted">Parts</dt>
        <dd className="m-0 truncate text-fg">
          {[file.rig ? 'rig' : null, file.deformers.length ? `${file.deformers.length} deformer${file.deformers.length > 1 ? 's' : ''}` : null, file.animations.length ? `${file.animations.length} animation${file.animations.length > 1 ? 's' : ''}` : null]
            .filter(Boolean)
            .join(', ') || 'Mesh only'}
        </dd>
      </dl>
      {warnings.length > 0 && (
        <ul data-testid="object-warnings" className="m-0 flex list-none flex-col gap-1 rounded-control bg-warning-soft p-2.5 text-label text-warning">
          {warnings.map((w, i) => (
            <li key={i} className="break-words">
              {w}
            </li>
          ))}
        </ul>
      )}
    </PanelSection>
  )
}

export interface ObjectModelTabProps extends ObjectTabProps {
  warnings: readonly string[]
  transform: ReactNode
  animations: ReactNode
  deformers: ReactNode
}

/** Model tab of an object: info, transform, character, motion; rig, deformers and animations under Advanced. */
export function ObjectModelTab(props: ObjectModelTabProps) {
  const { file, stage } = props
  return (
    <>
      <ObjectInfoSection file={file} warnings={props.warnings} />
      <PanelSection title="Transform" storageKey="inspector.model.transform">
        {props.transform}
      </PanelSection>
      <CharacterSection {...props} />
      <MotionSection
        file={file}
        externalChange={props.externalChange}
        onCommit={props.onCommit}
        onReload={props.onReload}
        onGestureChange={props.onGestureChange}
        onReplay={stage ? () => stage.replayEntry() : undefined}
      />
      <AdvancedSection
        id="model"
        groups={[
          { id: 'animation', title: 'Animations', content: props.animations },
          { id: 'deformers', title: 'Deformers', content: props.deformers },
          {
            id: 'rig',
            title: 'Rig',
            content: (
              <p className="m-0 text-label text-fg-muted">
                {file.rig === null ? 'No skeleton.' : file.rig.kind === 'procedural' ? 'Procedural humanoid skeleton (VRM bone names).' : 'Skeleton from the GLB.'}
              </p>
            ),
          },
        ]}
      />
    </>
  )
}

/** Visual tab of an object: the style with all its parameters; material presets and the node graph under Advanced. */
export function ObjectVisualTab(props: ObjectTabProps & { material: ReactNode; previewBase?: string }) {
  const { file, stage, externalChange, onCommit, onReload, onGestureChange } = props
  const look = useEdit<Look | undefined>({
    value: file.look,
    externalChange,
    live: (l) => stage?.setLook(l ?? null),
    commit: (l) => onCommit(withOptional(file, { look: l }), 'Style'),
    reload: (l) => onReload(withOptional(file, { look: l }), 'Style'),
    onGestureChange,
  })
  const thumbs = useMemo<StyleThumbSource>(() => ({ file, baseUrl: props.previewBase ?? '/' }), [file.id, file.mesh, file.rig, file.deformers, props.previewBase]) // eslint-disable-line react-hooks/exhaustive-deps
  // The Stage loads the mesh after the file arrives: 0 parts means "not loaded yet", not "a single part".
  const parts = useMemo(() => {
    const n = stage?.explodePartCount
    return typeof n === 'number' && n > 0 ? n : null
  }, [stage, file.id, file.mesh, file.rig, file.deformers, externalChange]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <StylePanel
        edit={look}
        thumbs={thumbs}
        note={file.materials.length > 0 ? <Note>A material under Advanced replaces the style's own shading.</Note> : undefined}
      />
      <ExplodeSection edit={look} parts={parts} />
      <AdvancedSection id="visual" groups={[{ id: 'material', title: 'Material', content: props.material }]} />
    </>
  )
}
