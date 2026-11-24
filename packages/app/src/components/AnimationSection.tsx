import { useEffect, useState } from 'react'
import { Switch } from '@base-ui/react/switch'
import { LOOP_IDS, type AnimationSpec, type LoopId, type ObjectFile } from '@zee-tool/engine'
import { LOOP_DURATIONS, MOTION_DURATIONS } from '@zee-tool/engine/rig'
import { ParamField } from './ParamField'
import { useObjectSlice, type ObjectSectionProps } from './objectSections'
import { toKebabId, uniqueId } from '../scene/useSceneTab'

/** The Stage members the section uses (object mode). */
export interface AnimationStage {
  playAnimation(id: string | null): void
  /** Poses the current animation at `t` seconds; the scrub slider expects this to hold the pose (paused). */
  setAnimationTime(t: number): void
  readonly animations: readonly { id: string; duration: number }[]
  /** True while the animation plays in the render loop; false after a scrub paused it. */
  readonly animationPlaying?: boolean
}

export interface AnimationSectionProps extends ObjectSectionProps {
  stage: AnimationStage | null
  /** Clip names in the object's GLB, offered in the add menu. */
  glbClips?: readonly string[]
}

const SELECT_CLASS =
  'h-6 w-full min-w-0 rounded-sm border border-transparent bg-panel-raised px-1 text-foreground outline-none hover:border-border focus-visible:border-accent disabled:opacity-40'
const ICON_BUTTON =
  'grid size-6 shrink-0 place-items-center rounded-sm text-muted outline-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent active:bg-border aria-pressed:text-accent disabled:opacity-40'

const fmt = (s: number) => `${Math.round(s * 100) / 100} s`

function sourceLabel(a: AnimationSpec): string {
  if (a.source.kind === 'loop') return `${a.source.loop} loop`
  if (a.source.kind === 'motion') return `${a.source.motion} motion`
  return `GLB: ${a.source.clip}`
}

/** Clock duration of `a` (clip length ÷ speed): the Stage's when it has the clip, else the loop's. */
function durationOf(a: AnimationSpec, stage: AnimationStage | null): number | null {
  const fromStage = stage?.animations.find((x) => x.id === a.id)?.duration
  if (fromStage !== undefined && fromStage > 0) return fromStage
  if (a.source.kind === 'loop') return LOOP_DURATIONS[a.source.loop] / a.speed
  if (a.source.kind === 'motion') return MOTION_DURATIONS[a.source.motion] / a.speed
  return null
}

/**
 * The object's animations: rows (id, source, speed, loop, play/stop, remove), an add menu (built-in
 * loops, GLB clips) and a pose scrub slider for the active animation.
 */
export function AnimationSection(props: AnimationSectionProps) {
  const { file, stage, glbClips = [] } = props
  const slice = useObjectSlice(props, 'animations', 'Animation speed')
  const animations = slice.shown
  const active = file.activeAnimation
  /** The scrub slider paused the active animation at this time. */
  const [paused, setPaused] = useState<number | null>(null)
  useEffect(() => setPaused(null), [active])

  const commitFile = (next: ObjectFile, label: string) => {
    slice.end('commit')
    props.onCommit(next, label)
  }

  const add = (value: string) => {
    const [kind, ...rest] = value.split(':')
    const name = rest.join(':')
    const source: AnimationSpec['source'] | null =
      kind === 'loop' && (LOOP_IDS as readonly string[]).includes(name)
        ? { kind: 'loop', loop: name as LoopId }
        : kind === 'glb' && name
          ? { kind: 'glb', clip: name }
          : null
    if (!source) return
    const id = uniqueId(toKebabId(name, 'clip'), file.animations.map((a) => a.id))
    const spec: AnimationSpec = { id, source, speed: 1, loop: true }
    commitFile({ ...file, animations: [...file.animations, spec], activeAnimation: active ?? id }, 'Add animation')
  }

  /** The Stage's clock state when it reports one; else whether the scrub slider has not paused it. */
  const activePlaying = stage?.animationPlaying ?? paused === null

  const togglePlay = (id: string) => {
    if (active === id && activePlaying) {
      stage?.playAnimation(null)
      commitFile({ ...file, activeAnimation: null }, `Stop ${id}`)
    } else if (active === id) {
      setPaused(null)
      stage?.playAnimation(id)
    } else {
      stage?.playAnimation(id)
      commitFile({ ...file, activeAnimation: id }, `Play ${id}`)
    }
  }

  const activeSpec = animations.find((a) => a.id === active) ?? null
  const duration = activeSpec ? durationOf(activeSpec, stage) : null

  return (
    <div className="flex flex-col gap-2">
      {animations.length === 0 && <p className="text-muted">No animations. Add a loop below.</p>}
      {animations.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {animations.map((a, i) => {
            const playing = a.id === active && activePlaying
            return (
              <li key={a.id} data-testid="animation-row" data-id={a.id} className="flex flex-col gap-1 rounded-sm border border-border p-1.5">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid={`animation-play-${a.id}`}
                    aria-pressed={playing}
                    aria-label={playing ? `Stop ${a.id}` : `Play ${a.id}`}
                    title={playing ? 'Stop (rest pose)' : 'Play in the viewport (sets the active animation)'}
                    onClick={() => togglePlay(a.id)}
                    className={ICON_BUTTON}
                  >
                    <svg aria-hidden viewBox="0 0 10 10" className="size-2.5" fill="currentColor">
                      {playing ? <rect x="2" y="2" width="6" height="6" rx="0.5" /> : <path d="M2.5 1.5v7l6-3.5-6-3.5Z" />}
                    </svg>
                  </button>
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px]" title={a.id}>
                    {a.id}
                  </span>
                  <span data-source className="truncate text-[11px] text-muted" title={sourceLabel(a)}>
                    {sourceLabel(a)}
                  </span>
                  <button
                    type="button"
                    data-testid="animation-remove"
                    aria-label={`Remove ${a.id}`}
                    title="Remove"
                    onClick={() =>
                      commitFile(
                        {
                          ...file,
                          animations: file.animations.filter((x) => x.id !== a.id),
                          activeAnimation: active === a.id ? null : active,
                        },
                        `Remove animation ${a.id}`,
                      )
                    }
                    className={`${ICON_BUTTON} hover:text-danger`}
                  >
                    <svg aria-hidden viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
                      <path d="m2.5 2.5 5 5M7.5 2.5l-5 5" />
                    </svg>
                  </button>
                </div>
                <ParamField
                  testId={`animation-speed-${a.id}`}
                  def={{ key: `speed-${a.id}`, label: 'Speed', type: 'number', default: a.speed, min: 0.1, max: 4, step: 0.05 }}
                  value={a.speed}
                  onChange={(v) => slice.update((list) => list.map((x, j) => (j === i ? { ...x, speed: Number(v) } : x)))}
                  onCommitGesture={() => slice.end('commit')}
                  onCancelGesture={() => slice.end('cancel')}
                />
                <label className="flex items-center gap-2 text-muted">
                  <Switch.Root
                    data-testid="animation-loop"
                    aria-label={`Loop ${a.id}`}
                    checked={a.loop}
                    onCheckedChange={(loop) =>
                      slice.commit((list) => list.map((x, j) => (j === i ? { ...x, loop } : x)), 'Animation loop')
                    }
                    className="relative flex h-4 w-7 shrink-0 items-center rounded-full bg-border p-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent data-[checked]:bg-accent"
                  >
                    <Switch.Thumb className="size-3 rounded-full bg-foreground transition-transform data-[checked]:translate-x-3" />
                  </Switch.Root>
                  Loop
                </label>
              </li>
            )
          })}
        </ul>
      )}
      <select
        data-testid="animation-add"
        aria-label="Add animation"
        value=""
        onChange={(e) => add(e.target.value)}
        className={SELECT_CLASS}
      >
        <option value="" disabled>
          Add animation…
        </option>
        <optgroup label="Loops">
          {LOOP_IDS.map((loop) => (
            <option key={loop} value={`loop:${loop}`}>
              {loop} ({fmt(LOOP_DURATIONS[loop])})
            </option>
          ))}
        </optgroup>
        {glbClips.length > 0 && (
          <optgroup label="From file">
            {glbClips.map((clip) => (
              <option key={clip} value={`glb:${clip}`}>
                {clip}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      <div className="grid grid-cols-[96px_1fr] items-center gap-1">
        <span className="truncate text-muted" title="Pose the active animation at a time (pauses playback)">
          Pose{paused !== null ? ` ${fmt(paused)}` : ''}
        </span>
        <input
          type="range"
          data-testid="animation-scrub"
          aria-label="Pose time"
          min={0}
          max={duration ?? 1}
          step={0.01}
          disabled={!stage || !activeSpec || duration === null}
          value={paused ?? 0}
          onChange={(e) => {
            const t = Number(e.target.value)
            setPaused(t)
            stage?.setAnimationTime(t)
          }}
          className="w-full accent-[var(--color-accent)] disabled:opacity-40"
        />
      </div>
    </div>
  )
}
