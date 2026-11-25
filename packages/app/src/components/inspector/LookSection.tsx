import type { ReactNode } from 'react'
import { PRESET_PARAMS, type ParamValue, type ShaderPreset } from '@zee-tool/engine'
import { CURATED_COLORS, CardGrid, ColorSwatch, PanelSection, Row, Segmented, SwatchRow, normalizeHex } from '../../ui'
import type { Edit } from './controls'
import { Note, ParamRow } from './controls'
import { STYLES, STYLE_CONTROLS, applyColor, applyParam, applyStyle, colorOf, styleOf, type Appearance, type StyleId } from './lookModel'
import { PresetPreview } from './PresetPreview'

export interface LookSectionProps {
  /** Materials (the object's, or the instance override) and the look they combine with. */
  edit: Edit<Appearance>
  /** false for a scene instance: every style is a material (the scene's look is edited apart). */
  withLook?: boolean
  /** Section title ("Style", "Material"). */
  title?: string
  /** Shown instead of the controls (no instance selected). */
  disabledNote?: string
  /** Without the section chrome (inside Advanced). */
  bare?: boolean
}

function BareBody({ children }: { title: string; storageKey: string; children: ReactNode }) {
  return <div className="flex flex-col gap-2.5">{children}</div>
}

const COLOR_LABEL: Partial<Record<StyleId, string>> = { matcap: 'Tint' }

/** Style tiles with a rendered preview each, the colour, and the chosen style's main controls. */
export function LookSection({ edit, withLook = true, title = 'Style', disabledNote, bare = false }: LookSectionProps) {
  const Wrap = bare ? BareBody : PanelSection
  const { materials, look } = edit.shown
  const style = styleOf(materials, withLook ? look : undefined)
  const color = colorOf(materials)
  const info = STYLES.find((s) => s.id === style)
  const first = materials[0]
  const presetParams = first && 'preset' in first && first.preset === style ? first.params : null
  const controls = (STYLE_CONTROLS[style as StyleId] ?? []).flatMap((key) => PRESET_PARAMS[style as ShaderPreset]?.filter((d) => d.key === key) ?? [])
  const colorChoices = color !== 'auto' && !(CURATED_COLORS as readonly string[]).includes(color) ? [...CURATED_COLORS, color] : CURATED_COLORS

  if (disabledNote) {
    return (
      <Wrap title={title} storageKey={`inspector.visual.${title.toLowerCase()}`}>
        <Note>{disabledNote}</Note>
      </Wrap>
    )
  }

  const setParam = (key: string, v: ParamValue, live: boolean) => {
    const patch = (base: Appearance) => ({ ...base, materials: applyParam(base.materials, key, v) })
    if (live) edit.update(patch)
    else {
      edit.update(patch)
      edit.end('commit')
    }
  }

  return (
    <Wrap title={title} storageKey={`inspector.visual.${title.toLowerCase()}`}>
      <CardGrid
        label={title}
        minTileWidth={68}
        value={style === 'custom' ? null : style}
        onChange={(s) => edit.set((base) => applyStyle(base, s, withLook))}
        options={STYLES.map((s) => ({
          value: s.id,
          label: s.label,
          testId: `style-${s.id}`,
          preview: <PresetPreview style={s.id} color={s.id === 'source' ? 'auto' : color} />,
        }))}
      />
      <Note testId="style-description">
        {style === 'custom'
          ? 'A custom shader (module or node graph) is applied. Pick a style to replace it, or edit it under Advanced.'
          : info?.description}
      </Note>
      {style !== 'source' && style !== 'custom' && (
        <Row label={COLOR_LABEL[style] ?? 'Color'} stacked>
          <div className="flex items-center gap-1.5">
            <SwatchRow
              label={COLOR_LABEL[style] ?? 'Color'}
              auto
              autoLabel={withLook && (style === 'illustration' || style === 'plush') ? 'Own colors' : 'Automatic'}
              colors={colorChoices}
              value={color}
              onChange={(c) => edit.set((base) => applyColor(base, style, c, withLook))}
              className="min-w-0 flex-1"
            />
            <ColorSwatch
              label="Custom color"
              testId="style-color-custom"
              value={color === 'auto' ? '#808080' : color}
              onChange={(c) => {
                const hex = normalizeHex(c)
                if (hex) edit.update((base) => applyColor(base, style, hex, withLook))
              }}
              onCommit={(c) => {
                const hex = normalizeHex(c)
                if (hex) edit.update((base) => applyColor(base, style, hex, withLook))
                edit.end('commit')
              }}
            />
          </div>
        </Row>
      )}
      {presetParams && style === 'toon' && (
        <Row label="Bands">
          <Segmented
            label="Bands"
            size="sm"
            fullWidth
            value={String(presetParams.bands ?? 3)}
            onChange={(b) => setParam('bands', Number(b), false)}
            options={['2', '3', '4'].map((b) => ({ value: b, label: b }))}
          />
        </Row>
      )}
      {presetParams &&
        controls
          .filter((d) => !(style === 'toon' && d.key === 'bands'))
          .map((def) => (
            <ParamRow
              key={def.key}
              def={def}
              testId={`style-param-${def.key}`}
              value={presetParams[def.key]}
              onLive={(v) => setParam(def.key, v, true)}
              onCommit={(v) => setParam(def.key, v, false)}
            />
          ))}
      {!presetParams && withLook && (style === 'illustration' || style === 'plush') && (
        <Note>Shading uses the model's own colors. Pick a color to tune shade and dark mix.</Note>
      )}
    </Wrap>
  )
}
