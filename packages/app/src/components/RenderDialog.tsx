import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Select } from '@base-ui/react/select'
import { Switch } from '@base-ui/react/switch'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  RENDER_PRESETS,
  VIDEO_PRESETS,
  effectiveSupersample,
  frameCount,
  getRenderPreset,
  getVideoPreset,
  renderFileName,
  validateRenderPreset,
  videoFileName,
  type ImageFormat,
  type RenderPreset,
  type RenderPresetGroup,
  type VideoPreset,
} from '@zee-tool/engine'
import type { RenderResult, VideoResult } from '@zee-tool/engine/stage'
import { FIELD_CLASS, FIELD_INPUT_CLASS } from './ParamField'
import { DIALOG_BACKDROP_MOTION_CLASS, DIALOG_MOTION_CLASS, POPUP_MOTION_CLASS } from '../ui/popup'
import { cx } from '../ui/theme'

export interface RenderDialogProps {
  open: boolean
  onOpenChange(open: boolean): void
  objectId: string
  render(preset: RenderPreset): Promise<RenderResult>
  /** Writes the blob into the workspace and returns the workspace path it wrote. */
  save(fileName: string, blob: Blob): Promise<string>
  /** Scene tabs only: duration and fps of the scene's timeline. Enables the Video and GIF modes. */
  scene?: { duration: number; fps: number } | null
  /** Encodes the scene timeline; reports `done of total` frames and honours `signal`. */
  renderVideo?(
    preset: VideoPreset,
    opts: { onProgress?(done: number, total: number): void; signal?: AbortSignal },
  ): Promise<VideoResult>
  /** Called when "Edit in timeline" is pressed (the dialog closes itself). */
  onEditTimeline?(): void
  /** Presets from `zee.config.ts`, listed under "Workspace" (already validated). */
  extraRenderPresets?: readonly RenderPreset[]
  extraVideoPresets?: readonly VideoPreset[]
}

const NO_PRESETS: readonly never[] = []

type Mode = 'image' | 'video' | 'gif'
const MODES: Mode[] = ['image', 'video', 'gif']
const MODE_LABEL: Record<Mode, string> = { image: 'Image', video: 'Video', gif: 'GIF' }
const VIDEO_GROUPS: { id: VideoPreset['group']; label: string }[] = [
  { id: 'social', label: 'Social' },
  { id: 'screen', label: 'Screen' },
  { id: 'master', label: 'Master' },
]

const CUSTOM = 'custom'
const GROUPS: { id: RenderPresetGroup; label: string }[] = [
  { id: 'social', label: 'Social' },
  { id: 'screen', label: 'Screen' },
  { id: 'icon', label: 'Icon' },
]
const FORMATS: ImageFormat[] = ['png', 'webp', 'jpg']
const SUPERSAMPLES = [1, 2, 4] as const

interface Settings {
  presetId: string
  width: string
  height: string
  format: ImageFormat
  quality: number | undefined
  transparent: boolean
  supersample: 1 | 2 | 4
}

function fromPreset(p: RenderPreset): Settings {
  return {
    presetId: p.id,
    width: String(p.width),
    height: String(p.height),
    format: p.format,
    quality: p.quality,
    transparent: p.transparent,
    supersample: p.supersample,
  }
}

const INITIAL: Settings = fromPreset(getRenderPreset('instagram-post')!)

function parseDimension(text: string): number {
  return text.trim() === '' ? NaN : Number(text)
}

function toPreset(s: Settings, lookup: (id: string) => RenderPreset | undefined): RenderPreset {
  return {
    id: s.presetId,
    label: s.presetId === CUSTOM ? 'Custom' : (lookup(s.presetId)?.label ?? s.presetId),
    group: lookup(s.presetId)?.group ?? 'screen',
    width: parseDimension(s.width),
    height: parseDimension(s.height),
    format: s.format,
    ...(s.quality !== undefined ? { quality: s.quality } : {}),
    transparent: s.transparent,
    supersample: s.supersample,
  }
}

interface Done {
  result: { blob: Blob; width: number; height: number; frames?: number }
  fileName: string
  kind: Mode
}

const SEGMENT =
  'h-6 flex-1 rounded-xs px-2 text-foreground outline-none hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-accent aria-pressed:bg-accent aria-pressed:text-accent-foreground'
const BUTTON =
  'inline-flex h-7 items-center justify-center gap-1.5 rounded-sm px-3 outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_1fr] items-center gap-2">
      <span className="text-muted">{label}</span>
      {children}
    </div>
  )
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onPick,
  testId,
}: {
  label: string
  options: readonly T[]
  value: T
  onPick(v: T): void
  testId(v: T): string
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-0.5 rounded-sm bg-panel-raised p-0.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          data-testid={testId(o)}
          aria-pressed={o === value}
          onClick={() => onPick(o)}
          className={SEGMENT}
        >
          {typeof o === 'number' ? `×${o}` : o.toUpperCase()}
        </button>
      ))}
    </div>
  )
}

function DimensionField({ label, testId, value, onChange }: { label: string; testId: string; value: string; onChange(v: string): void }) {
  const invalid = !Number.isInteger(parseDimension(value))
  return (
    <div data-invalid={invalid || undefined} className={FIELD_CLASS}>
      <span aria-hidden className="grid h-full w-5 shrink-0 place-items-center text-[10px] font-semibold text-muted uppercase select-none">
        {label[0]}
      </span>
      <input
        data-testid={testId}
        aria-label={label}
        aria-invalid={invalid || undefined}
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        className={FIELD_INPUT_CLASS}
      />
    </div>
  )
}

/**
 * Render dialog: pick a preset (or custom size), render the active object off-screen, preview the
 * result, then download it or save it under `renders/`. Settings survive close/reopen while the
 * component stays mounted; the result (and its object URL) does not.
 */
export function RenderDialog({
  open,
  onOpenChange,
  objectId,
  render,
  save,
  scene = null,
  renderVideo,
  onEditTimeline,
  extraRenderPresets = NO_PRESETS,
  extraVideoPresets = NO_PRESETS,
}: RenderDialogProps) {
  const [mode, setMode] = useState<Mode>('image')
  const [videoPresetId, setVideoPresetId] = useState('hd-30')
  const [gifPresetId, setGifPresetId] = useState('gif-square')
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const abort = useRef<AbortController | null>(null)
  const [settings, setSettings] = useState<Settings>(INITIAL)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState<Done | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  /** bumped by every render start and every cancel; a result only counts while its token is current */
  const token = useRef(0)

  const lookupRender = useMemo(
    () => (id: string) => extraRenderPresets.find((p) => p.id === id) ?? getRenderPreset(id),
    [extraRenderPresets],
  )
  const selectItems = useMemo(
    () => [...RENDER_PRESETS, ...extraRenderPresets].map((p) => ({ value: p.id, label: p.label })).concat({ value: CUSTOM, label: 'Custom' }),
    [extraRenderPresets],
  )
  const preset = useMemo(() => toPreset(settings, lookupRender), [settings, lookupRender])
  const problems = useMemo(() => validateRenderPreset(preset), [preset])
  const effective = problems.length === 0 ? effectiveSupersample(preset) : preset.supersample
  const previewUrl = useMemo(() => (done ? URL.createObjectURL(done.result.blob) : null), [done])
  useEffect(() => () => void (previewUrl && URL.revokeObjectURL(previewUrl)), [previewUrl])

  const clearResult = () => {
    setDone(null)
    setSavedPath(null)
    setError(null)
  }
  const edit = (patch: Partial<Settings>) => {
    clearResult()
    setSettings((s) => ({ ...s, ...patch }))
  }
  const cancel = () => {
    token.current++
    abort.current?.abort()
    abort.current = null
    setProgress(null)
    setRunning(false)
  }
  // Video and GIF only exist for scene tabs; any other tab is image-only.
  const activeMode: Mode = scene && renderVideo ? mode : 'image'
  const motion = activeMode !== 'image'
  const motionPresetId = activeMode === 'gif' ? gifPresetId : videoPresetId
  const motionPreset = useMemo(() => {
    const p = extraVideoPresets.find((v) => v.id === motionPresetId) ?? getVideoPreset(motionPresetId)
    // Video follows the scene's fps; GIF keeps its own (low) preset fps to stay small.
    return p && scene && p.container !== 'gif' ? ({ ...p, fps: scene.fps } as VideoPreset) : p
  }, [motionPresetId, scene, extraVideoPresets])
  const frames = scene && motionPreset ? frameCount(scene.duration, motionPreset.fps) : 0
  const pickMode = (m: Mode) => {
    clearResult()
    setMode(m)
  }

  // A different object, or closing the dialog, discards the pending/finished result.
  useEffect(() => {
    if (!open) {
      token.current++
      abort.current?.abort()
      abort.current = null
      setProgress(null)
      setRunning(false)
      setSaving(false)
      clearResult()
    }
  }, [open])
  useEffect(() => {
    clearResult()
  }, [objectId])

  const start = async () => {
    const mine = ++token.current
    clearResult()
    setRunning(true)
    try {
      if (motion && renderVideo && motionPreset) {
        const controller = new AbortController()
        abort.current = controller
        setProgress({ done: 0, total: frames })
        const result = await renderVideo(motionPreset, {
          signal: controller.signal,
          onProgress: (d, t) => {
            if (token.current === mine) setProgress({ done: d, total: t })
          },
        })
        if (token.current !== mine) return
        setDone({
          result,
          fileName: videoFileName(objectId, motionPreset.id, motionPreset.container),
          kind: activeMode,
        })
      } else {
        const result = await render(preset)
        if (token.current !== mine) return
        setDone({ result, fileName: renderFileName(objectId, preset.id, preset.format), kind: 'image' })
      }
    } catch (err) {
      if (token.current !== mine) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (token.current === mine) {
        abort.current = null
        setProgress(null)
        setRunning(false)
      }
    }
  }

  const saveToWorkspace = async () => {
    if (!done) return
    setSaving(true)
    setError(null)
    try {
      setSavedPath(await save(done.fileName, done.result.blob))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  const jpg = settings.format === 'jpg'

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next, details) => {
        if (!next && running) {
          // While rendering, Escape cancels the render; clicking outside does nothing.
          if (details.reason === 'escape-key') cancel()
          return
        }
        onOpenChange(next)
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={cx('fixed inset-0 z-40 bg-black/50', DIALOG_BACKDROP_MOTION_CLASS)} />
        <Dialog.Popup className={cx('fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[420px] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-md border border-border bg-panel p-4 text-foreground shadow-2xl outline-none', DIALOG_MOTION_CLASS)}>
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-[13px] font-semibold">
              {activeMode === 'image' ? 'Render image' : activeMode === 'video' ? 'Render video' : 'Render GIF'}
            </Dialog.Title>
            <Dialog.Close
              aria-label="Close"
              disabled={running}
              className="grid size-6 place-items-center rounded-sm text-muted outline-none hover:bg-panel-raised hover:text-foreground focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
            >
              <svg aria-hidden viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.4">
                <path d="M2 2l6 6M8 2l-6 6" />
              </svg>
            </Dialog.Close>
          </div>
          <Dialog.Description className="text-muted">
            Renders <span className="font-mono text-[11px] text-foreground">{objectId}</span> from the current camera.
          </Dialog.Description>

          {scene && renderVideo && (
            <Row label="Mode">
              <div role="group" aria-label="Mode" className="flex gap-0.5 rounded-sm bg-panel-raised p-0.5">
                {MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    data-testid={`render-mode-${m}`}
                    aria-pressed={m === activeMode}
                    disabled={running}
                    onClick={() => pickMode(m)}
                    className={`${SEGMENT} disabled:opacity-40`}
                  >
                    {MODE_LABEL[m]}
                  </button>
                ))}
              </div>
            </Row>
          )}

          {motion && scene && (
            <>
              <Row label="Preset">
                <Select.Root
                  items={[...VIDEO_PRESETS, ...extraVideoPresets].filter((p) => (activeMode === 'gif') === (p.container === 'gif')).map((p) => ({ value: p.id, label: p.label }))}
                  value={motionPresetId}
                  onValueChange={(id) => {
                    if (typeof id !== 'string') return
                    clearResult()
                    ;(activeMode === 'gif' ? setGifPresetId : setVideoPresetId)(id)
                  }}
                >
                  <Select.Trigger
                    data-testid="render-preset"
                    aria-label="Preset"
                    disabled={running}
                    className="flex h-6 w-full min-w-0 items-center justify-between rounded-sm border border-transparent bg-panel-raised px-1.5 text-foreground outline-none hover:border-border focus-visible:border-accent disabled:opacity-40"
                  >
                    <Select.Value />
                    <Select.Icon aria-hidden className="text-muted">
                      ▾
                    </Select.Icon>
                  </Select.Trigger>
                  <Select.Portal>
                    <Select.Positioner sideOffset={4} className="z-[60]">
                      <Select.Popup className={cx('max-h-72 min-w-[var(--anchor-width)] overflow-y-auto rounded-sm bg-panel-raised py-1 text-foreground shadow-lg ring-1 ring-border outline-none', POPUP_MOTION_CLASS)}>
                        <Select.List>
                          {(activeMode === 'gif' ? [{ id: 'gif' as const, label: 'GIF' }] : VIDEO_GROUPS).map((g) => (
                            <Select.Group key={g.id}>
                              <Select.GroupLabel className="px-2 py-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
                                {g.label}
                              </Select.GroupLabel>
                              {VIDEO_PRESETS.filter((p) => p.group === g.id).map((p) => (
                                <PresetItem
                                  key={p.id}
                                  value={p.id}
                                  label={p.label}
                                  detail={`${p.width}×${p.height} ${p.container.toUpperCase()}`}
                                />
                              ))}
                            </Select.Group>
                          ))}
                          {extraVideoPresets.some((p) => (activeMode === 'gif') === (p.container === 'gif')) && (
                            <Select.Group>
                              <Select.GroupLabel className="px-2 py-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
                                Workspace
                              </Select.GroupLabel>
                              {extraVideoPresets
                                .filter((p) => (activeMode === 'gif') === (p.container === 'gif'))
                                .map((p) => (
                                  <PresetItem
                                    key={p.id}
                                    value={p.id}
                                    label={p.label}
                                    detail={`${p.width}×${p.height} ${p.container.toUpperCase()}`}
                                  />
                                ))}
                            </Select.Group>
                          )}
                        </Select.List>
                      </Select.Popup>
                    </Select.Positioner>
                  </Select.Portal>
                </Select.Root>
              </Row>
              {motionPreset && (
                <Row label="Size">
                  <span data-testid="render-size" className="text-foreground tabular-nums">
                    {motionPreset.width}×{motionPreset.height} px
                  </span>
                </Row>
              )}
              <Row label="Duration">
                <span data-testid="render-duration" className="text-foreground tabular-nums">{`${scene.duration} s`}</span>
              </Row>
              <Row label="FPS">
                <span data-testid="render-fps" className="text-foreground tabular-nums">{`${motionPreset?.fps ?? scene.fps} fps, ${frames} frames`}</span>
              </Row>
              <button
                type="button"
                data-testid="render-edit-timeline"
                disabled={running}
                onClick={() => {
                  onEditTimeline?.()
                  onOpenChange(false)
                }}
                className="w-fit text-accent underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40"
              >
                Edit in timeline
              </button>
            </>
          )}

          {!motion && (
          <>
          <Row label="Preset">
            <Select.Root
              items={selectItems}
              value={settings.presetId}
              onValueChange={(id) => {
                if (typeof id !== 'string' || id === CUSTOM) {
                  if (id === CUSTOM) edit({ presetId: CUSTOM })
                  return
                }
                const p = lookupRender(id)
                if (p) {
                  clearResult()
                  setSettings(fromPreset(p))
                }
              }}
            >
              <Select.Trigger
                data-testid="render-preset"
                aria-label="Preset"
                className="flex h-6 w-full min-w-0 items-center justify-between rounded-sm border border-transparent bg-panel-raised px-1.5 text-foreground outline-none hover:border-border focus-visible:border-accent"
              >
                <Select.Value />
                <Select.Icon aria-hidden className="text-muted">
                  ▾
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Positioner sideOffset={4} className="z-[60]">
                  <Select.Popup className={cx('max-h-72 min-w-[var(--anchor-width)] overflow-y-auto rounded-sm bg-panel-raised py-1 text-foreground shadow-lg ring-1 ring-border outline-none', POPUP_MOTION_CLASS)}>
                    <Select.List>
                      {GROUPS.map((g) => (
                        <Select.Group key={g.id}>
                          <Select.GroupLabel className="px-2 py-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
                            {g.label}
                          </Select.GroupLabel>
                          {RENDER_PRESETS.filter((p) => p.group === g.id).map((p) => (
                            <PresetItem key={p.id} value={p.id} label={`${p.label}`} detail={`${p.width}×${p.height}`} />
                          ))}
                        </Select.Group>
                      ))}
                      {extraRenderPresets.length > 0 && (
                        <Select.Group>
                          <Select.GroupLabel className="px-2 py-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
                            Workspace
                          </Select.GroupLabel>
                          {extraRenderPresets.map((p) => (
                            <PresetItem key={p.id} value={p.id} label={p.label} detail={`${p.width}×${p.height}`} />
                          ))}
                        </Select.Group>
                      )}
                      <Select.Group>
                        <Select.GroupLabel className="px-2 py-1 text-[10px] font-semibold tracking-wide text-muted uppercase">
                          Other
                        </Select.GroupLabel>
                        <PresetItem value={CUSTOM} label="Custom" />
                      </Select.Group>
                    </Select.List>
                  </Select.Popup>
                </Select.Positioner>
              </Select.Portal>
            </Select.Root>
          </Row>

          <Row label="Size">
            <div className="grid grid-cols-2 gap-1">
              <DimensionField label="Width" testId="render-width" value={settings.width} onChange={(v) => edit({ presetId: CUSTOM, width: v })} />
              <DimensionField label="Height" testId="render-height" value={settings.height} onChange={(v) => edit({ presetId: CUSTOM, height: v })} />
            </div>
          </Row>

          <Row label="Format">
            <Segmented
              label="Format"
              options={FORMATS}
              value={settings.format}
              onPick={(f) => edit({ format: f, ...(f === 'jpg' ? { transparent: false } : {}) })}
              testId={(f) => `render-format-${f}`}
            />
          </Row>

          <Row label="Transparent">
            <Tooltip.Provider delay={300}>
              <Tooltip.Root disabled={!jpg}>
                <Tooltip.Trigger render={<span className="inline-flex w-fit" />}>
                  <Switch.Root
                    data-testid="render-transparent"
                    aria-label="Transparent background"
                    checked={settings.transparent && !jpg}
                    disabled={jpg}
                    onCheckedChange={(checked) => edit({ transparent: checked })}
                    className="relative flex h-4 w-7 shrink-0 items-center rounded-full bg-border p-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent data-[checked]:bg-accent data-[disabled]:opacity-40"
                  >
                    <Switch.Thumb className="size-3 rounded-full bg-foreground transition-transform data-[checked]:translate-x-3" />
                  </Switch.Root>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Positioner side="right" sideOffset={6} className="z-[70]">
                    <Tooltip.Popup className={cx('rounded-sm bg-panel-raised px-2 py-1 text-[11px] text-foreground shadow-lg ring-1 ring-border', POPUP_MOTION_CLASS)}>
                      JPG has no alpha channel
                    </Tooltip.Popup>
                  </Tooltip.Positioner>
                </Tooltip.Portal>
              </Tooltip.Root>
            </Tooltip.Provider>
          </Row>

          <Row label="Supersample">
            <div className="flex min-w-0 flex-col gap-1">
              <Segmented
                label="Supersample"
                options={SUPERSAMPLES}
                value={settings.supersample}
                onPick={(s) => edit({ supersample: s })}
                testId={(s) => `render-supersample-${s}`}
              />
              {effective !== settings.supersample && (
                <span data-testid="render-effective-supersample" className="text-[11px] text-muted">
                  {`Effective ×${effective} (GPU limit)`}
                </span>
              )}
            </div>
          </Row>

          </>
          )}

          {!motion && problems.length > 0 && (
            <ul data-testid="render-problems" className="flex flex-col gap-0.5 text-[11px] text-danger">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-end gap-2">
            {running && (
              <button type="button" data-testid="render-cancel" onClick={cancel} className={`${BUTTON} bg-panel-raised hover:bg-border`}>
                Cancel
              </button>
            )}
            <button
              type="button"
              data-testid="render-start"
              disabled={(!motion && problems.length > 0) || running}
              onClick={() => void start()}
              className={`${BUTTON} bg-accent text-accent-foreground hover:brightness-110`}
            >
              {running && (
                <svg aria-hidden role="presentation" viewBox="0 0 16 16" className="size-3 animate-spin" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M8 2a6 6 0 1 0 6 6" strokeLinecap="round" />
                </svg>
              )}
              {running ? 'Rendering…' : 'Render'}
            </button>
          </div>

          {running && progress && (
            <div data-testid="render-progress" className="flex flex-col gap-1">
              <progress
                aria-label="Render progress"
                max={Math.max(1, progress.total)}
                value={progress.done}
                className="h-1.5 w-full overflow-hidden rounded-full [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-accent"
              />
              <span className="text-[11px] text-muted tabular-nums">{`Frame ${progress.done} of ${progress.total}`}</span>
            </div>
          )}

          {error && (
            <p role="alert" data-testid="render-error" className="text-danger">
              {error}
            </p>
          )}

          {done && previewUrl && (
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <div className="grid place-items-center rounded-sm bg-background p-2 [background-image:repeating-conic-gradient(#2a2a2a_0_25%,transparent_0_50%)] [background-size:12px_12px]">
                {done.kind === 'video' ? (
                  <video
                    data-testid="render-video-preview"
                    src={previewUrl}
                    controls
                    loop
                    muted
                    playsInline
                    className="max-h-56 max-w-full object-contain"
                  />
                ) : (
                  <img
                    data-testid="render-preview"
                    src={previewUrl}
                    alt={`Render of ${objectId}`}
                    className="max-h-56 max-w-full object-contain"
                  />
                )}
              </div>
              <p className="text-muted">
                {done.result.width}×{done.result.height} px{done.result.frames ? `, ${done.result.frames} frames` : ''}, {done.fileName}
              </p>
              <div className="flex items-center gap-2">
                <a
                  data-testid="render-download"
                  href={previewUrl}
                  download={done.fileName}
                  className={`${BUTTON} bg-panel-raised hover:bg-border`}
                >
                  Download
                </a>
                <button
                  type="button"
                  data-testid="render-save"
                  disabled={saving}
                  onClick={() => void saveToWorkspace()}
                  className={`${BUTTON} bg-panel-raised hover:bg-border`}
                >
                  Save to workspace
                </button>
              </div>
              {savedPath && (
                <p role="status" data-testid="render-saved" className="text-muted">
                  {`Saved to ${savedPath}`}
                </p>
              )}
            </div>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function PresetItem({ value, label, detail }: { value: string; label: string; detail?: string }) {
  return (
    <Select.Item
      value={value}
      label={label}
      className="flex cursor-default items-center justify-between gap-3 px-2 py-1 outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground"
    >
      <Select.ItemText>{label}</Select.ItemText>
      {detail && <span className="text-[10px] opacity-70 tabular-nums">{detail}</span>}
    </Select.Item>
  )
}
