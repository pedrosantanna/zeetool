import { parseObjectFile, parseSceneFile, ZEE_HTTP_PREFIX, type RenderPreset } from '@zee-tool/engine'
import { Stage, resolveInstancePath } from '@zee-tool/engine/stage'
import { fetchObject, fetchText, objectBaseUrl, saveBinary } from '../workspace/client'
import { thumbPath, type ThumbJob, type ThumbnailDeps } from './ThumbnailCache'

export const THUMB_SIZE = 256

export const THUMB_PRESET: RenderPreset = {
  id: 'home-thumbnail',
  label: 'Home thumbnail',
  group: 'icon',
  width: THUMB_SIZE,
  height: THUMB_SIZE,
  format: 'png',
  transparent: true,
  supersample: 2,
}

const SCENE_DEPS = { loadObject: fetchObject, objectBaseUrl }

/** Renders thumbnails on ONE hidden Stage (a detached 256x256 canvas), created on first use. */
export class OffscreenThumbnailer {
  private stage: Promise<Stage> | null = null
  private disposed = false

  private getStage(): Promise<Stage> {
    this.stage ??= (async () => {
      const canvas = document.createElement('canvas')
      canvas.width = THUMB_SIZE
      canvas.height = THUMB_SIZE
      const stage = await Stage.create({ canvas })
      if (this.disposed) {
        stage.dispose()
        throw new Error('thumbnailer disposed')
      }
      stage.resize(THUMB_SIZE, THUMB_SIZE)
      return stage
    })()
    return this.stage
  }

  async render(job: ThumbJob): Promise<Blob> {
    const stage = await this.getStage()
    const json: unknown = JSON.parse(job.text)
    if (job.kind === 'scene') await stage.setScene(parseSceneFile(json, job.path), job.path, SCENE_DEPS)
    else await stage.setObject(parseObjectFile(json, job.path), objectBaseUrl(job.path))
    return (await stage.renderImage(THUMB_PRESET)).blob
  }

  dispose(): void {
    this.disposed = true
    void this.stage?.then((s) => s.dispose()).catch(() => {})
    this.stage = null
  }
}

export function createThumbnailDeps(thumbnailer: OffscreenThumbnailer): ThumbnailDeps {
  return {
    readText: fetchText,
    // The dev server answers GET only (no HEAD), and a thumbnail is small.
    hasCached: async (key) => (await fetch(`${ZEE_HTTP_PREFIX}/asset/${thumbPath(key)}`)).ok,
    dependencies: (path, text) => {
      if (!path.endsWith('.scene.json')) return []
      try {
        const file = JSON.parse(text) as { instances?: { object?: unknown }[] }
        return (file.instances ?? []).flatMap((i) => (typeof i.object === 'string' ? [resolveInstancePath(path, i.object)] : []))
      } catch {
        return []
      }
    },
    render: (job) => thumbnailer.render(job),
    save: (key, blob) => saveBinary(thumbPath(key), blob),
  }
}
