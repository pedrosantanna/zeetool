import { PRESET_PARAMS, type Look, type ParamValue, type ShaderPreset } from '@zee-tool/engine'
import { CURATED_COLORS, CardGrid, ColorSwatch, NumberField, PanelSection, Row, Segmented, Switch, SwatchRow, normalizeHex } from '../../ui'
import type { Edit } from './controls'
import { Note, ParamRow } from './controls'
import { STYLES, STYLE_CONTROLS, applyColor, applyParam, applyStyle, colorOf, lookOrBase, styleOf, type Appearance, type StyleId } from './lookModel'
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
}

const COLOR_LABEL: Partial<Record<StyleId, string>> = { matcap: 'Tint' }

/** Style tiles with a rendered preview each, the colour, and the chosen style's main controls. */
export function LookSection({ edit, withLook = true, title = 'Style', disabledNote }: LookSectionProps) {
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
      <PanelSection title={title} storageKey={`inspector.visual.${title.toLowerCase()}`}>
        <Note>{disabledNote}</Note>
      </PanelSection>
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
    <PanelSection title={title} storageKey={`inspector.visual.${title.toLowerCase()}`}>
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
    </PanelSection>
  )
}

/** Ink outlines of the look (illustration and plush): on/off with width, crease angle and ink colour. */
export function OutlineSection({ edit }: { edit: Edit<Look | undefined> }) {
  const look = lookOrBase(edit.shown)
  const o = look.outline
  const setOutline = (patch: Partial<Look['outline']>, live = false) => {
    const fn = (base: Look | undefined) => {
      const l = lookOrBase(base)
      return { ...l, outline: { ...l.outline, ...patch } }
    }
    if (live) edit.update(fn)
    else edit.set(fn)
  }
  return (
    <PanelSection title="Outline" storageKey="inspector.visual.outline">
      <Row label="Outline">
        <div className="flex w-full items-center justify-end gap-2">
          <NumberField
            label="Outline width"
            testId="look-outline-width"
            value={o.width}
            min={0}
            max={12}
            step={0.25}
            unit="px"
            disabled={!o.enabled}
            onChange={(width) => setOutline({ width }, true)}
            onCommit={() => edit.end('commit')}
            className="min-w-0 flex-1"
          />
          <Switch label="Outline" testId="look-outline" checked={o.enabled} onChange={(enabled) => setOutline({ enabled })} />
        </div>
      </Row>
      <Row label="Crease">
        <NumberField
          label="Crease angle"
          testId="look-outline-crease"
          value={o.crease}
          min={1}
          max={180}
          integer
          unit="°"
          disabled={!o.enabled}
          onChange={(crease) => setOutline({ crease }, true)}
          onCommit={() => edit.end('commit')}
          className="w-full"
        />
      </Row>
      <Row label="Ink">
        <ColorSwatch
          label="Ink"
          testId="look-outline-color"
          showValue
          disabled={!o.enabled}
          value={o.color}
          onChange={(c) => {
            const hex = normalizeHex(c)
            if (hex) setOutline({ color: hex }, true)
          }}
          onCommit={() => edit.end('commit')}
        />
      </Row>
    </PanelSection>
  )
}
