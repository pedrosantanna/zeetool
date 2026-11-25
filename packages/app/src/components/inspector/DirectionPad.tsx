import { useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { cx } from '../../ui'

export interface DirectionPadProps {
  /** Accessible name ("Key direction"). */
  label: string
  /** Degrees around +Y: 0 = from the camera side (bottom of the pad), 90 = from the right. */
  azimuth: number
  /** Degrees above the ground: the centre is straight overhead, the rim is the lowest. */
  elevation: number
  azimuthRange?: readonly [number, number]
  elevationRange?: readonly [number, number]
  /** Live change (pointer move, arrow key). */
  onChange(azimuth: number, elevation: number): void
  /** End of the gesture (pointer up, key up). */
  onCommit(): void
  disabled?: boolean
  testId?: string
}

const SIZE = 64
const RADIUS = 26

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v))

/**
 * Top-down pad for a light's direction: the dot is where the light comes from (the camera is at the bottom).
 * Drag it, or use the arrows (left/right turn the azimuth, up/down raise or lower the elevation; Shift for 1°).
 */
export function DirectionPad({ label, azimuth, elevation, azimuthRange = [-180, 180], elevationRange = [1, 90], onChange, onCommit, disabled, testId }: DirectionPadProps) {
  const root = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const [elLo, elHi] = elevationRange
  const t = elHi === elLo ? 0 : (elHi - elevation) / (elHi - elLo)
  const a = (azimuth * Math.PI) / 180
  const x = SIZE / 2 + Math.sin(a) * t * RADIUS
  const y = SIZE / 2 + Math.cos(a) * t * RADIUS

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = root.current!.getBoundingClientRect()
    const scale = rect.width / SIZE || 1
    const dx = e.clientX - (rect.left + rect.width / 2)
    const dy = e.clientY - (rect.top + rect.height / 2)
    const r = Math.min(1, Math.hypot(dx, dy) / (RADIUS * scale))
    const az = r < 0.02 ? azimuth : Math.round((Math.atan2(dx, dy) * 180) / Math.PI)
    onChange(clamp(az, azimuthRange), clamp(Math.round(elHi - r * (elHi - elLo)), elevationRange))
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 1 : 5
    let az = azimuth
    let el = elevation
    if (e.key === 'ArrowRight') az += step
    else if (e.key === 'ArrowLeft') az -= step
    else if (e.key === 'ArrowUp') el += step
    else if (e.key === 'ArrowDown') el -= step
    else return
    e.preventDefault()
    onChange(clamp(az, azimuthRange), clamp(el, elevationRange))
  }

  return (
    <div
      ref={root}
      role="group"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-description={`Azimuth ${Math.round(azimuth)} degrees, elevation ${Math.round(elevation)} degrees. Arrow keys move the light.`}
      aria-disabled={disabled || undefined}
      data-testid={testId}
      onKeyDown={disabled ? undefined : onKeyDown}
      onKeyUp={(e) => !disabled && e.key.startsWith('Arrow') && onCommit()}
      onPointerDown={(e) => {
        if (disabled) return
        dragging.current = true
        e.currentTarget.setPointerCapture?.(e.pointerId)
        fromPointer(e)
      }}
      onPointerMove={(e) => dragging.current && fromPointer(e)}
      onPointerUp={() => {
        if (!dragging.current) return
        dragging.current = false
        onCommit()
      }}
      onPointerCancel={() => {
        if (dragging.current) {
          dragging.current = false
          onCommit()
        }
      }}
      className={cx(
        'relative size-16 shrink-0 cursor-crosshair touch-none rounded-pill border border-line bg-field select-none zee-focus zee-transition hover:border-line-strong',
        disabled && 'pointer-events-none opacity-45',
      )}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden className="pointer-events-none absolute inset-0 size-full text-line-strong">
        <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS * 0.5} fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 3" />
        <path d={`M${SIZE / 2} 6V${SIZE - 6}M6 ${SIZE / 2}H${SIZE - 6}`} stroke="currentColor" strokeWidth="1" />
        <path d={`M${SIZE / 2} ${SIZE / 2}L${x} ${y}`} stroke="var(--zee-fg-subtle)" strokeWidth="1" />
        <circle cx={x} cy={y} r="5" fill="var(--zee-primary, #18181b)" stroke="var(--zee-card)" strokeWidth="2" />
      </svg>
    </div>
  )
}
