// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { RenderPreset, VideoPreset } from '@zee-tool/engine'
import type { RenderResult, VideoResult } from '@zee-tool/engine/stage'
import { CodecUnsupportedError } from '@zee-tool/engine/stage'
import { RenderDialog } from '../src/components/RenderDialog'

const blob = new Blob(['x'], { type: 'image/png' })
const result = (w = 1080, h = 1080): RenderResult => ({ blob, width: w, height: h, supersample: 2 })

function setup(renderImpl?: (p: RenderPreset) => Promise<RenderResult>) {
  const renderFn = vi.fn<(p: RenderPreset) => Promise<RenderResult>>(renderImpl ?? (async () => result()))
  const save = vi.fn(async (name: string, _b: Blob) => `renders/${name}`)
  const onOpenChange = vi.fn()
  function Harness() {
    const [open, setOpen] = useState(true)
    return (
      <>
        <button data-testid="render-open" onClick={() => setOpen(true)}>
          Render
        </button>
        <RenderDialog
          open={open}
          onOpenChange={(o) => {
            onOpenChange(o)
            setOpen(o)
          }}
          objectId="hero"
          render={renderFn}
          save={save}
        />
      </>
    )
  }
  render(<Harness />)
  return { renderFn, save, onOpenChange }
}

async function pick(user: ReturnType<typeof userEvent.setup>, name: RegExp | string) {
  await user.click(screen.getByTestId('render-preset'))
  await user.click(await screen.findByRole('option', { name }))
}

const el = (id: string) => screen.getByTestId(id) as HTMLInputElement

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:fake')
  URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

describe('RenderDialog', () => {
  it('app-icon sets 1024x1024 png, transparent on, x4', async () => {
    const user = userEvent.setup()
    setup()
    await pick(user, /App icon/)
    expect(el('render-width').value).toBe('1024')
    expect(el('render-height').value).toBe('1024')
    expect(screen.getByTestId('render-format-png').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('render-transparent').getAttribute('aria-checked')).toBe('true')
    expect(screen.getByTestId('render-supersample-4').getAttribute('aria-pressed')).toBe('true')
  })

  it('lists validation problems and disables Render', () => {
    setup()
    fireEvent.change(el('render-width'), { target: { value: '20000' } })
    expect(screen.getByTestId('render-problems').textContent).toContain('width must be an integer between 16 and 8192')
    expect((screen.getByTestId('render-start') as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('render-preset').textContent).toContain('Custom')
  })

  it('jpg disables transparent', async () => {
    const user = userEvent.setup()
    setup()
    await pick(user, /App icon/)
    await user.click(screen.getByTestId('render-format-jpg'))
    const sw = screen.getByTestId('render-transparent')
    expect(sw.hasAttribute('disabled') || sw.getAttribute('aria-disabled') === 'true').toBe(true)
    expect(sw.getAttribute('aria-checked')).toBe('false')
    expect(screen.queryByTestId('render-problems')).toBeNull()
  })

  it('uhd with x4 shows the effective supersample', async () => {
    const user = userEvent.setup()
    setup()
    await pick(user, /UHD 4K/)
    await user.click(screen.getByTestId('render-supersample-4'))
    expect(screen.getByTestId('render-effective-supersample').textContent).toBe('Effective ×2 (GPU limit)')
  })

  it('renders then saves to the workspace', async () => {
    const user = userEvent.setup()
    const { renderFn, save } = setup()
    await pick(user, /Instagram post/)
    await user.click(screen.getByTestId('render-start'))
    expect(await screen.findByTestId('render-preview')).toBeTruthy()
    expect(renderFn).toHaveBeenCalledWith(expect.objectContaining({ id: 'instagram-post', width: 1080 }))
    expect(screen.getByTestId('render-download').getAttribute('download')).toBe('hero-instagram-post.png')
    await user.click(screen.getByTestId('render-save'))
    expect(save).toHaveBeenCalledWith('hero-instagram-post.png', blob)
    expect((await screen.findByTestId('render-saved')).textContent).toBe('Saved to renders/hero-instagram-post.png')
  })

  it('Cancel ignores a late result', async () => {
    const user = userEvent.setup()
    let resolve!: (r: RenderResult) => void
    setup(() => new Promise<RenderResult>((r) => (resolve = r)))
    await user.click(screen.getByTestId('render-start'))
    await user.click(screen.getByTestId('render-cancel'))
    await act(async () => resolve(result()))
    expect(screen.queryByTestId('render-preview')).toBeNull()
    expect((screen.getByTestId('render-start') as HTMLButtonElement).disabled).toBe(false)
  })

  it('shows a render error', async () => {
    const user = userEvent.setup()
    setup(async () => {
      throw new Error('no gpu')
    })
    await user.click(screen.getByTestId('render-start'))
    expect((await screen.findByTestId('render-error')).textContent).toContain('no gpu')
  })

  it('Escape cancels a running render instead of closing', async () => {
    const user = userEvent.setup()
    const { onOpenChange } = setup(() => new Promise<RenderResult>(() => {}))
    await user.click(screen.getByTestId('render-start'))
    await user.keyboard('{Escape}')
    await waitFor(() => expect((screen.getByTestId('render-start') as HTMLButtonElement).disabled).toBe(false))
    expect(onOpenChange).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
  })

  it('returns focus to the open button on close', async () => {
    const user = userEvent.setup()
    setup()
    const open = screen.getByTestId('render-open')
    open.focus()
    await user.keyboard('{Escape}')
    await user.click(open)
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(open))
  })

  it('revokes the preview URL when closed', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByTestId('render-start'))
    await screen.findByTestId('render-preview')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake'))
  })
})

type VideoFn = (p: VideoPreset, o: { onProgress?(done: number, total: number): void; signal?: AbortSignal }) => Promise<VideoResult>

function setupScene(videoImpl?: VideoFn) {
  const videoBlob = new Blob(['v'], { type: 'video/mp4' })
  const renderVideo = vi.fn<VideoFn>(videoImpl ?? (async (p) => ({ blob: videoBlob, frames: 120, width: p.width, height: p.height })))
  const renderFn = vi.fn<(p: RenderPreset) => Promise<RenderResult>>(async () => result())
  const save = vi.fn(async (name: string, _b: Blob) => `renders/${name}`)
  const onEditTimeline = vi.fn()
  const onOpenChange = vi.fn()
  function Harness() {
    const [open, setOpen] = useState(true)
    return (
      <RenderDialog
        open={open}
        onOpenChange={(o) => {
          onOpenChange(o)
          setOpen(o)
        }}
        objectId="showcase"
        render={renderFn}
        save={save}
        scene={{ duration: 4, fps: 30 }}
        renderVideo={renderVideo}
        onEditTimeline={onEditTimeline}
      />
    )
  }
  render(<Harness />)
  return { renderVideo, renderFn, save, onEditTimeline, onOpenChange, videoBlob }
}

describe('RenderDialog video and GIF modes', () => {
  it('object tabs have no mode switch', () => {
    setup()
    expect(screen.queryByTestId('render-mode-video')).toBeNull()
    expect(screen.queryByTestId('render-mode-gif')).toBeNull()
  })

  it('scene tabs switch between Image, Video and GIF', async () => {
    const user = userEvent.setup()
    setupScene()
    expect(screen.getByTestId('render-mode-image').getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByTestId('render-mode-video'))
    expect(screen.getByTestId('render-mode-video').getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByTestId('render-duration').textContent).toContain('4')
    expect(screen.getByTestId('render-fps').textContent).toContain('30')
    await user.click(screen.getByTestId('render-mode-gif'))
    expect(screen.getByTestId('render-preset').textContent).toContain('GIF square')
  })

  it('Edit in timeline closes the dialog and calls back', async () => {
    const user = userEvent.setup()
    const { onEditTimeline, onOpenChange } = setupScene()
    await user.click(screen.getByTestId('render-mode-video'))
    await user.click(screen.getByTestId('render-edit-timeline'))
    expect(onEditTimeline).toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('shows Frame i of n progress, then a video preview, download and save', async () => {
    const user = userEvent.setup()
    let report!: (d: number, t: number) => void
    let finish!: (r: VideoResult) => void
    const { renderVideo, save, videoBlob } = setupScene(
      (_p, o) =>
        new Promise<VideoResult>((r) => {
          report = o.onProgress!
          finish = r
        }),
    )
    await user.click(screen.getByTestId('render-mode-video'))
    await user.click(screen.getByTestId('render-start'))
    expect(renderVideo).toHaveBeenCalledWith(expect.objectContaining({ id: 'hd-30', container: 'mp4' }), expect.objectContaining({ signal: expect.any(AbortSignal) }))
    act(() => report(3, 120))
    expect(screen.getByTestId('render-progress').textContent).toContain('Frame 3 of 120')
    await act(async () => finish({ blob: videoBlob, frames: 120, width: 1920, height: 1080 }))
    const video = (await screen.findByTestId('render-video-preview')) as HTMLVideoElement
    expect(video.tagName).toBe('VIDEO')
    expect(video.controls).toBe(true)
    expect(video.loop).toBe(true)
    expect(screen.getByTestId('render-download').getAttribute('download')).toBe('showcase-hd-30.mp4')
    await user.click(screen.getByTestId('render-save'))
    expect(save).toHaveBeenCalledWith('showcase-hd-30.mp4', videoBlob)
    expect((await screen.findByTestId('render-saved')).textContent).toBe('Saved to renders/showcase-hd-30.mp4')
  })

  it('GIF mode previews an image', async () => {
    const user = userEvent.setup()
    const { renderVideo } = setupScene()
    await user.click(screen.getByTestId('render-mode-gif'))
    await user.click(screen.getByTestId('render-start'))
    expect(await screen.findByTestId('render-preview')).toBeTruthy()
    expect(screen.queryByTestId('render-video-preview')).toBeNull()
    expect(renderVideo).toHaveBeenCalledWith(expect.objectContaining({ id: 'gif-square', container: 'gif' }), expect.anything())
    expect(screen.getByTestId('render-download').getAttribute('download')).toBe('showcase-gif-square.gif')
  })

  it('Cancel aborts the signal and returns to the form', async () => {
    const user = userEvent.setup()
    let signal!: AbortSignal
    setupScene((_p, o) => {
      signal = o.signal!
      return new Promise<VideoResult>((_, reject) => o.signal!.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
    })
    await user.click(screen.getByTestId('render-mode-video'))
    await user.click(screen.getByTestId('render-start'))
    await user.click(screen.getByTestId('render-cancel'))
    expect(signal.aborted).toBe(true)
    await waitFor(() => expect((screen.getByTestId('render-start') as HTMLButtonElement).disabled).toBe(false))
    expect(screen.queryByTestId('render-progress')).toBeNull()
    expect(screen.queryByTestId('render-error')).toBeNull()
  })

  it('shows the exact codec message and keeps the form usable', async () => {
    const user = userEvent.setup()
    const { renderVideo } = setupScene(async () => {
      throw new CodecUnsupportedError('avc')
    })
    await user.click(screen.getByTestId('render-mode-video'))
    await user.click(screen.getByTestId('render-start'))
    expect((await screen.findByTestId('render-error')).textContent).toBe('This browser cannot encode H.264; use a WebM preset or Google Chrome')
    expect((screen.getByTestId('render-start') as HTMLButtonElement).disabled).toBe(false)
    await user.click(screen.getByTestId('render-start'))
    await waitFor(() => expect(renderVideo).toHaveBeenCalledTimes(2))
  })
})

describe('RenderDialog workspace presets', () => {
  const banner: RenderPreset = { id: 'banner', label: 'Banner', group: 'social', width: 1500, height: 500, format: 'jpg', transparent: false, supersample: 2 }
  const tall: VideoPreset = { id: 'tall', label: 'Tall clip', group: 'social', width: 720, height: 1280, fps: 30, container: 'mp4', codec: 'avc', bitrateMbps: 8 }

  it('lists a Workspace group and applies the preset', async () => {
    const user = userEvent.setup()
    const renderFn = vi.fn<(p: RenderPreset) => Promise<RenderResult>>(async () => result())
    render(
      <RenderDialog open onOpenChange={() => {}} objectId="hero" render={renderFn} save={async (n) => n} extraRenderPresets={[banner]} />,
    )
    await user.click(screen.getByTestId('render-preset'))
    expect(await screen.findByText('Workspace')).toBeTruthy()
    await user.click(await screen.findByRole('option', { name: /Banner/ }))
    expect(el('render-width').value).toBe('1500')
    expect(el('render-height').value).toBe('500')
    await user.click(screen.getByTestId('render-start'))
    await waitFor(() => expect(renderFn).toHaveBeenCalledTimes(1))
    expect(renderFn.mock.calls[0]![0]).toMatchObject({ id: 'banner', label: 'Banner', group: 'social', width: 1500, format: 'jpg' })
  })

  it('lists video presets under Workspace in scene tabs', async () => {
    const user = userEvent.setup()
    const renderVideo = vi.fn(async (p: VideoPreset) => ({ blob: new Blob(['v']), frames: 10, width: p.width, height: p.height }))
    render(
      <RenderDialog
        open
        onOpenChange={() => {}}
        objectId="s"
        render={async () => result()}
        save={async (n) => n}
        scene={{ duration: 1, fps: 30 }}
        renderVideo={renderVideo}
        extraVideoPresets={[tall]}
      />,
    )
    await user.click(screen.getByTestId('render-mode-video'))
    await user.click(screen.getByTestId('render-preset'))
    await user.click(await screen.findByRole('option', { name: /Tall clip/ }))
    expect(screen.getByTestId('render-size').textContent).toContain('720×1280')
    await user.click(screen.getByTestId('render-start'))
    await waitFor(() => expect(renderVideo).toHaveBeenCalled())
    expect(renderVideo.mock.calls[0]![0]).toMatchObject({ id: 'tall', width: 720 })
  })
})
