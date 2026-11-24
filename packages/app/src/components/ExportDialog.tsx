import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Dialog } from '@base-ui/react/dialog'
import { Switch } from '@base-ui/react/switch'
import { EXPORT_FORMATS, exportFileName, exportFormatInfo, type ExportFormat } from '@zee-tool/engine'
import { DIALOG_BACKDROP_MOTION_CLASS, DIALOG_MOTION_CLASS } from '../ui/popup'
import { cx } from '../ui/theme'

export type ExportOptimize = 'none' | 'web' | 'max'

export interface ExportRequestOptions {
  optimize: ExportOptimize
  /** Include animation clips (GLB/glTF only). */
  animations: boolean
}

export interface ExportDialogProps {
  open: boolean
  onOpenChange(open: boolean): void
  objectId: string
  exportObject(format: ExportFormat, opts: ExportRequestOptions): Promise<{ blob: Blob; warnings: string[] }>
  /** Writes the blob into the workspace and returns the workspace path it wrote. */
  save(fileName: string, blob: Blob): Promise<string>
}

const OPTIMIZE: { id: ExportOptimize; label: string; note: string }[] = [
  { id: 'none', label: 'None', note: 'No changes to the geometry or textures' },
  { id: 'web', label: 'Web', note: 'Prune, dedup, weld and quantize' },
  { id: 'max', label: 'Max', note: 'Web plus meshopt compression and textures up to 2048 px' },
]

const NOTES: Record<ExportFormat, string> = {
  glb: 'Materials, skinning and animation in one file',
  gltf: 'Materials, skinning and animation, single JSON file',
  obj: 'Geometry only, rest pose',
  stl: 'Geometry only, rest pose',
  ply: 'Geometry and vertex colors, rest pose',
  usdz: 'Materials, static (no skinning or animation)',
}

const SEGMENT =
  'h-6 flex-1 rounded-xs px-2 text-foreground outline-none hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-accent aria-pressed:bg-accent aria-pressed:text-accent-foreground disabled:opacity-40'
const BUTTON =
  'inline-flex h-7 items-center justify-center gap-1.5 rounded-sm px-3 outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40'

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[88px_1fr] items-start gap-2">
      <span className="pt-1 text-muted">{label}</span>
      {children}
    </div>
  )
}

interface Done {
  blob: Blob
  warnings: string[]
  fileName: string
}

/**
 * Export dialog: pick a format and optimization, export the active object or scene, then download
 * the file or save it under `exports/`. Settings survive close/reopen; the result does not.
 */
export function ExportDialog({ open, onOpenChange, objectId, exportObject, save }: ExportDialogProps) {
  const [format, setFormat] = useState<ExportFormat>('glb')
  const [optimize, setOptimize] = useState<ExportOptimize>('none')
  const [animations, setAnimations] = useState(true)
  const [running, setRunning] = useState(false)
  const [done, setDone] = useState<Done | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedPath, setSavedPath] = useState<string | null>(null)
  /** bumped by every start and every reset; a result only counts while its token is current */
  const token = useRef(0)

  const info = exportFormatInfo(format)
  const url = useMemo(() => (done ? URL.createObjectURL(done.blob) : null), [done])
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  const clearResult = () => {
    setDone(null)
    setSavedPath(null)
    setError(null)
  }
  useEffect(() => {
    if (!open) {
      token.current++
      setRunning(false)
      setSaving(false)
      clearResult()
    }
  }, [open])
  useEffect(() => {
    token.current++
    setRunning(false)
    clearResult()
  }, [objectId])

  const start = async () => {
    const mine = ++token.current
    clearResult()
    setRunning(true)
    try {
      const result = await exportObject(format, { optimize, animations: animations && info.animation })
      if (token.current !== mine) return
      setDone({ blob: result.blob, warnings: result.warnings, fileName: exportFileName(objectId, format) })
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
      setSavedPath(await save(done.fileName, done.blob))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next && running) return
        onOpenChange(next)
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={cx('fixed inset-0 z-40 bg-black/50', DIALOG_BACKDROP_MOTION_CLASS)} />
        <Dialog.Popup className={cx('fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[420px] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-y-auto rounded-md border border-border bg-panel p-4 text-foreground shadow-2xl outline-none', DIALOG_MOTION_CLASS)}>
          <div className="flex items-center justify-between">
            <Dialog.Title className="text-[13px] font-semibold">Export model</Dialog.Title>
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
            Exports <span className="font-mono text-[11px] text-foreground">{objectId}</span> without helpers or lights.
          </Dialog.Description>

          <Row label="Format">
            <div role="group" aria-label="Format" className="flex flex-col gap-0.5 rounded-sm bg-panel-raised p-0.5">
              {EXPORT_FORMATS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  data-testid={`export-format-${f.id}`}
                  aria-pressed={f.id === format}
                  disabled={running}
                  onClick={() => {
                    clearResult()
                    setFormat(f.id)
                  }}
                  className="flex flex-col items-start rounded-xs px-2 py-1 text-left outline-none hover:bg-border/60 focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-40 aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                >
                  <span>{f.label}</span>
                  <span className="text-[11px] opacity-70">{NOTES[f.id]}</span>
                </button>
              ))}
            </div>
          </Row>

          <Row label="Optimize">
            <div className="flex min-w-0 flex-col gap-1">
              <div role="group" aria-label="Optimize" className="flex gap-0.5 rounded-sm bg-panel-raised p-0.5">
                {OPTIMIZE.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    data-testid={`export-optimize-${o.id}`}
                    aria-pressed={o.id === optimize}
                    disabled={running}
                    onClick={() => {
                      clearResult()
                      setOptimize(o.id)
                    }}
                    className={SEGMENT}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-muted">{OPTIMIZE.find((o) => o.id === optimize)!.note}</span>
            </div>
          </Row>

          <Row label="Animations">
            <Switch.Root
              data-testid="export-animations"
              aria-label="Include animations"
              checked={animations && info.animation}
              disabled={!info.animation || running}
              onCheckedChange={(checked) => {
                clearResult()
                setAnimations(checked)
              }}
              className="relative flex h-4 w-7 shrink-0 items-center rounded-full bg-border p-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent data-[checked]:bg-accent data-[disabled]:opacity-40"
            >
              <Switch.Thumb className="size-3 rounded-full bg-foreground transition-transform data-[checked]:translate-x-3" />
            </Switch.Root>
          </Row>

          <div className="flex justify-end">
            <button
              type="button"
              data-testid="export-start"
              disabled={running}
              onClick={() => void start()}
              className={`${BUTTON} bg-accent text-accent-foreground hover:opacity-90`}
            >
              {running ? 'Exporting…' : 'Export'}
            </button>
          </div>

          {error && (
            <p role="alert" data-testid="export-error" className="text-danger">
              {error}
            </p>
          )}

          {done && url && (
            <div className="flex flex-col gap-2 border-t border-border pt-3">
              <p className="text-muted">
                {done.fileName}, {formatSize(done.blob.size)}
              </p>
              {done.warnings.length > 0 && (
                <ul data-testid="export-warnings" className="list-disc pl-4 text-[11px] text-muted">
                  {done.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
              <div className="flex items-center gap-2">
                <a data-testid="export-download" href={url} download={done.fileName} className={`${BUTTON} bg-panel-raised hover:bg-border`}>
                  Download
                </a>
                <button
                  type="button"
                  data-testid="export-save"
                  disabled={saving}
                  onClick={() => void saveToWorkspace()}
                  className={`${BUTTON} bg-panel-raised hover:bg-border`}
                >
                  Save to workspace
                </button>
              </div>
              {savedPath && (
                <p role="status" data-testid="export-saved" className="text-muted">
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

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
