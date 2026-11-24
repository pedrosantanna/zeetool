import { useEffect } from 'react'
import { Stage, type CameraPreset } from '@zee-tool/engine/stage'
import { getRenderPreset } from '@zee-tool/engine'
import { fetchObject } from './workspace/client'
import { objectBaseUrl } from './components/Viewport'

export type ZeeRenderState =
  | { status: 'pending' }
  | { status: 'done'; dataUrl: string; width: number; height: number }
  | { status: 'error'; message: string }

declare global {
  interface Window {
    __zeeRender?: ZeeRenderState
  }
}

const LONGEST_SIDE = 512
let startedFor: string | null = null

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('Could not read the rendered image'))
    reader.readAsDataURL(blob)
  })
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

async function renderOnce(canvas: HTMLCanvasElement, params: URLSearchParams): Promise<void> {
  const objectPath = params.get('render') ?? ''
  const presetId = params.get('preset') ?? ''
  const preset = getRenderPreset(presetId)
  if (!objectPath) throw new Error('Missing object path')
  if (!preset) throw new Error(`Unknown preset "${presetId}"`)
  const scale = LONGEST_SIDE / Math.max(preset.width, preset.height)
  const width = Math.round(preset.width * scale)
  const height = Math.round(preset.height * scale)
  canvas.style.width = `${width}px`
  canvas.style.height = `${height}px`
  const file = await fetchObject(objectPath)
  const stage = await Stage.create({
    canvas,
    builtinBaseUrl: new URL('/__zee/builtin/', location.origin).href,
  })
  try {
    stage.resize(width, height)
    const { error } = await stage.setObject(file, objectBaseUrl(objectPath))
    if (error) throw new Error(error)
    const camera = params.get('camera')
    if (camera) stage.setCameraPreset(camera as CameraPreset)
    await nextFrame()
    await nextFrame()
    const image = await stage.renderImage(preset)
    const dataUrl = await blobToDataUrl(image.blob)
    window.__zeeRender = { status: 'done', dataUrl, width: image.width, height: image.height }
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
