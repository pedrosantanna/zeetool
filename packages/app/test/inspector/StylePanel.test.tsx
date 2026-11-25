// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { STYLE_DEFS, resolveLook, type Look, type StyleDef } from '@zee-tool/engine'
import { useEdit } from '../../src/components/inspector/controls'
import { StylePanel } from '../../src/components/inspector/StylePanel'
import { FAKE } from './fakeStyle'

const OTHER: StyleDef = { ...FAKE, id: 'clay', label: 'Other', description: 'Another.', params: [] }
const CATALOG = [FAKE, OTHER]

const commits: (Look | undefined)[] = []
beforeEach(() => {
  localStorage.clear()
  commits.length = 0
})
afterEach(cleanup)
const last = () => commits[commits.length - 1]

function Harness({ initial, styles = CATALOG }: { initial?: Look; styles?: readonly StyleDef[] }) {
  const [file, setFile] = useState<Look | undefined>(initial)
  const edit = useEdit<Look | undefined>({
    value: file,
    externalChange: 0,
    live: () => {},
    commit: (l) => {
      commits.push(l)
      setFile(l)
    },
    reload: () => {},
  })
  return <StylePanel edit={edit} thumbs={{ file: null, baseUrl: '/' }} styles={styles} />
}

const toon = () => resolveLook({ style: 'toon' })
const open = async (user: ReturnType<typeof userEvent.setup>, group: string) => user.click(screen.getByTestId(`style-group-${group}`))

describe('style cards', () => {
  it('lists every catalog entry, shows the selected description and writes look.style on click', async () => {
    const user = userEvent.setup()
    render(<Harness initial={toon()} />)
    expect(document.querySelectorAll('[data-testid^="style-card-"]').length).toBe(2)
    expect(screen.getByTestId('style-description').textContent).toBe('A fake style.')
    await user.click(screen.getByTestId('style-card-clay'))
    expect(last()?.style).toBe('clay')
    expect(last()?.params).toBeUndefined()
    expect(screen.getByTestId('style-description').textContent).toBe('Another.')
    expect(screen.getByTestId('style-no-params').textContent).toBe('This style has no adjustable parameters yet.')
  })

  it('lists the whole real catalog by default, and an old plush file selects Felt', () => {
    function Real() {
      const edit = useEdit<Look | undefined>({ value: resolveLook({ style: 'plush' }), externalChange: 0, live() {}, commit() {}, reload() {} })
      return <StylePanel edit={edit} thumbs={{ file: null, baseUrl: '/' }} />
    }
    render(<Real />)
    expect(document.querySelectorAll('[data-testid^="style-card-"]').length).toBe(STYLE_DEFS.length)
    expect(screen.getByTestId('style-card-felt').getAttribute('aria-checked')).toBe('true')
  })
})

describe('parameters', () => {
  it('primary parameters come first and write look.params live and once at the end', async () => {
    const user = userEvent.setup()
    render(<Harness initial={toon()} />)
    const primary = screen.getByTestId('style-primary')
    const slider = within(primary).getByTestId('style-param-material.strength')
    slider.focus()
    await user.keyboard('{ArrowRight}')
    expect(commits.length).toBe(1)
    expect(last()?.params).toEqual({ 'material.strength': 0.6 })
    await user.keyboard('{ArrowLeft}')
    // Back to the default: the key leaves the file.
    expect(last()?.params).toBeUndefined()
  })

  it('shows the groups in order, Material open and the others collapsed', async () => {
    render(<Harness initial={toon()} />)
    const titles = Array.from(document.querySelectorAll('[data-testid^="style-group-"]')).map((e) => e.textContent)
    expect(titles).toEqual(['Material', 'Key light', 'Shadow', 'Grain'])
    expect(screen.getByTestId('style-param-material.tint')).toBeTruthy()
    expect(screen.queryByTestId('style-param-light:key.intensity')).toBeNull()
  })

  it('integer number with a unit, and the colour control, write their values', async () => {
    const user = userEvent.setup()
    render(<Harness initial={toon()} />)
    const depth = screen.getByTestId('style-param-material.depth')
    expect(depth.textContent).toContain('px')
    depth.focus()
    await user.keyboard('{ArrowRight}')
    expect(last()?.params).toEqual({ 'material.depth': 4 })
    await user.click(screen.getByTestId('style-param-material.tint'))
    const hex = await screen.findByRole('textbox', { name: 'Tint hex' })
    fireEvent.change(hex, { target: { value: '00ff00' } })
    fireEvent.keyDown(hex, { key: 'Enter' })
    await waitFor(() => expect(last()?.params).toEqual({ 'material.depth': 4, 'material.tint': '#00ff00' }))
  })

  it('a select with up to four options is segmented', async () => {
    const user = userEvent.setup()
    render(<Harness initial={toon()} />)
    await open(user, 'shadow')
    await user.click(screen.getByRole('radio', { name: 'Soft' }))
    expect(last()?.params).toEqual({ 'shadow.type': 'soft' })
  })

  it('a longer select is a dropdown', async () => {
    const user = userEvent.setup()
    const many: StyleDef = {
      ...FAKE,
      params: [
        { group: 'shadow', key: 'type', label: 'Shadow', type: 'select', default: 'a', options: ['a', 'b', 'c', 'd', 'e'].map((v) => ({ value: v, label: v.toUpperCase() })) },
      ],
    }
    render(<Harness initial={toon()} styles={[many]} />)
    await open(user, 'shadow')
    await user.click(screen.getByTestId('style-param-shadow.type'))
    await user.click(await screen.findByRole('option', { name: 'D' }))
    expect(last()?.params).toEqual({ 'shadow.type': 'd' })
  })

  it('a group with an on switch starts collapsed when off; switching it on writes the key and expands it', async () => {
    const user = userEvent.setup()
    render(<Harness initial={toon()} />)
    expect(screen.queryByTestId('style-param-post:grain.amount')).toBeNull()
    await user.click(screen.getByTestId('style-param-post:grain.on'))
    expect(last()?.params).toEqual({ 'post:grain.on': true })
    expect(await screen.findByTestId('style-param-post:grain.amount')).toBeTruthy()
    await user.click(screen.getByTestId('style-param-post:grain.on'))
    expect(last()?.params).toBeUndefined()
  })

  it('a light group has a direction pad next to the numeric fields', async () => {
    const user = userEvent.setup()
    render(<Harness initial={toon()} />)
    await open(user, 'light:key')
    const pad = screen.getByTestId('style-direction-light:key')
    pad.focus()
    await user.keyboard('{ArrowRight}')
    expect(last()?.params).toEqual({ 'light:key.azimuth': 5 })
    await user.keyboard('{ArrowUp}')
    expect(last()?.params).toEqual({ 'light:key.azimuth': 5, 'light:key.elevation': 50 })
    expect(screen.getByTestId('style-param-light:key.azimuth')).toBeTruthy()
    expect(screen.getByTestId('style-param-light:key.intensity')).toBeTruthy()
  })
})

describe('reset', () => {
  const edited = () => resolveLook({ style: 'toon', params: { 'material.strength': 0.9, 'material.depth': 6, 'shadow.type': 'soft' } })

  it('shows no reset on defaults', () => {
    render(<Harness initial={toon()} />)
    expect(screen.queryByTestId('style-reset-all')).toBeNull()
    expect(document.querySelector('[data-testid^="style-reset-"]')).toBeNull()
  })

  it('resets one parameter, one group and the whole style', async () => {
    const user = userEvent.setup()
    render(<Harness initial={edited()} />)
    await user.click(screen.getByTestId('style-reset-material.strength'))
    expect(last()?.params).toEqual({ 'material.depth': 6, 'shadow.type': 'soft' })
    await user.click(screen.getByTestId('style-reset-group-material'))
    expect(last()?.params).toEqual({ 'shadow.type': 'soft' })
    await user.click(screen.getByTestId('style-reset-all'))
    expect(last()?.params).toBeUndefined()
    expect(screen.queryByTestId('style-reset-all')).toBeNull()
  })
})
