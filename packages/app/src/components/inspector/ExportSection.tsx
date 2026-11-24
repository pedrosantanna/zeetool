import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  EXPORT_FORMATS,
  QUALITY_SUPERSAMPLE,
  RENDER_PRESETS,
  STAGE_PROPORTIONS,
  applyExportMode,
  exportFileName,
  exportFormatInfo,
  frameCount,
  getVideoPreset,
  renderFileName,
  videoFileName,
  type ExportCamera,
  type ExportFormat,
  type ExportQuality,
  type RenderPreset,
  type StageProportion,
  type VideoPreset,
} from '@zee-tool/engine'
import type { RenderResult, VideoResult } from '@zee-tool/engine/stage'
import { Button, Hint, PanelSection, Row, Segmented, Select } from '../../ui'
import type { ExportOptimize, ExportRequestOptions } from '../ExportDialog'
import { Note, SwitchRow } from './controls'

export interface ExportSectionProps {
  /** Id of the object or scene: the start of every file name. */
  assetId: string
  /** Scene tabs: the timeline length, offered as a duration. */
  timelineDuration?: number | null
  renderImage(preset: RenderPreset): Promise<RenderResult>
  renderVideo(preset: VideoPreset, opts: { onProgress?(done: number, total: number): void; signal?: AbortSignal }): Promise<VideoResult>
  exportModel(format: ExportFormat, opts: ExportRequestOptions): Promise<{ blob: Blob; warnings: string[] }>
  /** Writes into `renders/` and returns the workspace path. */
  saveRender(fileName: string, blob: Blob): Promise<string>
  /** Writes into `exports/` and returns the workspace path. */
  saveExport(fileName: string, blob: Blob): Promise<string>
  extraRenderPresets?: readonly RenderPreset[]
}

const QUALITIES: { value: ExportQuality; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'max', label: 'Max' },
]
const OPTIMIZE: { value: ExportOptimize; label: string; note: string }[] = [
  { value: 'none', label: 'None', note: 'Geometry and textures as they are.' },
  { value: 'web', label: 'Web', note: 'Prune, dedup, weld and quantize.' },
  { value: 'max', label: 'Max', note: 'Web plus meshopt compression and textures up to 2048 px.' },
]

type Duration = 'timeline' | '3' | '5' | '10'
type Fps = '30' | '60'
type VideoKind = 'video' | 'gif'

interface Result {
  url: string
  path: string | null
  fileName: string
  kind: 'image' | 'video' | 'model'
  warnings?: string[]
}

/** One running job per block: progress, result (saved path + download), error; a new start supersedes. */
function useJob() {
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)
  const token = useRef(0)
  const abort = useRef<AbortController | null>(null)
  useEffect(() => () => void (result && URL.revokeObjectURL(result.url)), [result])
  useEffect(
    () => () => {
      token.current++
      abort.current?.abort()
    },
    [],
  )
  const run = async (work: (signal: AbortSignal, onProgress: (d: number, t: number) => void) => Promise<Omit<Result, 'url'> & { blob: Blob }>) => {
    const mine = ++token.current
    abort.current?.abort()
    const controller = new AbortController()
    abort.current = controller
    setRunning(true)
    setError(null)
    setResult(null)
    setProgress(null)
    try {
      const { blob, ...rest } = await work(controller.signal, (d, t) => token.current === mine && setProgress({ done: d, total: t }))
      if (token.current !== mine) return
      setResult({ ...rest, url: URL.createObjectURL(blob) })
    } catch (err) {
      if (token.current !== mine) return
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      if (token.current === mine) {
        setRunning(false)
        setProgress(null)
        abort.current = null
      }
    }
  }
  const cancel = () => {
    token.current++
    abort.current?.abort()
    abort.current = null
    setRunning(false)
    setProgress(null)
  }
  return { running, progress, result, error, run, cancel }
}

function JobStatus({ job, testId }: { job: ReturnType<typeof useJob>; testId: string }) {
  const { result, error, progress, running } = job
  return (
    <>
      {running && progress && (
        <div className="flex items-center gap-2">
          <progress data-testid={`${testId}-progress`} max={progress.total} value={progress.done} className="h-1.5 min-w-0 flex-1 accent-(--color-primary)" />
          <span className="text-label text-fg-muted zee-numeric">
            {progress.done}/{progress.total}
          </span>
        </div>
      )}
      {error && (
        <p role="alert" data-testid={`${testId}-error`} className="m-0 rounded-control bg-danger-soft px-3 py-2 text-label break-words text-danger">
          {error}
        </p>
      )}
      {result && (
        <div data-testid={`${testId}-result`} className="flex items-center gap-2.5 rounded-control border border-line bg-field/60 p-2">
          {result.kind === 'image' && <img src={result.url} alt="" className="size-10 shrink-0 rounded-inner bg-card object-contain ring-1 ring-line" />}
          {result.kind === 'video' && result.fileName.endsWith('.gif') && (
            <img src={result.url} alt="" className="size-10 shrink-0 rounded-inner bg-card object-contain ring-1 ring-line" />
          )}
          <div className="flex min-w-0 flex-1 flex-col">
            <span data-testid={`${testId}-saved`} className="truncate text-label font-medium text-fg" title={result.path ?? undefined}>
              {result.path ? `Saved to ${result.path}` : result.fileName}
            </span>
            <a href={result.url} download={result.fileName} className="text-label text-fg-muted underline-offset-2 hover:text-fg hover:underline">
              Download {result.fileName}
            </a>
          </div>
        </div>
      )}
      {result?.warnings && result.warnings.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-label text-fg-muted">
          {result.warnings.map((w, i) => (
            <li key={i}>{w}</li>
          ))}
        </ul>
      )}
    </>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <PanelSection title={title} storageKey={`inspector.export.${title.toLowerCase().replace(/\W+/g, '-')}`}>
      {children}
    </PanelSection>
  )
}

/** Export tab: an image from a size preset, a video or GIF by mode (duration, camera, fps, proportion), and the 3D file. */
export function ExportSection(props: ExportSectionProps) {
  const { assetId, timelineDuration = null, extraRenderPresets = [] } = props
  // Shared quality (supersample) of images and videos.
  const [quality, setQuality] = useState<ExportQuality>('high')
  const presets = useMemo(() => [...RENDER_PRESETS, ...extraRenderPresets], [extraRenderPresets])
  const [imagePresetId, setImagePresetId] = useState('instagram-post')
  const imagePreset = presets.find((p) => p.id === imagePresetId) ?? presets[0]!
  const [imageTransparent, setImageTransparent] = useState(imagePreset.transparent)
  const image = useJob()

  const [videoKind, setVideoKind] = useState<VideoKind>('video')
  const [duration, setDuration] = useState<Duration>(timelineDuration ? 'timeline' : '5')
  const [camera, setCamera] = useState<ExportCamera>('static')
  const [fps, setFps] = useState<Fps>('30')
  const [proportion, setProportion] = useState<StageProportion>('16:9')
  const [videoTransparent, setVideoTransparent] = useState(false)
  const video = useJob()

  const [format, setFormat] = useState<ExportFormat>('glb')
  const [optimize, setOptimize] = useState<ExportOptimize>('none')
  const [animations, setAnimations] = useState(true)
  const model = useJob()
  const info = exportFormatInfo(format)

  const samples = QUALITY_SUPERSAMPLE[quality] ** 2
  const jpg = imagePreset.format === 'jpg'

  const exportImage = () =>
    image.run(async () => {
      const preset: RenderPreset = { ...imagePreset, transparent: imageTransparent && !jpg, supersample: QUALITY_SUPERSAMPLE[quality] }
      const { blob } = await props.renderImage(preset)
      const fileName = renderFileName(assetId, preset.id, preset.format)
      return { blob, fileName, kind: 'image', path: await props.saveRender(fileName, blob) }
    })

  const videoPreset = (): VideoPreset => {
    const base = getVideoPreset(videoKind === 'gif' ? 'gif-square' : videoTransparent ? 'webm-hd' : 'hd-30')!
    return applyExportMode(base, {
      ...(duration === 'timeline' ? {} : { duration: Number(duration) as 3 | 5 | 10 }),
      camera,
      fps: Number(fps) as 30 | 60,
      quality,
      proportion,
      transparent: videoTransparent,
    })
  }
  const seconds = duration === 'timeline' ? (timelineDuration ?? 5) : Number(duration)
  const recordVideo = () =>
    video.run(async (signal, onProgress) => {
      const preset = videoPreset()
      const { blob } = await props.renderVideo(preset, { signal, onProgress })
      const fileName = videoFileName(assetId, `${preset.id}-${proportion.replace(':', 'x')}`, preset.container)
      return { blob, fileName, kind: 'video', path: await props.saveRender(fileName, blob) }
    })

  const exportModel = () =>
    model.run(async () => {
      const { blob, warnings } = await props.exportModel(format, { optimize, animations: animations && info.animation })
      const fileName = exportFileName(assetId, format)
      return { blob, fileName, kind: 'model', warnings, path: await props.saveExport(fileName, blob) }
    })

  return (
    <>
      <Block title="Image and video">
        <Row label="Quality" hint={`${samples} samples per pixel in the file; the canvas is not affected.`}>
          <Segmented label="Quality" size="sm" fullWidth value={quality} onChange={setQuality} options={QUALITIES} />
        </Row>
      </Block>
      <Block title="Image">
        <Row label="Size" hint={`${imagePreset.width} × ${imagePreset.height} ${imagePreset.format.toUpperCase()}`}>
          <Select
            label="Image size"
            testId="export-image-size"
            className="w-full"
            value={imagePreset.id}
            onChange={(id) => {
              setImagePresetId(id)
              setImageTransparent(presets.find((p) => p.id === id)?.transparent ?? false)
            }}
            options={presets.map((p) => ({ value: p.id, label: p.label }))}
          />
        </Row>
        <SwitchRow label="Transparent background" testId="export-image-transparent" checked={imageTransparent && !jpg} disabled={jpg} onChange={setImageTransparent} />
        <Button variant="secondary" size="lg" data-testid="export-image" disabled={image.running} onClick={() => void exportImage()} className="w-full">
          {image.running ? 'Rendering…' : `Export ${imagePreset.format.toUpperCase()}`}
        </Button>
        <JobStatus job={image} testId="export-image" />
      </Block>
      <Block title="Video">
        <Row label="Format">
          <Segmented
            label="Video format"
            size="sm"
            fullWidth
            value={videoKind}
            onChange={setVideoKind}
            options={[
              { value: 'video', label: videoTransparent ? 'WebM' : 'MP4' },
              { value: 'gif', label: 'GIF' },
            ]}
          />
        </Row>
        <Row label="Duration">
          <Segmented
            label="Duration"
            size="sm"
            fullWidth
            value={duration}
            onChange={setDuration}
            options={[
              ...(timelineDuration ? [{ value: 'timeline' as const, label: `Timeline` }] : []),
              { value: '3' as const, label: '3 s' },
              { value: '5' as const, label: '5 s' },
              { value: '10' as const, label: '10 s' },
            ]}
          />
        </Row>
        <Row label="Camera" hint={camera === 'turntable' ? 'One full turn around the model over the duration.' : undefined}>
          <Segmented
            label="Camera"
            size="sm"
            fullWidth
            value={camera}
            onChange={setCamera}
            options={[
              { value: 'static', label: 'Static' },
              { value: 'turntable', label: 'Turntable' },
            ]}
          />
        </Row>
        <Row label="Frames">
          <Segmented
            label="Frames per second"
            size="sm"
            fullWidth
            value={fps}
            onChange={setFps}
            options={[
              { value: '30', label: '30 fps' },
              { value: '60', label: '60 fps' },
            ]}
          />
        </Row>
        <Row label="Proportion">
          <Segmented label="Proportion" size="sm" fullWidth value={proportion} onChange={setProportion} options={STAGE_PROPORTIONS.map((p) => ({ value: p, label: p }))} />
        </Row>
        <SwitchRow label="Transparent background" testId="export-video-transparent" checked={videoTransparent} onChange={setVideoTransparent} />
        <Hint>
          {frameCount(seconds, Number(fps))} frames, rendered one by one at export quality.
          {videoTransparent && videoKind === 'video' ? ' Transparent video is WebM (MP4 has no alpha).' : ''}
        </Hint>
        <div className="flex gap-2">
          <Button variant="secondary" size="lg" data-testid="export-video" disabled={video.running} onClick={() => void recordVideo()} className="flex-1">
            {video.running ? 'Recording…' : videoKind === 'gif' ? 'Record GIF' : 'Record video'}
          </Button>
          {video.running && (
            <Button variant="ghost" size="lg" data-testid="export-video-cancel" onClick={video.cancel}>
              Cancel
            </Button>
          )}
        </div>
        <JobStatus job={video} testId="export-video" />
      </Block>
      <Block title="3D model">
        <Row label="Format">
          <Select label="3D format" testId="export-model-format" className="w-full" value={format} onChange={setFormat} options={EXPORT_FORMATS.map((f) => ({ value: f.id, label: f.label }))} />
        </Row>
        <Row label="Optimize" hint={OPTIMIZE.find((o) => o.value === optimize)?.note}>
          <Segmented label="Optimize" size="sm" fullWidth value={optimize} onChange={setOptimize} options={OPTIMIZE} />
        </Row>
        {info.animation && (
          <SwitchRow label="Include animations" testId="export-model-animations" checked={animations} onChange={setAnimations} />
        )}
        <Note>Saved under exports/ in your workspace. FBX: convert the GLB in Blender (see the zee-export skill).</Note>
        <Button variant="primary" size="lg" data-testid="export-model" disabled={model.running} onClick={() => void exportModel()} className="w-full">
          {model.running ? 'Exporting…' : `Export .${info.extension}`}
        </Button>
        <JobStatus job={model} testId="export-model" />
      </Block>
    </>
  )
}
