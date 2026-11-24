// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ConfigBanner } from '../src/components/ConfigBanner'

afterEach(cleanup)

describe('ConfigBanner', () => {
  it('renders nothing without messages', () => {
    render(<ConfigBanner messages={[]} />)
    expect(screen.queryByTestId('config-banner')).toBeNull()
  })

  it('lists the messages and dismisses; new messages bring it back', () => {
    const { rerender } = render(<ConfigBanner messages={['zee.config.ts: boom']} />)
    expect(screen.getByTestId('config-banner').textContent).toContain('zee.config.ts: boom')
    fireEvent.click(screen.getByTestId('config-banner-dismiss'))
    expect(screen.queryByTestId('config-banner')).toBeNull()
    rerender(<ConfigBanner messages={['zee.config.ts: boom']} />)
    expect(screen.queryByTestId('config-banner')).toBeNull()
    rerender(<ConfigBanner messages={['zee.config.ts: other']} />)
    expect(screen.getByTestId('config-banner').textContent).toContain('other')
  })
})
