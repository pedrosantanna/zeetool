import { memo } from 'react'
import { Popover } from '@base-ui/react/popover'
import { EASES, type Ease, type Keyframe } from '@zee-tool/engine'
import { formatSeconds, KEY_EPSILON, type TrackGroup } from './model'
import { LANE_INSET_CLASS, pct } from './Ruler'
import { EaseIcon } from './icons'
import { TEXT_BUTTON } from './Tip'

/** Width of the label column, shared by the ruler row and the playhead overlay. */
export const LABEL_WIDTH_PX = 168

export interface KeyRef {
  target: string
  t: number
}

export const sameKey = (a: KeyRef | null, b: KeyRef | null): boolean =>
  a !== null && b !== null && a.target === b.target && Math.abs(a.t - b.t) <= KEY_EPSILON

export const EASE_LABEL: Record<Ease, string> = {
  linear: 'Linear',
  'ease-in': 'Ease in',
  'ease-out': 'Ease out',
  'ease-in-out': 'Ease in-out',
  step: 'Step (hold)',
}

export interface TrackLanesProps {
  groups: TrackGroup[]
  duration: number
  /** The scene's selected instance: its rows are highlighted. */
  selectedInstance: string | null
  selectedKey: KeyRef | null
  onSelectKey(key: KeyRef | null): void
  onEase(key: KeyRef, ease: Ease): void
  onDelete(key: KeyRef): void
  onGoTo(t: number): void
  /** Seeking needs the Stage. */
  canSeek: boolean
}

/** Track rows grouped by instance (then camera, lighting, environment), with a diamond per key. */
export const TrackLanes = memo(function TrackLanes(props: TrackLanesProps) {
  const { groups, selectedInstance } = props
  return (
    <>
      {groups.map((g) => {
        const highlighted = g.instanceId !== null && g.instanceId === selectedInstance
        return (
          <div key={g.key} role="group" aria-label={g.label} data-highlighted={highlighted || undefined} className="group/track">
            <div className="flex h-5 items-center border-b border-border/40 bg-panel-raised/25 group-data-[highlighted]/track:bg-accent/10">
              <div
                className="flex shrink-0 items-center gap-1.5 truncate px-2 font-medium text-foreground"
                style={{ width: LABEL_WIDTH_PX }}
                title={g.orphan ? `${g.label}: no instance with this id in the scene` : g.label}
              >
                <span
                  aria-hidden
                  className={`size-1.5 shrink-0 rounded-full ${g.orphan ? 'bg-danger' : g.instanceId !== null ? 'bg-axis-z' : 'bg-muted'} group-data-[highlighted]/track:bg-accent`}
                />
                <span className={`truncate ${g.orphan ? 'text-muted line-through' : ''}`}>{g.label}</span>
              </div>
              <div className="h-full flex-1" />
            </div>
            {g.rows.map((row) => (
              <div
                key={row.target}
                data-testid="timeline-row"
                data-target={row.target}
                className="flex h-5 items-center border-b border-border/40 hover:bg-panel-raised/40"
              >
                <div className="shrink-0 truncate pr-2 pl-6 text-muted" style={{ width: LABEL_WIDTH_PX }} title={row.target}>
                  {row.property}
                </div>
                <div className="relative h-full min-w-0 flex-1">
                  <div className={LANE_INSET_CLASS}>
                    {row.track.keys.map((key, i) => (
                      <KeyMarker key={`${key.t}:${i}`} target={row.target} label={g.label} property={row.property} keyframe={key} {...props} />
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      })}
    </>
  )
})

interface KeyMarkerProps extends TrackLanesProps {
  target: string
  label: string
  property: string
  keyframe: Keyframe
}

function KeyMarker({ target, label, property, keyframe, duration, selectedKey, onSelectKey, onEase, onDelete, onGoTo, canSeek }: KeyMarkerProps) {
  const ref: KeyRef = { target, t: keyframe.t }
  const open = sameKey(selectedKey, ref)
  const step = keyframe.ease === 'step'
  return (
    <Popover.Root open={open} onOpenChange={(next) => onSelectKey(next ? ref : open ? null : selectedKey)}>
      <Popover.Trigger
        data-testid="timeline-marker"
        data-target={target}
        data-t={String(keyframe.t)}
        data-ease={keyframe.ease}
        data-selected={open || undefined}
        aria-label={`${label} ${property} key at ${formatSeconds(keyframe.t)}`}
        style={{ left: pct(keyframe.t, duration) }}
        className="group/key absolute top-1/2 grid size-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-xs outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <span
          aria-hidden
          className={`block size-[7px] border border-black/50 bg-foreground/85 shadow-[0_0_0_1px_rgba(0,0,0,0.25)] transition-transform group-hover/key:scale-125 group-hover/key:bg-white group-active/key:scale-110 group-data-[selected]/key:scale-125 group-data-[selected]/key:bg-accent ${step ? 'rounded-[1px]' : 'rotate-45 rounded-[1px]'}`}
        />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" sideOffset={8} className="z-[60]">
          <Popover.Popup
            data-testid="timeline-key-popover"
            data-timeline-popover=""
            className="w-56 rounded-md bg-panel-raised p-2 text-foreground shadow-xl ring-1 ring-border outline-none"
          >
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <Popover.Title className="m-0 truncate text-[12px] font-semibold">
                {label} <span className="font-normal text-muted">{property}</span>
              </Popover.Title>
              <span className="shrink-0 text-muted tabular-nums">{formatSeconds(keyframe.t)}</span>
            </div>
            <div className="mb-1 text-[10px] font-semibold tracking-wide text-muted uppercase">Ease to next key</div>
            <div role="group" aria-label="Ease" className="grid grid-cols-5 gap-0.5 rounded-sm bg-panel p-0.5">
              {EASES.map((e) => (
                <button
                  key={e}
                  type="button"
                  data-testid={`timeline-ease-${e}`}
                  aria-label={EASE_LABEL[e]}
                  title={EASE_LABEL[e]}
                  aria-pressed={keyframe.ease === e}
                  onClick={() => onEase(ref, e)}
                  className="grid h-7 place-items-center rounded-xs text-muted outline-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                >
                  <EaseIcon ease={e} />
                </button>
              ))}
            </div>
            <div className="mt-1 text-[11px] text-muted">{EASE_LABEL[keyframe.ease]}</div>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
              <button type="button" disabled={!canSeek} onClick={() => onGoTo(keyframe.t)} className={TEXT_BUTTON}>
                Go to key
              </button>
              <button
                type="button"
                data-testid="timeline-key-delete"
                onClick={() => onDelete(ref)}
                className={`${TEXT_BUTTON} text-danger hover:bg-danger-surface`}
              >
                Delete
                <kbd className="font-mono text-[10px] text-muted">Del</kbd>
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
