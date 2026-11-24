import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Select } from '@base-ui/react/select'
import { Switch } from '@base-ui/react/switch'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  RENDER_PRESETS,
  effectiveSupersample,
  getRenderPreset,
  renderFileName,
  validateRenderPreset,
  type ImageFormat,
  type RenderPreset,
  type RenderPresetGroup,
} from '@zee-tool/engine'
import type { RenderResult } from '@zee-tool/engine/stage'
import { FIELD_CLASS, FIELD_INPUT_CLASS } from './ParamField'

export interface RenderDialogProps {
  open: boolean
  onOpenChange(open: boolean): void
  objectId: string
  render(preset: RenderPreset): Promise<RenderResult>
  /** Writes the blob into the workspace and returns the workspace path it wrote. */
  save(fileName: string, blob: Blob): Promise<string>
}

const CUSTOM = 'custom'
const GROUPS: { id: RenderPresetGroup; label: string }[] = [
  { id: 'social', label: 'Social' },
  { id: 'screen', label: 'Screen' },
  { id: 'icon', label: 'Icon' },
]
const FORMATS: ImageFormat[] = ['png', 'webp', 'jpg']
const SUPERSAMPLES = [1, 2, 4] as const
const SELECT_ITEMS = [...RENDER_PRESETS.map((p) => ({ value: p.id, label: p.label })), { value: CUSTOM, label: 'Custom' }]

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

function toPreset(s: Settings): RenderPreset {
  return {
    id: s.presetId,
    label: s.presetId === CUSTOM ? 'Custom' : (getRenderPreset(s.presetId)?.label ?? s.presetId),
    group: getRenderPreset(s.presetId)?.group ?? 'screen',
    width: parseDimension(s.width),
    height: parseDimension(s.height),
    format: s.format,
    ...(s.quality !== undefined ? { quality: s.quality } : {}),
    transparent: s.transparent,
    supersample: s.supersample,
  }
}

interface Done {
  result: RenderResult
  fileName: string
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
export function RenderDialog({ open, onOpenChange, objectId, render, save }: RenderDialogProps) {
  const [settings, setSettings] = useState<Settings>(INITIAL)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState<Done | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  /** bumped by every render start and every cancel; a result only counts while its token is current */
  const token = useRef(0)

  const preset = useMemo(() => toPreset(settings), [settings])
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
    setRunning(false)
  }

  // A different object, or closing the dialog, discards the pending/finished result.
  useEffect(() => {
    if (!open) {
      token.current++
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
      const result = await render(preset)
      if (token.current !== mine) return
      setDone({ result, fileName: renderFileName(objectId, preset.id, preset.format) })
    } catch (err) {
      if (token.current !== mine) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (token.current === mine) setRunning(false)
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
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-black/50" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[420px] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-md border border-border bg-panel p-4 text-foreground shadow-2xl outline-none">
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-[13px] font-semibold">Render image</Dialog.Title>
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

          <Row label="Preset">
            <Select.Root
              items={SELECT_ITEMS}
              value={settings.presetId}
              onValueChange={(id) => {
                if (typeof id !== 'string' || id === CUSTOM) {
                  if (id === CUSTOM) edit({ presetId: CUSTOM })
                  return
                }
                const p = getRenderPreset(id)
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
                  <Select.Popup className="max-h-72 min-w-[var(--anchor-width)] overflow-y-auto rounded-sm bg-panel-raised py-1 text-foreground shadow-lg ring-1 ring-border outline-none">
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
                    <Tooltip.Popup className="rounded-sm bg-panel-raised px-2 py-1 text-[11px] text-foreground shadow-lg ring-1 ring-border">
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

          {problems.length > 0 && (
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
              disabled={problems.length > 0 || running}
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

          {error && (
            <p role="alert" data-testid="render-error" className="text-danger">
              {error}
            </p>
          )}

          {done && previewUrl && (
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <div className="grid place-items-center rounded-sm bg-background p-2 [background-image:repeating-conic-gradient(#2a2a2a_0_25%,transparent_0_50%)] [background-size:12px_12px]">
                <img
                  data-testid="render-preview"
                  src={previewUrl}
                  alt={`Render of ${objectId}`}
                  className="max-h-56 max-w-full object-contain"
                />
              </div>
              <p className="text-muted">
                {done.result.width}×{done.result.height} px, {done.fileName}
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
