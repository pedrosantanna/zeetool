import { useEffect } from 'react'
import { Stage, type CameraPreset } from '@zee-tool/engine/stage'
import { SCENE_FILE_SUFFIX, ZEE_HTTP_PREFIX, getRenderPreset, getVideoPreset, parseSceneFile } from '@zee-tool/engine'
import { fetchObject } from './workspace/client'
import { objectBaseUrl } from './components/Viewport'

export type ZeeRenderState =
  | { status: 'pending' }
  | { status: 'done'; chunks: number; mime: string; width: number; height: number; frames?: number }
  | { status: 'error'; message: string }

declare global {
  interface Window {
    __zeeRender?: ZeeRenderState
    /** The result as base64 chunks of 4 MiB (the last one may be shorter). */
    __zeeRenderChunks?: string[]
    __zeeRenderProgress?: { done: number; total: number }
  }
}

const LONGEST_SIDE = 512
const CHUNK_BYTES = 3 * 1024 * 1024 // 3 MiB of bytes = 4 MiB of base64
let startedFor: string | null = null

async function blobToBase64Chunks(blob: Blob): Promise<string[]> {
  const chunks: string[] = []
  for (let offset = 0; offset < blob.size; offset += CHUNK_BYTES) {
    const bytes = new Uint8Array(await blob.slice(offset, offset + CHUNK_BYTES).arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    }
    chunks.push(btoa(binary))
  }
  return chunks
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

async function fetchSceneText(path: string): Promise<string> {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  const res = await fetch(`${ZEE_HTTP_PREFIX}/file/${encoded}`)
  if (!res.ok) throw new Error(`GET ${path} failed: ${res.status}`)
  return res.text()
}

function publish(blob: Blob, chunks: string[], width: number, height: number, frames?: number): void {
  window.__zeeRenderChunks = chunks
  window.__zeeRender = { status: 'done', chunks: chunks.length, mime: blob.type, width, height, frames }
}

async function renderOnce(canvas: HTMLCanvasElement, params: URLSearchParams): Promise<void> {
  const targetPath = params.get('render') ?? ''
  const presetId = params.get('preset') ?? ''
  const imagePreset = getRenderPreset(presetId)
  const videoPreset = imagePreset ? undefined : getVideoPreset(presetId)
  const preset = imagePreset ?? videoPreset
  if (!targetPath) throw new Error('Missing render target')
  if (!preset) throw new Error(`Unknown preset "${presetId}"`)
  const isScene = targetPath.endsWith(SCENE_FILE_SUFFIX)
  if (videoPreset && !isScene) throw new Error('Video presets need a scene')
  const scale = LONGEST_SIDE / Math.max(preset.width, preset.height)
  const width = Math.round(preset.width * scale)
  const height = Math.round(preset.height * scale)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const stage = await Stage.create({
    canvas,
    builtinBaseUrl: new URL('/__zee/builtin/', location.origin).href,
  })
  try {
    stage.resize(width, height)
    if (isScene) {
      const file = parseSceneFile(JSON.parse(await fetchSceneText(targetPath)), targetPath)
      await stage.setScene(file, targetPath, { loadObject: fetchObject, objectBaseUrl })
      const time = Number(params.get('time') ?? 0)
      stage.setTime(Number.isFinite(time) ? time : 0)
    } else {
      const file = await fetchObject(targetPath)
      const { error } = await stage.setObject(file, objectBaseUrl(targetPath))
      if (error) throw new Error(error)
    }
    const camera = params.get('camera')
    if (camera) stage.setCameraPreset(camera as CameraPreset)
    await nextFrame()
    await nextFrame()
    if (videoPreset) {
      window.__zeeRenderProgress = { done: 0, total: 0 }
      const video = await stage.renderVideo(videoPreset, {
        onProgress: (done: number, total: number) => {
          window.__zeeRenderProgress = { done, total }
        },
      })
      publish(video.blob, await blobToBase64Chunks(video.blob), video.width, video.height, video.frames)
    } else {
      const image = await stage.renderImage(imagePreset!)
      publish(image.blob, await blobToBase64Chunks(image.blob), image.width, image.height)
    }
  } finally {
    stage.dispose()
  }
}

export function RenderView() {
  useEffect(() => {
    const key = location.search
    // StrictMode runs the effect twice; the module guard keeps the render to once per query
    // (and the run is never cancelled, since the page is only a headless render target).
    if (startedFor === key) return
    startedFor = key
    window.__zeeRender = { status: 'pending' }
    const canvas = document.getElementById('zee-render-canvas') as HTMLCanvasElement | null
    if (!canvas) {
      window.__zeeRender = { status: 'error', message: 'Render canvas missing' }
      return
    }
    renderOnce(canvas, new URLSearchParams(location.search)).catch((err: unknown) => {
      window.__zeeRender = { status: 'error', message: err instanceof Error ? err.message : String(err) }
    })
  }, [])

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#1e1e1e', overflow: 'hidden' }}>
      <canvas id="zee-render-canvas" style={{ display: 'block' }} />
    </div>
  )
}
