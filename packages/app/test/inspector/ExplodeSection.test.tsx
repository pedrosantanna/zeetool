// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { resolveLook, type Look } from '@zee-tool/engine'
import { useEdit } from '../../src/components/inspector/controls'
import { ExplodeSection, withExplode } from '../../src/components/inspector/ExplodeSection'

const commits: (Look | undefined)[] = []
beforeEach(() => {
  localStorage.clear()
  commits.length = 0
})
afterEach(cleanup)
const last = () => commits[commits.length - 1]

function Harness({ initial, parts = 3 }: { initial?: Look; parts?: number | null }) {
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
  return <ExplodeSection edit={edit} parts={parts} />
}

describe('withExplode', () => {
  it('sets and drops the field, starting from the default look', () => {
    expect(withExplode(undefined, { amount: 1, axis: 'x' }).explode).toEqual({ amount: 1, axis: 'x' })
    const look = resolveLook({ style: 'toon', explode: { amount: 2, axis: 'z' } })
    const off = withExplode(look, undefined)
    expect('explode' in off).toBe(false)
    expect(off.style).toBe('toon')
  })
})

describe('ExplodeSection', () => {
  it('renders every field, off by default, with the axis disabled until on', () => {
    render(<Harness initial={resolveLook({ style: 'toon' })} />)
    expect(screen.getByTestId('explode-on').getAttribute('aria-checked')).toBe('false')
    expect(screen.getByTestId('explode-amount')).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Axis' }).getAttribute('aria-disabled')).toBe('true')
    expect(screen.queryByTestId('explode-hint')).toBeNull()
  })

  it('the switch writes look.explode with the start spread, keeping the style, and off removes it', async () => {
    const user = userEvent.setup()
    render(<Harness initial={resolveLook({ style: 'toon' })} />)
    await user.click(screen.getByTestId('explode-on'))
    expect(last()?.explode).toEqual({ amount: 1, axis: 'y' })
    expect(last()?.style).toBe('toon')
    expect(screen.getByTestId('explode-on').getAttribute('aria-checked')).toBe('true')
    await user.click(screen.getByTestId('explode-on'))
    expect(last() && 'explode' in last()!).toBe(false)
  })

  it('the axis commits once and keeps the amount', async () => {
    const user = userEvent.setup()
    render(<Harness initial={resolveLook({ explode: { amount: 2, axis: 'y' } })} />)
    await user.click(screen.getByRole('radio', { name: 'X' }))
    expect(commits).toHaveLength(1)
    expect(last()?.explode).toEqual({ amount: 2, axis: 'x' })
  })

  it('the amount writes through the look edit, one commit per key, and 0 removes the field', async () => {
    const user = userEvent.setup()
    render(<Harness initial={resolveLook({ explode: { amount: 1, axis: 'y' } })} />)
    const slider = screen.getByTestId('explode-amount')
    slider.focus()
    await user.keyboard('{ArrowRight}')
    expect(commits).toHaveLength(1)
    expect(last()?.explode?.amount).toBeCloseTo(1.05)
    expect(last()?.explode?.axis).toBe('y')
    await user.keyboard('{Home}')
    expect(last() && 'explode' in last()!).toBe(false)
    expect(screen.getByTestId('explode-on').getAttribute('aria-checked')).toBe('false')
  })

  it('is disabled with a hint when there is a single part, and stays enabled while the count is unknown', () => {
    const { unmount } = render(<Harness parts={1} />)
    expect(screen.getByTestId('explode-hint')).toBeTruthy()
    expect(screen.getByTestId('explode-on').hasAttribute('data-disabled')).toBe(true)
    unmount()
    render(<Harness parts={null} />)
    expect(screen.queryByTestId('explode-hint')).toBeNull()
    expect(screen.getByTestId('explode-on').hasAttribute('data-disabled')).toBe(false)
  })
})
