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
