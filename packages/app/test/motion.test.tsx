// @vitest-environment jsdom
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { ChromePresence } from '../src/components/ChromePresence'
import { canAnimate, layoutMotionActive, onLayoutMotion, runLayoutMotion, settleLayoutMotion, trackRect } from '../src/ui/motion'

/** Turns on the motion path jsdom lacks: matchMedia (no reduced motion) and Element.animate. */
function enableMotion() {
  const finished: { resolve(): void }[] = []
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }))
  const animate = vi.fn(() => {
    let resolve!: () => void
    const p = new Promise<void>((r) => (resolve = r))
    finished.push({ resolve })
    return { finished: p, cancel: vi.fn() } as unknown as Animation
  })
  Element.prototype.animate = animate as unknown as Element['animate']
  return { animate, finishAll: () => finished.splice(0).forEach((f) => f.resolve()) }
}

function rectOf(el: Element, r: { left: number; top: number; right: number; bottom: number }) {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ ...r, width: r.right - r.left, height: r.bottom - r.top, x: r.left, y: r.top, toJSON() {} } as DOMRect)
}

const savedAnimate = Element.prototype.animate

beforeEach(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
})

afterEach(() => {
  cleanup()
  settleLayoutMotion()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Element.prototype.animate = savedAnimate
})

describe('ChromePresence', () => {
  it('without motion (jsdom, reduced motion) shows and hides at once', () => {
    expect(canAnimate()).toBe(false)
    const { rerender } = render(
      <ChromePresence show animate={false} edge="left" testId="col">
        <p>body</p>
      </ChromePresence>,
    )
    expect(screen.getByTestId('col')).toBeTruthy()
    rerender(
      <ChromePresence show={false} animate={false} edge="left" testId="col">
        <p>body</p>
      </ChromePresence>,
    )
    expect(screen.queryByText('body')).toBeNull()
  })

  it('when animated, keeps the same content mounted in an inert fixed layer until the slide-out ends', async () => {
    const { animate, finishAll } = enableMotion()
    const mounts = vi.fn()
    function Body() {
      useEffect(() => mounts(), [])
      return <p>body</p>
    }
    const { rerender } = render(
      <ChromePresence show animate={false} edge="left" testId="col">
        <Body />
      </ChromePresence>,
    )
    rectOf(screen.getByTestId('col'), { left: 0, top: 44, right: 264, bottom: 900 })
    // trackRect recorded the rect at mount (jsdom: zeros); record the mocked one as a ResizeObserver would.
    trackRect(screen.getByTestId('col'))
    rerender(
      <ChromePresence show={false} animate edge="left" testId="col">
        <Body />
      </ChromePresence>,
    )
    expect(screen.queryByTestId('col')).toBeNull() // no longer "the column"
    const layer = screen.getByText('body').parentElement!
    expect(layer.dataset.motion).toBe('exiting')
    expect(layer.hasAttribute('inert')).toBe(true)
    expect(layer.className).toContain('fixed')
    expect(layer.style.width).toBe('264px')
    expect(animate).toHaveBeenCalled()
    expect(mounts).toHaveBeenCalledTimes(1)
    await act(async () => finishAll())
    expect(screen.queryByText('body')).toBeNull()
  })

  it('slides in on an animated show and settles open', async () => {
    const { animate, finishAll } = enableMotion()
    const { rerender } = render(
      <ChromePresence show={false} animate={false} edge="right" testId="col">
        <p>body</p>
      </ChromePresence>,
    )
    rerender(
      <ChromePresence show animate edge="right" testId="col">
        <p>body</p>
      </ChromePresence>,
    )
    expect(screen.getByTestId('col').dataset.motion).toBe('entering')
    expect(animate.mock.calls[0]![0]).toEqual([{ transform: 'translateX(100%)' }, { transform: 'none' }])
    await act(async () => finishAll())
    expect(screen.getByTestId('col').dataset.motion).toBe('open')
  })
})

describe('runLayoutMotion', () => {
  it('holds edges that moved inward, clips edges that moved outward, and tells viewports to wait', () => {
    const { animate } = enableMotion()
    vi.useFakeTimers()
    const main = document.createElement('main')
    const card = document.createElement('div')
    main.append(card)
    document.body.append(main)
    rectOf(main, { left: 0, top: 44, right: 1000, bottom: 900 })
    rectOf(card, { left: 0, top: 44, right: 1000, bottom: 900 })
    trackRect(main)
    trackRect(card)
    const begin = vi.fn()
    const settle = vi.fn()
    const off = onLayoutMotion({ begin, settle })

    // The library opened (left edge moved in by 264) and the inspector closed (right edge moved out by 320).
    rectOf(main, { left: 264, top: 44, right: 1320, bottom: 900 })
    rectOf(card, { left: 264, top: 44, right: 1320, bottom: 900 })
    const m = runLayoutMotion({ el: main, card })
    expect(m).not.toBeNull()
    expect(layoutMotionActive()).toBe(true)
    expect(main.style.marginLeft).toBe('-264px')
    expect(main.style.marginRight).toBe('')
    expect(animate.mock.calls[0]![0]).toEqual([
      { clipPath: 'inset(0px 320px 0px 0px round 12px)' },
      { clipPath: 'inset(0px 0px 0px 0px round 12px)' },
    ])
    expect(begin).toHaveBeenCalledWith(expect.objectContaining({ from: expect.objectContaining({ left: 0, right: 1000 }), to: expect.objectContaining({ left: 264, right: 1320 }) }))

    vi.advanceTimersByTime(m!.duration)
    expect(layoutMotionActive()).toBe(false)
    expect(main.style.marginLeft).toBe('')
    expect(settle).toHaveBeenCalledTimes(1)
    off()
    main.remove()
    vi.useRealTimers()
  })

  it('does nothing without motion support', () => {
    const el = document.createElement('div')
    expect(runLayoutMotion({ el, card: el })).toBeNull()
  })
})
