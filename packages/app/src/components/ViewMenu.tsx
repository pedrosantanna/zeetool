import { CAMERA_PRESETS, type CameraPreset } from '@zee-tool/engine/stage'
import { Button, IconCamera, IconChevronUpDown, Menu } from '../ui'

/** `1`–`7` map to the presets in this order. */
export const CAMERA_PRESET_ORDER = Object.keys(CAMERA_PRESETS) as CameraPreset[]

export const PRESET_LABEL: Record<CameraPreset, string> = {
  front: 'Front',
  back: 'Back',
  left: 'Left',
  right: 'Right',
  top: 'Top',
  bottom: 'Bottom',
  iso: 'Iso',
}

export interface ViewMenuProps {
  /** Last preset applied (the trigger shows it); null after a free orbit. */
  current: CameraPreset | null
  disabled?: boolean
  onPreset(preset: CameraPreset): void
}

/** Camera view presets (Front … Iso, keys 1–7) in a menu on the canvas. */
export function ViewMenu({ current, disabled, onPreset }: ViewMenuProps) {
  return (
    <Menu
      side="top"
      align="end"
      trigger={
        <Button
          variant="ghost"
          size="sm"
          data-testid="view-menu"
          aria-label="Camera view"
          disabled={disabled}
          icon={<IconCamera size={14} />}
          trailing={<IconChevronUpDown size={12} />}
          className="h-7 text-fg"
        >
          {current ? PRESET_LABEL[current] : 'Free'}
        </Button>
      }
      items={[
        { heading: 'View' },
        ...CAMERA_PRESET_ORDER.map((preset, i) => ({
          label: PRESET_LABEL[preset],
          shortcut: String(i + 1),
          testId: `camera-preset-${preset}`,
          onSelect: () => onPreset(preset),
        })),
      ]}
    />
  )
}
