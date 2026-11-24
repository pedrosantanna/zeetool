import { useEffect, useState } from 'react'
import { Switch } from '@base-ui/react/switch'
import type { ObjectFile, SceneFile, SceneInstance } from '@zee-tool/engine'
import { ParamField } from '../../components/ParamField'
import { TransformSection } from '../../components/TransformSection'
import { useGesture } from '../../state/gesture'
import { fetchObject } from '../../workspace/client'
import { resolveScenePath, withInstance, withoutInstance } from '../useSceneTab'
import type { SceneSectionProps } from './index'

/**
 * The selected instance: id, object path, per-instance error (`Missing object: <path>` or the
 * object's schema message), transform, visibility and removal.
 */
export function InstanceSection({ scenePath, file, selected, report, onChange, onCommit, onReload, externalChange }: SceneSectionProps) {
  const instance = selected === null ? undefined : file.instances.find((i) => i.id === selected)
  if (!instance) {
    return (
      <p className="text-muted">
        {file.instances.length === 0
          ? 'No instances yet. Use + on an object in the inventory to add one.'
          : 'Click an instance in the viewport to select it.'}
      </p>
    )
  }
  const { id } = instance
  const error = report?.instances[id]?.error ?? null
  const warnings = report?.instances[id]?.warnings ?? []

  return (
    <div className="flex flex-col gap-2">
      <dl className="grid grid-cols-[56px_1fr] gap-x-1 gap-y-1">
        <dt className="text-muted">Name</dt>
        <dd data-testid="instance-name" className="truncate font-mono text-[11px]">
          {id}
        </dd>
        <dt className="text-muted">Object</dt>
        <dd data-testid="instance-object" title={instance.object} className="truncate font-mono text-[11px]">
          {instance.object}
        </dd>
      </dl>
      {error && (
        <p role="alert" data-testid="instance-error" className="break-words text-danger">
          {error}
        </p>
      )}
      {warnings.length > 0 && (
        <ul className="flex flex-col gap-0.5 text-[11px] text-muted">
          {warnings.map((w, i) => (
            <li key={i} className="break-words before:mr-1 before:text-danger before:content-['⚠']">
              {w}
            </li>
          ))}
        </ul>
      )}
      <TransformSection
        key={id}
        value={instance.transform}
        externalChange={externalChange}
        onChange={(t) => onChange(withInstance(file, id, { transform: t }))}
        onCommit={(t) => onCommit(withInstance(file, id, { transform: t }), `Transform ${id}`)}
        onReload={() => onReload()}
      />
      <InstanceAnimation
        key={`animation-${id}`}
        scenePath={scenePath}
        file={file}
        instance={instance}
        report={report}
        onChange={onChange}
        onCommit={onCommit}
        onReload={onReload}
        externalChange={externalChange}
      />
      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-muted">
          <Switch.Root
            data-testid="instance-visible"
            aria-label="Visible"
            checked={instance.visible}
            onCheckedChange={(visible) => onCommit(withInstance(file, id, { visible }), `${visible ? 'Show' : 'Hide'} ${id}`)}
            className="relative flex h-4 w-7 shrink-0 items-center rounded-full bg-border p-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent data-[checked]:bg-accent"
          >
            <Switch.Thumb className="size-3 rounded-full bg-foreground transition-transform data-[checked]:translate-x-3" />
          </Switch.Root>
          Visible
        </label>
        <button
          type="button"
          data-testid="instance-remove"
          title="Remove from scene (Delete)"
          onClick={() => onCommit(withoutInstance(file, id), `Remove ${id}`)}
          className="h-6 rounded-sm px-2 text-foreground outline-none hover:bg-panel-raised hover:text-danger focus-visible:outline-2 focus-visible:outline-accent active:bg-border"
        >
          Remove
        </button>
      </div>
    </div>
  )
}

const DEFAULT_VALUE = '__default'
const NONE_VALUE = '__none'
const SELECT_CLASS =
  'h-6 w-full min-w-0 rounded-sm border border-transparent bg-panel-raised px-1 text-foreground outline-none hover:border-border focus-visible:border-accent disabled:opacity-40'

type InstanceAnimationValue = NonNullable<SceneInstance['animation']>

/** The instance object's animations and active one, re-read when the scene report changes (after every load). */
function useObjectAnimations(path: string, reload: unknown): Pick<ObjectFile, 'animations' | 'activeAnimation'> | null {
  const [state, setState] = useState<{ path: string; value: Pick<ObjectFile, 'animations' | 'activeAnimation'> } | null>(null)
  useEffect(() => {
    let cancelled = false
    fetchObject(path).then(
      (f) => {
        if (!cancelled) setState({ path, value: { animations: f.animations, activeAnimation: f.activeAnimation } })
      },
      () => {
        if (!cancelled) setState(null)
      },
    )
    return () => {
      cancelled = true
    }
  }, [path, reload])
  return state?.path === path ? state.value : null
}

/**
 * Which of the object's animations the instance plays (object default, none, or one of them), with
 * offset (s) and speed. Commits are labeled `Animation <instance>`.
 */
function InstanceAnimation({
  scenePath,
  file,
  instance,
  report,
  onChange,
  onCommit,
  onReload,
  externalChange,
}: Pick<SceneSectionProps, 'scenePath' | 'file' | 'report' | 'onChange' | 'onCommit' | 'onReload' | 'externalChange'> & { instance: SceneInstance }) {
  const { id } = instance
  const object = useObjectAnimations(resolveScenePath(scenePath, instance.object), report)
  const label = `Animation ${id}`
  const withAnimation = (animation: SceneInstance['animation']): SceneFile => withInstance(file, id, { animation })
  const gesture = useGesture<InstanceAnimationValue | null>({
    value: instance.animation ?? null,
    externalChange,
    onChange: (v) => onChange(withAnimation(v)),
    onCommit: (v) => onCommit(withAnimation(v), label),
    onReload: () => onReload(),
    equals: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  })
  const shown = gesture.live ?? instance.animation
  const ids = object?.animations.map((a) => a.id) ?? []
  // Keep a picked id listed even before the object's file has been read (or when it no longer has it).
  if (shown && !ids.includes(shown.id)) ids.push(shown.id)
  const defaultLabel = object ? `Object default (${object.activeAnimation ?? 'none'})` : 'Object default'
  const value = shown === undefined ? DEFAULT_VALUE : shown === null ? NONE_VALUE : shown.id

  const pick = (v: string) => {
    gesture.end('commit')
    const next: SceneInstance['animation'] =
      v === DEFAULT_VALUE ? undefined : v === NONE_VALUE ? null : { id: v, offset: shown?.offset ?? 0, speed: shown?.speed ?? 1 }
    if (JSON.stringify(next) === JSON.stringify(instance.animation)) return
    onCommit(withAnimation(next), label)
  }

  const numberRow = (key: 'offset' | 'speed', text: string, min: number, max: number, step: number) =>
    shown ? (
      <ParamField
        testId={`instance-animation-${key}`}
        def={{ key: `animation-${key}`, label: text, type: 'number', default: shown[key], min, max, step }}
        value={shown[key]}
        onChange={(v) => {
          const base = gesture.current() ?? shown
          gesture.update({ ...base, [key]: Number(v) })
        }}
        onCommitGesture={() => gesture.end('commit')}
        onCancelGesture={() => gesture.end('cancel')}
      />
    ) : null

  return (
    <div className="flex flex-col gap-1">
      <div className="grid grid-cols-[96px_1fr] items-center gap-1">
        <span className="truncate text-muted">Animation</span>
        <select
          data-testid="instance-animation"
          aria-label="Animation"
          value={value}
          onChange={(e) => pick(e.target.value)}
          className={SELECT_CLASS}
        >
          <option value={DEFAULT_VALUE}>{defaultLabel}</option>
          <option value={NONE_VALUE}>None</option>
          {ids.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
      {numberRow('offset', 'Offset (s)', -3600, 3600, 0.01)}
      {numberRow('speed', 'Speed', 0.1, 4, 0.05)}
    </div>
  )
}
