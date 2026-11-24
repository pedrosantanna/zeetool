import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button, IconButton } from './Button'
import { Card, CardGrid, type CardOption } from './Card'
import { Chip, ChipGroup } from './Chip'
import { ColorPicker, ColorSwatch } from './ColorSwatch'
import { Disclosure } from './Disclosure'
import { ICONS, IconCamera, IconChevronDown, IconCube, IconExport, IconFrame, IconMaximize, IconMore, IconMove, IconPause, IconPlay, IconPlus, IconRedo, IconRender, IconRotate, IconScale, IconSearch, IconSelect, IconUndo } from './icons'
import { Kbd } from './Kbd'
import { Menu } from './Menu'
import { OverlayPill, PillDivider, ShortcutSheet, StatusDot } from './Overlay'
import { Hint, Panel, PanelSection, Row } from './Panel'
import { ITEM_CLASS, POPUP_CLASS } from './popup'
import { Segmented } from './Segmented'
import { Select } from './Select'
import { NumberField, Slider } from './Slider'
import { StatTrio } from './StatTrio'
import { Switch } from './Switch'
import { SwatchRow } from './SwatchRow'
import { Tabs } from './Tabs'
import { ToastPreview, ToastProvider, useToast } from './Toast'
import { TooltipProvider } from './Tooltip'
import { ThemeScope, cx, type Theme } from './theme'

/**
 * Dev-only UI gallery (`/?ui=gallery`): every primitive in every state, light and dark side by side.
 * Hover/active/focus are forced with `data-preview` so one screenshot shows them all.
 */
export function Gallery() {
  return (
    <TooltipProvider>
      <div className="h-full overflow-y-auto bg-chrome font-sans text-body text-fg">
        <div className="min-w-[1360px]">
          {(['light', 'dark'] as const).map((t) => (
            <ThemeScope key={t} theme={t} className="flex flex-col gap-3 bg-chrome px-6 pt-5 pb-6 text-body text-fg">
              <header className="flex items-baseline justify-between">
                <h1 className="m-0 text-heading font-semibold tracking-tight">Zee UI</h1>
                <span className="text-label text-fg-muted">{t === 'light' ? 'Light (default)' : 'Dark'}</span>
              </header>
              <AppMock />
            </ThemeScope>
          ))}
          <div className="grid grid-cols-2">
            <Column theme="light" />
            <Column theme="dark" />
          </div>
        </div>
      </div>
    </TooltipProvider>
  )
}

function Column({ theme }: { theme: Theme }) {
  return (
    <ThemeScope theme={theme} className="flex min-w-0 flex-col gap-8 bg-chrome px-6 pt-5 pb-16 text-body text-fg">
      <ToastProvider>
        <header className="flex items-baseline justify-between">
          <h2 className="m-0 text-title font-semibold">Components</h2>
          <span className="text-label text-fg-muted">{theme === 'light' ? 'Light (default)' : 'Dark'}</span>
        </header>
        <Block title="Foundations">
          <Foundations />
        </Block>
        <Block title="Buttons">
          <Buttons />
        </Block>
        <Block title="Selection">
          <Selection />
        </Block>
        <Block title="Values">
          <Values />
        </Block>
        <Block title="Popups">
          <Popups />
        </Block>
        <Block title="Icons">
          <Icons />
        </Block>
      </ToastProvider>
    </ThemeScope>
  )
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="m-0 border-b border-line pb-2 text-body font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/** Forces a visual state on the first control inside. */
function Force({ state, children }: { state?: 'hover' | 'active' | 'focus'; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (!state) return
    const t = ref.current?.querySelector('[role=slider],[role=spinbutton],[role=radio],[role=switch],button,input')
    t?.setAttribute('data-preview', state)
  })
  return (
    <span ref={ref} className="contents">
      {children}
    </span>
  )
}

function Cell({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex min-w-0 flex-col items-start gap-1.5', className)}>
      {children}
      <span className="text-caption text-fg-subtle">{label}</span>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// App mock: the canvas card with overlay pills, and the inspector sidebar.

const STYLES: CardOption<string>[] = [
  { value: 'source', label: 'Source' },
  { value: 'pbr', label: 'PBR' },
  { value: 'toon', label: 'Toon' },
  { value: 'clay', label: 'Clay' },
  { value: 'glass', label: 'Glass', badge: 'New' },
  { value: 'matcap', label: 'Matcap' },
]

const SPHERE: Record<string, string> = {
  source: 'radial-gradient(circle at 35% 30%, #ffd2a8, #e07a3f 45%, #6b2c12 100%)',
  pbr: 'radial-gradient(circle at 35% 30%, #ffffff, #9aa7b8 40%, #2b3240 100%)',
  toon: 'radial-gradient(circle at 35% 30%, #8fb0ff 0 38%, #4f7cff 38% 70%, #2a49b8 70%)',
  clay: 'radial-gradient(circle at 35% 30%, #f1ece6, #c9bfb4 50%, #7d7268 100%)',
  glass: 'radial-gradient(circle at 35% 30%, rgb(255 255 255 / 0.95), rgb(170 210 255 / 0.35) 45%, rgb(40 70 120 / 0.55) 100%)',
  matcap: 'radial-gradient(circle at 35% 30%, #fff6d6, #d4a84a 45%, #4a3410 100%)',
}

function sphere(v: string) {
  return <span className="size-[62%] rounded-pill shadow-[0_6px_10px_-4px_rgb(0_0_0/0.35)]" style={{ background: SPHERE[v] }} />
}

function AppMock() {
  return (
    <div className="flex h-[680px] gap-2 rounded-card border border-line bg-chrome p-2">
      <LibraryMock />
      <CanvasMock />
      <InspectorMock />
    </div>
  )
}

function LibraryMock() {
  const [active, setActive] = useState('toon-torus')
  const groups = [
    { heading: 'Scenes', icon: <IconFrame size={14} />, items: ['Product shot', 'Showcase', 'Walk cycle'] },
    { heading: 'Objects', icon: <IconCube size={14} />, items: ['CSG Bracket', 'Sample Cube', 'Toon Torus', 'Twisted column'] },
  ]
  return (
    <Panel variant="sidebar" title="Library" actions={<IconButton size="sm" label="New" shortcut={['⌘', 'N']} icon={<IconPlus size={14} />} />} className="w-[232px] shrink-0">
      <div className="flex flex-col gap-4 px-2 pb-3">
        {groups.map((g) => (
          <div key={g.heading} className="flex flex-col">
            <h3 className="m-0 px-2 pb-1 text-label font-medium text-fg-muted">{g.heading}</h3>
            {g.items.map((name) => {
              const id = name.toLowerCase().replace(/ /g, '-')
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active === id || undefined}
                  onClick={() => setActive(id)}
                  className="flex h-8 items-center gap-2 rounded-inner px-2 text-left text-body text-fg-muted zee-focus zee-transition hover:bg-hover hover:text-fg aria-current:bg-field aria-current:font-medium aria-current:text-fg [&>svg]:text-fg-subtle"
                >
                  {g.icon}
                  <span className="truncate">{name}</span>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </Panel>
  )
}

function CanvasMock() {
  const [projection, setProjection] = useState<'persp' | 'ortho'>('persp')
  const [quality, setQuality] = useState('high')
  const [camera, setCamera] = useState('main')
  const [playing, setPlaying] = useState(true)
  return (
    <div className="relative min-w-0 flex-1 overflow-hidden rounded-card bg-card shadow-card">
      <div className="absolute inset-0 grid place-items-center">
        <div className="flex flex-col items-center">
          <span className="size-36 rounded-pill" style={{ background: SPHERE.toon }} />
          <span className="-mt-2 h-4 w-32 rounded-[50%] bg-black/10 blur-md" />
        </div>
      </div>
      <div className="pointer-events-none absolute inset-3 flex flex-col justify-between">
        <div className="flex items-start justify-between">
          <OverlayPill aria-label="Playback">
            <IconButton size="sm" label={playing ? 'Pause' : 'Play'} shortcut="Space" icon={playing ? <IconPause size={14} /> : <IconPlay size={14} />} onClick={() => setPlaying(!playing)} />
            <PillDivider />
            <Select
              label="Quality"
              size="sm"
              quiet
              value={quality}
              onChange={setQuality}
              options={[
                { value: 'draft', label: 'Draft' },
                { value: 'high', label: 'High quality' },
              ]}
            />
            <PillDivider />
            <StatusDot tone="success">60 fps</StatusDot>
          </OverlayPill>
          <AxisGizmo />
        </div>
        <div className="flex items-center justify-end">
          <OverlayPill vertical aria-label="Navigate">
            <IconButton size="sm" label="Zoom" icon={<IconSearch size={14} />} tooltipSide="left" />
            <IconButton size="sm" label="Pan" icon={<IconMove size={14} />} tooltipSide="left" />
            <PillDivider vertical />
            <IconButton size="sm" label="Frame selection" shortcut="F" icon={<IconFrame size={14} />} tooltipSide="left" />
          </OverlayPill>
        </div>
        <div className="flex items-end justify-between">
          <OverlayPill aria-label="View">
            <Segmented
              label="Projection"
              size="sm"
              value={projection}
              onChange={setProjection}
              options={[
                { value: 'persp', label: 'Perspective' },
                { value: 'ortho', label: 'Orthographic' },
              ]}
              className="!h-7 bg-transparent p-0"
            />
            <PillDivider />
            <Select
              label="Camera"
              size="sm"
              quiet
              value={camera}
              onChange={setCamera}
              options={[
                { value: 'main', label: 'Main camera', icon: <IconCamera size={14} /> },
                { value: 'free', label: 'Free view', icon: <IconCamera size={14} /> },
              ]}
            />
          </OverlayPill>
          <ShortcutSheet
            groups={[
              {
                heading: 'View',
                items: [
                  { label: 'Frame selection', keys: 'F' },
                  { label: 'Toggle grid', keys: 'G' },
                  { label: 'Hide interface', keys: ['⌘', '.'] },
                ],
              },
              {
                heading: 'Edit',
                items: [
                  { label: 'Undo', keys: ['⌘', 'Z'] },
                  { label: 'Redo', keys: ['⇧', '⌘', 'Z'] },
                ],
              },
            ]}
          />
        </div>
      </div>
    </div>
  )
}

function AxisGizmo() {
  const axes = [
    { label: 'X', x: 30, y: 14, color: 'var(--zee-axis-x)' },
    { label: 'Y', x: 0, y: -30, color: 'var(--zee-axis-y)' },
    { label: 'Z', x: -22, y: 18, color: 'var(--zee-axis-z)' },
  ]
  return (
    <svg width="76" height="76" viewBox="-38 -38 76 76" role="img" aria-label="Axis gizmo" className="pointer-events-auto">
      {axes.map((a) => (
        <g key={a.label}>
          <line x1="0" y1="0" x2={a.x * 0.72} y2={a.y * 0.72} stroke={a.color} strokeWidth="1.75" strokeLinecap="round" />
          <circle cx={a.x} cy={a.y} r="7.5" fill={a.color} />
          <text x={a.x} y={a.y + 3.5} textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#fff">
            {a.label}
          </text>
        </g>
      ))}
    </svg>
  )
}

function InspectorMock() {
  const [tab, setTab] = useState<'look' | 'light' | 'motion'>('look')
  const [style, setStyle] = useState('toon')
  const [color, setColor] = useState('#4f7cff')
  const [outline, setOutline] = useState('auto')
  const [bands, setBands] = useState(4)
  const [width, setWidth] = useState(3)
  const [rim, setRim] = useState(0.25)
  const [shadows, setShadows] = useState(true)
  const [mode, setMode] = useState<'soft' | 'hard'>('soft')
  const [env, setEnv] = useState('studio')
  return (
    <Panel variant="sidebar" label="Inspector" className="w-[312px] shrink-0" toolbar={<Tabs label="Inspector" value={tab} onChange={setTab} tabs={[{ value: 'look', label: 'Look' }, { value: 'light', label: 'Light' }, { value: 'motion', label: 'Motion' }]} />}>
      <PanelSection title="Style" storageKey="gallery.style">
        <CardGrid label="Style" value={style} onChange={setStyle} options={STYLES.map((s) => ({ ...s, preview: sphere(s.value) }))} />
      </PanelSection>
      <PanelSection title="Color" actions={<IconButton size="sm" label="More color options" icon={<IconMore size={14} />} />}>
        <Row label="Base">
          <ColorSwatch label="Base color" value={color} onChange={setColor} showValue />
        </Row>
        <Row label="Outline" stacked hint="Automatic picks a darker shade of the base color.">
          <SwatchRow label="Outline color" auto value={outline} onChange={setOutline} colors={['#18181b', '#ffffff', '#3b82f6']} />
        </Row>
      </PanelSection>
      <PanelSection title="Shading">
        <Row label="Bands">
          <NumberField label="Bands" value={bands} onChange={setBands} min={2} max={8} integer />
        </Row>
        <Row label="Outline width">
          <NumberField label="Outline width" value={width} onChange={setWidth} min={0} max={10} step={0.5} unit="px" />
        </Row>
        <Slider label="Rim light" value={rim} onChange={setRim} min={0} max={1} step={0.01} />
        <Row label="Shadows">
          <Switch label="Shadows" checked={shadows} onChange={setShadows} />
        </Row>
        <Row label="Edge">
          <Segmented label="Edge" size="sm" value={mode} onChange={setMode} options={[{ value: 'soft', label: 'Soft' }, { value: 'hard', label: 'Hard' }]} />
        </Row>
        <Row label="Environment">
          <Select label="Environment" value={env} onChange={setEnv} className="w-full" options={[{ value: 'studio', label: 'Studio' }, { value: 'sky', label: 'Sky' }, { value: 'none', label: 'None' }]} />
        </Row>
        <Disclosure label="Advanced" summary="6">
          <Hint>Transform, material parameters and the node graph live here.</Hint>
        </Disclosure>
      </PanelSection>
      <PanelSection title="Object info" collapsible={false}>
        <StatTrio
          stats={[
            { value: 35728, label: 'triangles' },
            { value: 17866, label: 'vertices' },
            { value: 3, label: 'materials' },
          ]}
        />
      </PanelSection>
    </Panel>
  )
}

// ---------------------------------------------------------------------------------------------

function Foundations() {
  const colors = [
    ['chrome', 'bg-chrome'],
    ['card', 'bg-card'],
    ['field', 'bg-field'],
    ['line', 'bg-line'],
    ['fg-subtle', 'bg-fg-subtle'],
    ['fg-muted', 'bg-fg-muted'],
    ['fg', 'bg-fg'],
    ['primary', 'bg-primary'],
    ['danger', 'bg-danger'],
    ['warning', 'bg-warning'],
    ['success', 'bg-success'],
    ['canvas accent', 'bg-canvas-accent'],
  ] as const
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-6 gap-2">
        {colors.map(([name, cls]) => (
          <div key={name} className="flex flex-col gap-1">
            <span className={cx('h-9 rounded-control ring-1 ring-line ring-inset', cls)} />
            <span className="text-caption text-fg-muted">{name}</span>
          </div>
        ))}
      </div>
      <div className="flex items-end gap-5">
        <span className="text-heading font-semibold">Heading 18</span>
        <span className="text-title font-semibold">Title 15</span>
        <span className="text-body">Body 13</span>
        <span className="text-label text-fg-muted">Label 12</span>
        <span className="text-caption text-fg-subtle">Caption 11</span>
        <span className="ml-auto text-body zee-numeric">0123456789</span>
      </div>
      <div className="flex items-center gap-3">
        {(['inner 6', 'control 8', 'card 12', 'pill'] as const).map((r, i) => (
          <span key={r} className={cx('grid h-10 w-20 place-items-center border border-line bg-card text-caption text-fg-muted shadow-xs', ['rounded-inner', 'rounded-control', 'rounded-card', 'rounded-pill'][i])}>
            {r}
          </span>
        ))}
        <span className="grid h-10 w-24 place-items-center rounded-control bg-card text-caption text-fg-muted shadow-pill">pill shadow</span>
        <span className="grid h-10 w-24 place-items-center rounded-control bg-card text-caption text-fg-muted shadow-popover">popover</span>
      </div>
    </div>
  )
}

const STATES = [
  ['Default', undefined],
  ['Hover', 'hover'],
  ['Pressed', 'active'],
  ['Focus', 'focus'],
] as const

function Buttons() {
  const toast = useToast()
  return (
    <div className="flex flex-col gap-4">
      {(['primary', 'secondary', 'ghost', 'danger'] as const).map((v) => (
        <div key={v} className="flex items-start gap-4">
          <span className="w-16 pt-1.5 text-label text-fg-muted capitalize">{v}</span>
          {STATES.map(([label, s]) => (
            <Cell key={label} label={label}>
              <Force state={s}>
                <Button variant={v} icon={v === 'primary' ? <IconExport size={14} /> : undefined}>
                  {v === 'primary' ? 'Export' : v === 'danger' ? 'Delete' : 'Render'}
                </Button>
              </Force>
            </Cell>
          ))}
          <Cell label="Disabled">
            <Button variant={v} disabled>
              {v === 'primary' ? 'Export' : v === 'danger' ? 'Delete' : 'Render'}
            </Button>
          </Cell>
        </div>
      ))}
      <div className="flex items-start gap-4">
        <span className="w-16 pt-1.5 text-label text-fg-muted">Sizes</span>
        <Cell label="sm">
          <Button size="sm">Small</Button>
        </Cell>
        <Cell label="md">
          <Button>Medium</Button>
        </Cell>
        <Cell label="lg">
          <Button size="lg" variant="primary">
            Large
          </Button>
        </Cell>
        <Cell label="Menu">
          <Menu
            trigger={<Button trailing={<IconChevronDown size={14} />} icon={<IconPlus size={14} />}>New</Button>}
            items={[
              { heading: 'Create' },
              { label: 'Scene', icon: <IconFrame size={14} />, shortcut: ['⌘', 'N'] },
              { label: 'Object', icon: <IconCube size={14} /> },
              { separator: true },
              { label: 'Show grid', checked: true },
              { label: 'Delete', danger: true },
            ]}
          />
        </Cell>
        <Cell label="Toast">
          <Button onClick={() => toast.add({ title: 'Exported toon-torus.glb', description: '1.2 MB in Downloads', type: 'success' })}>Show toast</Button>
        </Cell>
      </div>
      <div className="flex items-start gap-4">
        <span className="w-16 pt-1.5 text-label text-fg-muted">Icon</span>
        <Cell label="Ghost">
          <IconButton label="Undo" shortcut={['⌘', 'Z']} icon={<IconUndo />} />
        </Cell>
        <Cell label="Hover">
          <Force state="hover">
            <IconButton label="Redo" icon={<IconRedo />} />
          </Force>
        </Cell>
        <Cell label="Pressed (on)">
          <IconButton label="Select" pressed icon={<IconSelect />} />
        </Cell>
        <Cell label="Focus">
          <Force state="focus">
            <IconButton label="Move" icon={<IconMove />} />
          </Force>
        </Cell>
        <Cell label="Secondary">
          <IconButton variant="secondary" label="Render" icon={<IconRender />} />
        </Cell>
        <Cell label="Disabled">
          <IconButton label="Rotate" disabled icon={<IconRotate />} />
        </Cell>
        <Cell label="Kbd">
          <Kbd keys={['⇧', '⌘', 'Z']} />
        </Cell>
      </div>
    </div>
  )
}

function Selection() {
  const [seg, setSeg] = useState<'select' | 'move' | 'rotate' | 'scale'>('move')
  const [chip, setChip] = useState('all')
  const [sw, setSw] = useState(true)
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Cell label="Segmented">
          <Segmented label="Unit" value="m" onChange={() => {}} options={[{ value: 'm', label: 'Meters' }, { value: 'cm', label: 'Centimeters' }]} />
        </Cell>
        <Cell label="Icons only">
          <Segmented
            label="Tool"
            iconOnly
            value={seg}
            onChange={setSeg}
            options={[
              { value: 'select', label: 'Select', icon: <IconSelect /> },
              { value: 'move', label: 'Move', icon: <IconMove /> },
              { value: 'rotate', label: 'Rotate', icon: <IconRotate /> },
              { value: 'scale', label: 'Scale', icon: <IconScale /> },
            ]}
          />
        </Cell>
        <Cell label="Focus">
          <Force state="focus">
            <Segmented label="Edge" size="sm" value="soft" onChange={() => {}} options={[{ value: 'soft', label: 'Soft' }, { value: 'hard', label: 'Hard' }]} />
          </Force>
        </Cell>
        <Cell label="Disabled">
          <Segmented label="Edge" size="sm" disabled value="soft" onChange={() => {}} options={[{ value: 'soft', label: 'Soft' }, { value: 'hard', label: 'Hard' }]} />
        </Cell>
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <Cell label="ChipGroup">
          <ChipGroup
            label="Kind"
            value={chip}
            onChange={setChip}
            options={[
              { value: 'all', label: 'All', count: 12 },
              { value: 'scenes', label: 'Scenes', count: 3 },
              { value: 'objects', label: 'Objects', count: 7 },
              { value: 'characters', label: 'Characters', count: 2, disabled: true },
            ]}
          />
        </Cell>
        <Cell label="Chip hover · focus">
          <div className="flex gap-1.5">
            <Force state="hover">
              <Chip>Sky</Chip>
            </Force>
            <Force state="focus">
              <Chip selected>Studio</Chip>
            </Force>
          </div>
        </Cell>
        <Cell label="Switch on · off · focus · disabled">
          <div className="flex h-7 items-center gap-3">
            <Switch label="Shadows" checked={sw} onChange={setSw} />
            <Switch label="Grid" checked={false} onChange={() => {}} />
            <Force state="focus">
              <Switch label="Focus" checked onChange={() => {}} />
            </Force>
            <Switch label="Disabled" checked disabled onChange={() => {}} />
          </div>
        </Cell>
      </div>
      <div className="grid grid-cols-6 gap-2 [&>div]:items-stretch">
        <Cell label="Default">
          <Card label="Clay" preview={sphere('clay')} />
        </Cell>
        <Cell label="Hover">
          <Force state="hover">
            <Card label="PBR" preview={sphere('pbr')} />
          </Force>
        </Cell>
        <Cell label="Selected">
          <Card label="Toon" preview={sphere('toon')} selected />
        </Cell>
        <Cell label="Focus">
          <Force state="focus">
            <Card label="Glass" preview={sphere('glass')} badge="New" />
          </Force>
        </Cell>
        <Cell label="Disabled">
          <Card label="Pixel" preview={sphere('matcap')} disabled />
        </Cell>
        <Cell label="Error">
          <Card label="Custom" error="Preview failed to render" />
        </Cell>
      </div>
      <div className="flex items-start gap-6">
        <Cell label="SwatchRow">
          <SwatchRow label="Skin" auto value="#e0ac69" onChange={() => {}} colors={['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#5c3a1e']} />
        </Cell>
        <Cell label="Color swatch · with value · disabled">
          <div className="flex items-center gap-3">
            <ColorSwatch label="Color" value="#ef4444" onChange={() => {}} />
            <ColorSwatch label="Rim" value="#ffffff" onChange={() => {}} showValue />
            <ColorSwatch label="Locked" value="#3b82f6" onChange={() => {}} disabled />
          </div>
        </Cell>
      </div>
    </div>
  )
}

function Values() {
  const [a, setA] = useState(0.62)
  const [b, setB] = useState(45)
  const [c, setC] = useState(1.5)
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-3">
      <Cell label="Slider" className="items-stretch">
        <Slider label="Roughness" value={a} onChange={setA} min={0} max={1} />
      </Cell>
      <Cell label="Hover" className="items-stretch">
        <Force state="hover">
          <Slider label="Metalness" value={0.2} onChange={() => {}} min={0} max={1} />
        </Force>
      </Cell>
      <Cell label="Focus (keyboard)" className="items-stretch">
        <Force state="focus">
          <Slider label="Rotation" value={b} onChange={setB} min={0} max={360} step={1} integer unit="°" />
        </Force>
      </Cell>
      <Cell label="Unbounded scrub field" className="items-stretch">
        <Slider label="Position X" value={c} onChange={setC} step={0.01} unit="m" />
      </Cell>
      <Cell label="Disabled" className="items-stretch">
        <Slider label="Speed" value={1} onChange={() => {}} min={0} max={4} disabled />
      </Cell>
      <Cell label="Error" className="items-stretch">
        <Slider label="Height" value={2.4} onChange={() => {}} min={0} max={3} error="Taller than the rig allows (2.2 m)" />
      </Cell>
      <Cell label="Number field · focus · error" className="items-stretch">
        <div className="grid grid-cols-3 gap-2">
          <NumberField label="Outline" value={3} onChange={() => {}} min={0} step={0.5} unit="px" />
          <Force state="focus">
            <NumberField label="Opacity" value={5} onChange={() => {}} min={0} max={100} integer unit="%" />
          </Force>
          <NumberField label="Bands" value={12} onChange={() => {}} integer error />
        </div>
      </Cell>
      <Cell label="Select · disabled · error" className="items-stretch">
        <div className="grid grid-cols-3 gap-2">
          <Select label="Mode" value="a" onChange={() => {}} options={[{ value: 'a', label: 'Studio' }]} />
          <Select label="Mode" value="a" disabled onChange={() => {}} options={[{ value: 'a', label: 'Sky' }]} />
          <Select label="Mode" value="a" error onChange={() => {}} options={[{ value: 'a', label: 'Missing' }]} />
        </div>
      </Cell>
      <Cell label="Disclosure" className="items-stretch">
        <Disclosure label="Advanced" summary="Transform, Material" defaultOpen>
          <Row label="Position" hint="Meters from the scene origin.">
            <NumberField label="Position" value={0} onChange={() => {}} unit="m" />
          </Row>
        </Disclosure>
      </Cell>
      <Cell label="StatTrio" className="items-stretch">
        <StatTrio
          stats={[
            { value: 2400, label: 'frames' },
            { value: '24', label: 'fps' },
            { value: '1:40', label: 'duration' },
          ]}
        />
      </Cell>
    </div>
  )
}

function Popups() {
  return (
    <div className="flex flex-wrap items-start gap-5">
      <Cell label="Menu">
        <div className={cx(POPUP_CLASS, 'w-56 p-1')}>
          <div className="px-2 pt-1.5 pb-1 text-caption font-medium text-fg-subtle">View</div>
          <div className={ITEM_CLASS}>
            <IconFrame size={14} />
            <span className="flex-1">Frame selection</span>
            <Kbd keys="F" />
          </div>
          <div className={ITEM_CLASS} data-highlighted="">
            <IconMaximize size={14} />
            <span className="flex-1">Hide interface</span>
            <Kbd keys={['⌘', '.']} />
          </div>
          <div className={ITEM_CLASS} data-disabled="">
            <IconCamera size={14} />
            <span className="flex-1">Save camera</span>
          </div>
          <div className="mx-1 my-1 h-px bg-line" />
          <div className={cx(ITEM_CLASS, 'text-danger')}>
            <span className="flex-1">Delete object</span>
          </div>
        </div>
      </Cell>
      <Cell label="Color popover">
        <div className={cx(POPUP_CLASS, 'w-[236px] p-3')}>
          <ColorPicker label="Color" hex="#3b82f6" recent={['#4f7cff', '#ff6b5b', '#2b2d33']} onChange={() => {}} onCommit={() => {}} />
        </div>
      </Cell>
      <div className="flex w-[340px] flex-col gap-3">
        <Cell label="Tooltip">
          <span className="flex items-center gap-2 rounded-inner bg-primary px-2 py-1 text-label font-medium text-primary-fg shadow-popover">
            Undo
            <Kbd keys={['⌘', 'Z']} className="-mr-1 [&>kbd]:border-transparent [&>kbd]:bg-primary-fg/15 [&>kbd]:text-primary-fg/80 [&>kbd]:shadow-none" />
          </span>
        </Cell>
        <Cell label="Toasts" className="items-stretch">
          <div className="flex flex-col gap-2">
            <ToastPreview type="success" title="Exported toon-torus.glb" description="1.2 MB in Downloads" />
            <ToastPreview type="error" title="Render failed" description="WebGPU is unavailable. Try WebGL in Settings." />
            <ToastPreview title="Saved" />
          </div>
        </Cell>
      </div>
    </div>
  )
}

function Icons() {
  return (
    <div className="grid grid-cols-10 gap-1">
      {Object.entries(ICONS).map(([name, Icon]) => (
        <div key={name} title={name} className="flex flex-col items-center gap-1 rounded-control py-2 text-fg hover:bg-hover">
          <Icon />
          <span className="max-w-full truncate px-1 text-[10px] text-fg-subtle">{name}</span>
        </div>
      ))}
    </div>
  )
}
