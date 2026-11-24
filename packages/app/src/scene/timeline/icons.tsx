import type { Ease } from '@zee-tool/engine'

interface IconProps {
  className?: string
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.3,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export function PlayIcon({ className = 'size-3' }: IconProps) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className={className} fill="currentColor">
      <path d="M3 1.8v8.4a.6.6 0 0 0 .9.5l6.6-4.2a.6.6 0 0 0 0-1L3.9 1.3a.6.6 0 0 0-.9.5z" />
    </svg>
  )
}

export function PauseIcon({ className = 'size-3' }: IconProps) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className={className} fill="currentColor">
      <rect x="2.5" y="1.5" width="2.5" height="9" rx="0.6" />
      <rect x="7" y="1.5" width="2.5" height="9" rx="0.6" />
    </svg>
  )
}

export function StartIcon({ className = 'size-3' }: IconProps) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className={className} fill="currentColor">
      <rect x="1.8" y="1.8" width="1.6" height="8.4" rx="0.5" />
      <path d="M10 2.4v7.2a.6.6 0 0 1-.92.5L4.4 6.5a.6.6 0 0 1 0-1l4.68-3.6a.6.6 0 0 1 .92.5z" />
    </svg>
  )
}

export function ChevronIcon({ className = 'size-3' }: IconProps) {
  return (
    <svg aria-hidden viewBox="0 0 12 12" className={className} {...stroke}>
      <path d="M3 4.5 6 7.5l3-3" />
    </svg>
  )
}

export function LoopIcon({ className = 'size-3.5' }: IconProps) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={className} {...stroke}>
      <path d="M3 7V6a2 2 0 0 1 2-2h7.5M10.5 2l2 2-2 2M13 9v1a2 2 0 0 1-2 2H3.5M5.5 14l-2-2 2-2" />
    </svg>
  )
}

export function DiamondIcon({ className = 'size-2.5' }: IconProps) {
  return (
    <svg aria-hidden viewBox="0 0 10 10" className={className} fill="currentColor">
      <path d="M5 .8 9.2 5 5 9.2.8 5z" />
    </svg>
  )
}

export function WarningIcon({ className = 'size-3.5' }: IconProps) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={className} {...stroke}>
      <path d="M8 2.2 14.3 13H1.7z" />
      <path d="M8 6.5v3M8 11.3v.2" />
    </svg>
  )
}

export function CloseIcon({ className = 'size-2.5' }: IconProps) {
  return (
    <svg aria-hidden viewBox="0 0 10 10" className={className} {...stroke}>
      <path d="m2 2 6 6M8 2 2 8" />
    </svg>
  )
}

const EASE_PATH: Record<Ease, string> = {
  linear: 'M2 14 14 2',
  'ease-in': 'M2 14C9 14 13 9 14 2',
  'ease-out': 'M2 14C3 7 7 2 14 2',
  'ease-in-out': 'M2 14C9 14 7 2 14 2',
  step: 'M2 14h12V2',
}

export function EaseIcon({ ease, className = 'size-4' }: IconProps & { ease: Ease }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={className} {...stroke} strokeWidth={1.4}>
      <path d={EASE_PATH[ease]} />
    </svg>
  )
}
