import { useSyncExternalStore } from 'react'
import type { History } from '../state/history'
import { Button, IconButton, IconExport, IconMoon, IconRedo, IconRender, IconSidebarLeft, IconSidebarRight, IconSun, IconUndo, type Theme } from '../ui'
import { TabStrip, type TabStripProps } from './TabStrip'

const IS_MAC = typeof navigator !== 'undefined' && navigator.platform.includes('Mac')
const MOD = IS_MAC ? '⌘' : 'Ctrl'

export interface TopBarProps extends Omit<TabStripProps, 'actions'> {
  history: History
  onUndo(): void
  onRedo(): void
  /** Render and Export act on the active tab's file; disabled on Home or a broken file. */
  canRender: boolean
  onRender(): void
  onExport(): void
  libraryCollapsed: boolean
  inspectorCollapsed: boolean
  onToggleLibrary(): void
  onToggleInspector(): void
  theme: Theme
  onTheme(theme: Theme): void
}

/** Slim top bar: library toggle, tab pills (Home pinned), undo/redo, inspector toggle, theme, Render and Export. */
export function TopBar(props: TopBarProps) {
  const { history, canRender, theme } = props
  return (
    <header data-testid="top-bar" className="flex h-11 shrink-0 items-center gap-2 bg-chrome pr-2 pl-2">
      <IconButton
        size="sm"
        data-testid="toggle-library"
        label={props.libraryCollapsed ? 'Show library' : 'Hide library'}
        shortcut="["
        pressed={!props.libraryCollapsed}
        onClick={props.onToggleLibrary}
        icon={<IconSidebarLeft size={16} />}
        className="aria-pressed:bg-transparent aria-pressed:text-fg-muted"
      />
      <span aria-hidden className="mr-1 ml-0.5 text-body font-semibold tracking-tight text-fg select-none">
        Zee
      </span>
      <TabStrip pinned={props.pinned} tabs={props.tabs} activeId={props.activeId} onSelect={props.onSelect} onClose={props.onClose} />
      <div className="flex shrink-0 items-center gap-0.5">
        <HistoryButtons history={history} onUndo={props.onUndo} onRedo={props.onRedo} />
        <span aria-hidden className="mx-1.5 h-4 w-px bg-line" />
        <IconButton
          size="sm"
          data-testid="theme-toggle"
          label={theme === 'light' ? 'Dark theme' : 'Light theme'}
          onClick={() => props.onTheme(theme === 'light' ? 'dark' : 'light')}
          icon={theme === 'light' ? <IconMoon size={16} /> : <IconSun size={16} />}
        />
        <IconButton
          size="sm"
          data-testid="toggle-inspector"
          label={props.inspectorCollapsed ? 'Show inspector' : 'Hide inspector'}
          shortcut="]"
          pressed={!props.inspectorCollapsed}
          onClick={props.onToggleInspector}
          icon={<IconSidebarRight size={16} />}
          className="aria-pressed:bg-transparent aria-pressed:text-fg-muted"
        />
        <span aria-hidden className="mx-1.5 h-4 w-px bg-line" />
        <Button size="md" data-testid="render-open" disabled={!canRender} onClick={props.onRender} icon={<IconRender size={14} />}>
          Render
        </Button>
        <Button size="md" variant="primary" data-testid="export-open" disabled={!canRender} onClick={props.onExport} icon={<IconExport size={14} />} className="ml-1.5">
          Export
        </Button>
      </div>
    </header>
  )
}

function HistoryButtons({ history, onUndo, onRedo }: { history: History; onUndo(): void; onRedo(): void }) {
  useSyncExternalStore(history.subscribe, history.getVersion)
  const undoLabel = `Undo${history.nextUndo ? ` ${history.nextUndo.label}` : ''}`
  const redoLabel = `Redo${history.nextRedo ? ` ${history.nextRedo.label}` : ''}`
  return (
    <>
      <IconButton size="sm" data-testid="undo" label={undoLabel} shortcut={[MOD, 'Z']} disabled={!history.canUndo} onClick={onUndo} icon={<IconUndo size={16} />} />
      <IconButton
        size="sm"
        data-testid="redo"
        label={redoLabel}
        shortcut={IS_MAC ? ['⇧', '⌘', 'Z'] : ['Ctrl', 'Y']}
        disabled={!history.canRedo}
        onClick={onRedo}
        icon={<IconRedo size={16} />}
      />
    </>
  )
}
