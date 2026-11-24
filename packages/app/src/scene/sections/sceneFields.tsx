import { Toggle } from '@base-ui/react/toggle'
import { ToggleGroup } from '@base-ui/react/toggle-group'
import type { ParamDef, SceneFile } from '@zee-tool/engine'
import { ParamField } from '../../components/ParamField'
import { useGesture, type Gesture } from '../../state/gesture'
import type { SceneSectionProps } from './index'

type SliceKey = 'camera' | 'lighting' | 'environment' | 'post'

const TOGGLE_CLASS =
  'h-6 rounded-sm px-1.5 text-[11px] text-muted outline-none select-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border data-[pressed]:bg-accent data-[pressed]:text-accent-foreground'
export const BUTTON_CLASS =
  'h-6 rounded-sm bg-panel-raised px-2 text-foreground outline-none hover:bg-border focus-visible:ring-2 focus-visible:ring-accent active:bg-border disabled:opacity-40'

export interface Slice<K extends SliceKey> {
  /** The slice as shown (the gesture's live value, else the file's). */
  shown: SceneFile[K]
  gesture: Gesture<SceneFile[K]>
  /** Live edit (starts a gesture if none is active). Builds from the gesture's current value. */
  update(patch: (base: SceneFile[K]) => SceneFile[K]): void
  /** Discrete edit: ends any gesture, applies live and commits once. */
  commit(patch: (base: SceneFile[K]) => SceneFile[K]): void
  /** Commits an arbitrary replacement of the slice. */
  replace(next: SceneFile[K]): void
}

/** Gesture plumbing shared by the four sections: live `stage.updateScene`, one commit per gesture. */
export function useSlice<K extends SliceKey>(props: SceneSectionProps, key: K, label: string): Slice<K> {
  const { file, stage } = props
  const withSlice = (v: SceneFile[K]): SceneFile => ({ ...file, [key]: v })
  const live = (v: SceneFile[K]) => {
    const next = withSlice(v)
    stage?.updateScene(next)
    props.onChange(next)
  }
  const gesture = useGesture<SceneFile[K]>({
    value: file[key],
    externalChange: props.externalChange,
    onChange: live,
    onCommit: (v) => props.onCommit(withSlice(v), label),
    onReload: () => props.onReload(),
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  })
  const replace = (v: SceneFile[K]) => {
    const base = file[key]
    gesture.end('commit')
    if (JSON.stringify(v) === JSON.stringify(base)) return
    const next = withSlice(v)
    stage?.updateScene(next)
    props.onCommit(next, label)
  }
  return {
    shown: gesture.live ?? file[key],
    gesture,
    update: (patch) => gesture.update(patch(gesture.current())),
    commit: (patch) => replace(patch(gesture.current())),
    replace,
  }
}

/** A number row (ParamField's number control) bound to a slice gesture. */
export function NumField({
  def,
  value,
  gesture,
  onValue,
}: {
  def: Omit<ParamDef, 'type' | 'default'>
  value: number
  gesture: Pick<Gesture<unknown>, 'end'>
  onValue(v: number): void
}) {
  return (
    <ParamField
      def={{ ...def, type: 'number', default: value }}
      value={value}
      onChange={(v) => onValue(Number(v))}
      onCommitGesture={() => gesture.end('commit')}
      onCancelGesture={() => gesture.end('cancel')}
    />
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: string
  testId?: string
}

/** Single-choice toggle bar; clicking the pressed option does nothing. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onPick,
}: {
  label: string
  value: T
  options: SegmentedOption<T>[]
  onPick(v: T): void
}) {
  return (
    <ToggleGroup
      aria-label={label}
      value={[value]}
      onValueChange={(v) => {
        const next = v[0] as T | undefined
        if (next && next !== value) onPick(next)
      }}
      className="flex flex-wrap gap-0.5"
    >
      {options.map((o) => (
        <Toggle key={o.value} value={o.value} data-testid={o.testId} className={TOGGLE_CLASS}>
          {o.label}
        </Toggle>
      ))}
    </ToggleGroup>
  )
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[96px_1fr] items-center gap-1">
      <span className="truncate text-muted">{label}</span>
      {children}
    </div>
  )
}
