// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ExportFormat } from '@zee-tool/engine'
import { ExportDialog, type ExportRequestOptions } from '../src/components/ExportDialog'

const blob = new Blob(['x'], { type: 'model/gltf-binary' })

function setup(impl?: (f: ExportFormat, o: ExportRequestOptions) => Promise<{ blob: Blob; warnings: string[] }>) {
  const exportFn = vi.fn<(f: ExportFormat, o: ExportRequestOptions) => Promise<{ blob: Blob; warnings: string[] }>>(
    impl ?? (async () => ({ blob, warnings: [] })),
  )
  const save = vi.fn(async (name: string, _b: Blob) => `exports/${name}`)
  function Harness() {
    const [open, setOpen] = useState(true)
    return <ExportDialog open={open} onOpenChange={setOpen} objectId="hero" exportObject={exportFn} save={save} />
  }
  render(<Harness />)
  return { exportFn, save }
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:fake')
  URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

const pressed = (id: string) => screen.getByTestId(id).getAttribute('aria-pressed')

describe('ExportDialog', () => {
  it('lists the six formats with GLB, optimize None and animations on by default', () => {
    setup()
    for (const f of ['glb', 'gltf', 'obj', 'stl', 'ply', 'usdz']) expect(screen.getByTestId(`export-format-${f}`)).toBeTruthy()
    expect(pressed('export-format-glb')).toBe('true')
    expect(pressed('export-optimize-none')).toBe('true')
    expect(screen.getByTestId('export-animations').getAttribute('aria-checked')).toBe('true')
  })

  it('disables the animations switch for formats without animation', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByTestId('export-format-obj'))
    expect(screen.getByTestId('export-animations').getAttribute('aria-disabled')).toBe('true')
    await user.click(screen.getByTestId('export-format-gltf'))
    expect(screen.getByTestId('export-animations').getAttribute('aria-disabled')).not.toBe('true')
  })

  it('exports with the chosen format and optimize, then offers download and save', async () => {
    const user = userEvent.setup()
    const { exportFn, save } = setup()
    await user.click(screen.getByTestId('export-format-gltf'))
    await user.click(screen.getByTestId('export-optimize-web'))
    await user.click(screen.getByTestId('export-start'))
    await waitFor(() => expect(screen.getByTestId('export-download')).toBeTruthy())
    expect(exportFn).toHaveBeenCalledWith('gltf', { optimize: 'web', animations: true })
    expect(screen.getByTestId('export-download').getAttribute('download')).toBe('hero.gltf')
    expect(screen.queryByTestId('export-warnings')).toBeNull()
    await user.click(screen.getByTestId('export-save'))
    await waitFor(() => expect(screen.getByTestId('export-saved').textContent).toContain('exports/hero.gltf'))
    expect(save).toHaveBeenCalledWith('hero.gltf', blob)
  })

  it('shows the warnings of an export', async () => {
    const user = userEvent.setup()
    setup(async () => ({ blob, warnings: ['Animation is not supported in obj; exported the rest pose'] }))
    await user.click(screen.getByTestId('export-format-obj'))
    await user.click(screen.getByTestId('export-start'))
    expect((await screen.findByTestId('export-warnings')).textContent).toContain('exported the rest pose')
  })

  it('shows the error and offers nothing to save when the export fails', async () => {
    const user = userEvent.setup()
    setup(async () => {
      throw new Error('Nothing to export: no meshes under the selected object')
    })
    await user.click(screen.getByTestId('export-start'))
    expect((await screen.findByTestId('export-error')).textContent).toContain('Nothing to export')
    expect(screen.queryByTestId('export-download')).toBeNull()
    expect(screen.queryByTestId('export-save')).toBeNull()
  })

  it('changing a setting discards the previous result', async () => {
    const user = userEvent.setup()
    setup()
    await user.click(screen.getByTestId('export-start'))
    await screen.findByTestId('export-download')
    await user.click(screen.getByTestId('export-optimize-max'))
    expect(screen.queryByTestId('export-download')).toBeNull()
  })
})
