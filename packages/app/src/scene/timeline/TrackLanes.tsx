import { memo } from 'react'
import { Popover } from '@base-ui/react/popover'
import { EASES, type Ease, type Keyframe } from '@zee-tool/engine'
import { formatSeconds, KEY_EPSILON, type TrackGroup } from './model'
import { LANE_INSET_CLASS, pct } from './Ruler'
import { EaseIcon } from './icons'
import { Button, Kbd, usePortalContainer } from '../../ui'
import { POPUP_MOTION_CLASS } from '../../ui/popup'

/** Width of the label column, shared by the ruler row and the playhead overlay. */
export const LABEL_WIDTH_PX = 176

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
            <div className="flex h-5 items-center border-b border-line/60 bg-field/60 group-data-[highlighted]/track:bg-canvas-accent/10">
              <div
                className="flex shrink-0 items-center gap-1.5 truncate px-3 text-label font-medium text-fg"
                style={{ width: LABEL_WIDTH_PX }}
                title={g.orphan ? `${g.label}: no instance with this id in the scene` : g.label}
              >
                <span
                  aria-hidden
                  className={`size-1.5 shrink-0 rounded-full ${g.orphan ? 'bg-danger' : g.instanceId !== null ? 'bg-axis-z' : 'bg-fg-subtle'} group-data-[highlighted]/track:bg-canvas-accent`}
                />
                <span className={`truncate ${g.orphan ? 'text-fg-muted line-through' : ''}`}>{g.label}</span>
              </div>
              <div className="h-full flex-1" />
            </div>
            {g.rows.map((row) => (
              <div
                key={row.target}
                data-testid="timeline-row"
                data-target={row.target}
                className="flex h-5 items-center border-b border-line/60 hover:bg-hover"
              >
                <div className="shrink-0 truncate pr-2 pl-7 text-label text-fg-muted" style={{ width: LABEL_WIDTH_PX }} title={row.target}>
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
  const container = usePortalContainer()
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
        className="group/key absolute top-1/2 grid size-4 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-xs zee-focus"
      >
        <span
          aria-hidden
          className={`block size-[7px] border border-card bg-fg-muted shadow-xs transition-transform group-hover/key:scale-125 group-hover/key:bg-fg group-active/key:scale-110 group-data-[selected]/key:scale-125 group-data-[selected]/key:bg-canvas-accent ${step ? 'rounded-[1px]' : 'rotate-45 rounded-[1px]'}`}
        />
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Positioner side="top" sideOffset={8} className="z-[60]">
          <Popover.Popup
            data-testid="timeline-key-popover"
            data-timeline-popover=""
            className={`w-60 rounded-control border border-line bg-card p-2 text-body text-fg shadow-popover outline-none ${POPUP_MOTION_CLASS}`}
          >
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <Popover.Title className="m-0 truncate text-label font-semibold">
                {label} <span className="font-normal text-fg-muted">{property}</span>
              </Popover.Title>
              <span className="shrink-0 text-label text-fg-muted tabular-nums">{formatSeconds(keyframe.t)}</span>
            </div>
            <div className="mb-1 text-caption font-medium text-fg-subtle">Ease to next key</div>
            <div role="group" aria-label="Ease" className="grid grid-cols-5 gap-0.5 rounded-control bg-field p-0.5">
              {EASES.map((e) => (
                <button
                  key={e}
                  type="button"
                  data-testid={`timeline-ease-${e}`}
                  aria-label={EASE_LABEL[e]}
                  title={EASE_LABEL[e]}
                  aria-pressed={keyframe.ease === e}
                  onClick={() => onEase(ref, e)}
                  className="grid h-7 place-items-center rounded-inner text-fg-muted zee-focus hover:bg-hover hover:text-fg active:bg-pressed aria-pressed:bg-primary aria-pressed:text-primary-fg"
                >
                  <EaseIcon ease={e} />
                </button>
              ))}
            </div>
            <div className="mt-1 text-caption text-fg-muted">{EASE_LABEL[keyframe.ease]}</div>
            <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
              <Button variant="ghost" size="sm" disabled={!canSeek} onClick={() => onGoTo(keyframe.t)}>
                Go to key
              </Button>
              <Button
                variant="ghost"
                size="sm"
                data-testid="timeline-key-delete"
                onClick={() => onDelete(ref)}
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                Delete
                <Kbd keys="Del" />
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}
