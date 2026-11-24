import type { ReactNode, SVGProps } from 'react'

/**
 * Zee Tool icon set: 16 px grid, 1.5 px stroke, round caps and joins, `currentColor`.
 * Icons are decorative by default (`aria-hidden`); give the control around them an accessible name.
 * Pass `size` to scale (the stroke scales with it, which keeps the set coherent at 20/24 px).
 */
export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'children'> {
  size?: number
}

function make(name: string, body: ReactNode, fill = false) {
  function Icon({ size = 16, ...rest }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill={fill ? 'currentColor' : 'none'}
        stroke={fill ? 'none' : 'currentColor'}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
        focusable={false}
        data-icon={name}
        {...rest}
      >
        {body}
      </svg>
    )
  }
  Icon.displayName = `Icon${name[0]!.toUpperCase()}${name.slice(1)}`
  return Icon
}

export const IconHome = make('home', <path d="M2.75 7.25 8 2.75l5.25 4.5v5.5a.5.5 0 0 1-.5.5H9.75V9.5h-3.5v3.75h-3a.5.5 0 0 1-.5-.5z" />)
export const IconPlus = make('plus', <path d="M8 3v10M3 8h10" />)
export const IconSearch = make(
  'search',
  <>
    <circle cx="7" cy="7" r="4.25" />
    <path d="m10.25 10.25 3 3" />
  </>,
)
export const IconUndo = make('undo', <path d="M5.5 3.75 2.75 6.5 5.5 9.25M3 6.5h6.25a3.75 3.75 0 0 1 0 7.5H7.5" />)
export const IconRedo = make('redo', <path d="m10.5 3.75 2.75 2.75-2.75 2.75M13 6.5H6.75a3.75 3.75 0 0 0 0 7.5H8.5" />)
export const IconRender = make(
  'render',
  <>
    <rect x="2.25" y="3.25" width="11.5" height="9.5" rx="1.75" />
    <path d="m2.75 11 3.25-3.25 2.5 2.5 1.5-1.5 3.25 3.25" />
    <circle cx="10.5" cy="6" r="0.9" />
  </>,
)
export const IconExport = make('export', <path d="M8 10V2.75M5.25 5.25 8 2.5l2.75 2.75M3.25 8.75v3.5c0 .55.45 1 1 1h7.5c.55 0 1-.45 1-1v-3.5" />)
export const IconPlay = make('play', <path d="M5 3.4v9.2a.6.6 0 0 0 .9.52l7.6-4.6a.6.6 0 0 0 0-1.04L5.9 2.88A.6.6 0 0 0 5 3.4z" />, true)
export const IconPause = make(
  'pause',
  <>
    <rect x="3.75" y="3" width="3" height="10" rx="0.75" />
    <rect x="9.25" y="3" width="3" height="10" rx="0.75" />
  </>,
  true,
)
export const IconStepBack = make('step-back', <path d="M4 3.25v9.5M12.25 3.6v8.8a.5.5 0 0 1-.78.42L5.9 8.42a.5.5 0 0 1 0-.84l5.57-4.4a.5.5 0 0 1 .78.42z" />)
export const IconSelect = make('select', <path d="M3.25 2.75 12.5 7.1 8.5 8.5 6.9 12.6z" />)
export const IconMove = make(
  'move',
  <path d="M8 2v12M2 8h12M8 2 6.25 3.75M8 2l1.75 1.75M8 14l-1.75-1.75M8 14l1.75-1.75M2 8l1.75-1.75M2 8l1.75 1.75M14 8l-1.75-1.75M14 8l-1.75 1.75" />,
)
export const IconRotate = make('rotate', <path d="M13 8a5 5 0 1 1-1.46-3.54M13 2.75v2.5h-2.5" />)
export const IconScale = make(
  'scale',
  <>
    <path d="M9.25 2.75h4v4M13.25 2.75 8.5 7.5" />
    <rect x="2.75" y="8.25" width="5" height="5" rx="1" />
  </>,
)
export const IconEye = make(
  'eye',
  <>
    <path d="M1.75 8S4 3.75 8 3.75 14.25 8 14.25 8 12 12.25 8 12.25 1.75 8 1.75 8z" />
    <circle cx="8" cy="8" r="2" />
  </>,
)
export const IconView = IconEye
export const IconGrid = make(
  'grid',
  <>
    <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" />
    <path d="M6.17 2.5v11M9.83 2.5v11M2.5 6.17h11M2.5 9.83h11" />
  </>,
)
export const IconFrame = make('frame', <path d="M2.75 5.5V3.75c0-.55.45-1 1-1H5.5M10.5 2.75h1.75c.55 0 1 .45 1 1V5.5M13.25 10.5v1.75c0 .55-.45 1-1 1H10.5M5.5 13.25H3.75c-.55 0-1-.45-1-1V10.5M6.25 8h3.5M8 6.25v3.5" />)
export const IconCamera = make(
  'camera',
  <>
    <rect x="1.75" y="4.25" width="9" height="7.5" rx="1.5" />
    <path d="m10.75 7 3.5-2v6l-3.5-2" />
  </>,
)
export const IconLight = make(
  'light',
  <>
    <circle cx="8" cy="8" r="2.75" />
    <path d="M8 1.75v1.5M8 12.75v1.5M14.25 8h-1.5M3.25 8h-1.5M12.42 3.58l-1.06 1.06M4.64 11.36l-1.06 1.06M12.42 12.42l-1.06-1.06M4.64 4.64 3.58 3.58" />
  </>,
)
export const IconSparkles = make(
  'sparkles',
  <>
    <path d="M6.5 2.75 7.6 5.9l3.15 1.1-3.15 1.1-1.1 3.15-1.1-3.15L2.25 7l3.15-1.1z" />
    <path d="M11.75 9.5v3.5M10 11.25h3.5" />
  </>,
)
export const IconLook = IconSparkles
export const IconMotion = make('motion', <path d="M2 10.5c1.5 0 2-5 4-5s2.5 5 4.5 5 2-2.5 3.5-2.5M2 13.25h3M8.5 13.25h5.5" />)
export const IconCharacter = make(
  'character',
  <>
    <circle cx="8" cy="4.25" r="2" />
    <path d="M4.5 8.75c0-1.1.9-2 2-2h3c1.1 0 2 .9 2 2v1.5h-1.25v3.5h-4.5v-3.5H4.5z" />
  </>,
)
export const IconCube = make('cube', <path d="M8 1.9 13.25 4.9v6.2L8 14.1l-5.25-3V4.9zM2.9 5 8 7.9l5.1-2.9M8 7.9v6" />)
export const IconScene = make(
  'scene',
  <>
    <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.75" />
    <path d="M1.75 6h12.5M5 2.75 6.5 6M9 2.75 10.5 6" />
  </>,
)
export const IconChevronDown = make('chevron-down', <path d="m4.5 6.25 3.5 3.5 3.5-3.5" />)
export const IconChevronUp = make('chevron-up', <path d="m4.5 9.75 3.5-3.5 3.5 3.5" />)
export const IconChevronLeft = make('chevron-left', <path d="M9.75 4.5 6.25 8l3.5 3.5" />)
export const IconChevronRight = make('chevron-right', <path d="M6.25 4.5 9.75 8l-3.5 3.5" />)
export const IconChevronUpDown = make('chevron-up-down', <path d="M5.25 6 8 3.25 10.75 6M5.25 10 8 12.75 10.75 10" />)
export const IconClose = make('close', <path d="m4 4 8 8M12 4l-8 8" />)
export const IconMore = make(
  'more',
  <>
    <circle cx="3.5" cy="8" r="1.1" />
    <circle cx="8" cy="8" r="1.1" />
    <circle cx="12.5" cy="8" r="1.1" />
  </>,
  true,
)
export const IconSidebarLeft = make(
  'sidebar-left',
  <>
    <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.75" />
    <path d="M6 2.75v10.5M3.5 5.25H4.5M3.5 7.25H4.5" />
  </>,
)
export const IconSidebarRight = make(
  'sidebar-right',
  <>
    <rect x="1.75" y="2.75" width="12.5" height="10.5" rx="1.75" />
    <path d="M10 2.75v10.5M11.5 5.25h1M11.5 7.25h1" />
  </>,
)
export const IconMaximize = make('maximize', <path d="M9.5 2.75h3.75V6.5M13 3 9.25 6.75M6.5 13.25H2.75V9.5M3 13l3.75-3.75" />)
export const IconSettings = make(
  'settings',
  <>
    <path d="M2.75 4.5h6M11.75 4.5h1.5M2.75 11.5h1.5M7.25 11.5h6" />
    <circle cx="10.25" cy="4.5" r="1.5" />
    <circle cx="5.75" cy="11.5" r="1.5" />
  </>,
)
export const IconWarning = make('warning', <path d="M8 2.75 1.9 13.1a.6.6 0 0 0 .52.9h11.16a.6.6 0 0 0 .52-.9zM8 6.5v3M8 11.6v.05" />)
export const IconCheck = make('check', <path d="m3.25 8.5 3 3 6.5-7" />)
export const IconPipette = make('pipette', <path d="m9.5 4 2.5 2.5M3 13l.75-2.25L10.25 4.25a1.77 1.77 0 0 1 2.5 2.5L6.25 13.25z" />)
export const IconSun = make(
  'sun',
  <>
    <circle cx="8" cy="8" r="2.75" />
    <path d="M8 1.75v1.25M8 13v1.25M1.75 8H3M13 8h1.25M3.58 3.58l.88.88M11.54 11.54l.88.88M3.58 12.42l.88-.88M11.54 4.46l.88-.88" />
  </>,
)
export const IconMoon = make('moon', <path d="M13.25 9.6A5.5 5.5 0 0 1 6.4 2.75a5.5 5.5 0 1 0 6.85 6.85z" />)
export const IconPan = make(
  'pan',
  <path d="M5.5 8.25V4a1 1 0 0 1 2 0v3.5M7.5 7V3a1 1 0 0 1 2 0v4M9.5 7.25V4a1 1 0 0 1 2 0v5.25c0 2.6-1.65 4.5-4.25 4.5-1.6 0-2.6-.7-3.45-2l-1.6-2.55a1 1 0 0 1 1.65-1.1L5.5 9.75" />,
)
export const IconZoom = make(
  'zoom',
  <>
    <circle cx="7" cy="7" r="4.25" />
    <path d="m10.25 10.25 3 3M5.25 7h3.5M7 5.25v3.5" />
  </>,
)
export const IconReset = make('reset', <path d="M3 8a5 5 0 1 0 1.46-3.54M3 2.75v2.5h2.5" />)

/** Every icon by name, for the gallery and for data-driven menus. */
export const ICONS = {
  home: IconHome,
  plus: IconPlus,
  search: IconSearch,
  undo: IconUndo,
  redo: IconRedo,
  render: IconRender,
  export: IconExport,
  play: IconPlay,
  pause: IconPause,
  'step-back': IconStepBack,
  select: IconSelect,
  move: IconMove,
  rotate: IconRotate,
  scale: IconScale,
  eye: IconEye,
  grid: IconGrid,
  frame: IconFrame,
  camera: IconCamera,
  light: IconLight,
  sparkles: IconSparkles,
  motion: IconMotion,
  character: IconCharacter,
  cube: IconCube,
  scene: IconScene,
  'chevron-down': IconChevronDown,
  'chevron-up': IconChevronUp,
  'chevron-left': IconChevronLeft,
  'chevron-right': IconChevronRight,
  'chevron-up-down': IconChevronUpDown,
  close: IconClose,
  more: IconMore,
  'sidebar-left': IconSidebarLeft,
  'sidebar-right': IconSidebarRight,
  maximize: IconMaximize,
  settings: IconSettings,
  warning: IconWarning,
  check: IconCheck,
  pipette: IconPipette,
  sun: IconSun,
  moon: IconMoon,
  pan: IconPan,
  zoom: IconZoom,
  reset: IconReset,
} as const

export type IconName = keyof typeof ICONS
