import { Switch } from '@base-ui/react/switch'
import { TransformSection } from '../../components/TransformSection'
import { withInstance, withoutInstance } from '../useSceneTab'
import type { SceneSectionProps } from './index'

/**
 * The selected instance: id, object path, per-instance error (`Missing object: <path>` or the
 * object's schema message), transform, visibility and removal.
 */
export function InstanceSection({ file, selected, report, onChange, onCommit, onReload, externalChange }: SceneSectionProps) {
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
