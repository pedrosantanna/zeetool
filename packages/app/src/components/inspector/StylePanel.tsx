import { useState, type ReactNode } from 'react'
import { Collapsible } from '@base-ui/react/collapsible'
import { styleParamId, type Look, type StyleDef, type StyleParamDef } from '@zee-tool/engine'
import {
  CardGrid,
  ColorSwatch,
  IconButton,
  IconChevronRight,
  IconReset,
  PanelSection,
  Segmented,
  Select,
  Slider,
  SwatchRow,
  Switch,
  cx,
  normalizeHex,
} from '../../ui'
import { readPref, writePref } from '../../ui/storage'
import type { Edit } from './controls'
import { Note } from './controls'
import { DirectionPad } from './DirectionPad'
import { BACKGROUNDS, backgroundFor } from './lookModel'
import { StyleThumb, type StyleThumbSource } from './PresetPreview'
import {
  assignParams,
  directionOf,
  isModified,
  paramGroups,
  pickerStyles,
  primaryParams,
  resetStyle,
  selectStyle,
  shortLabel,
  styleIdOf,
  unitLabel,
  valuesOf,
  type ParamGroup,
  type ParamValue,
} from './styleModel'

export interface StylePanelProps {
  /** The look being edited (an object's or a scene's); `undefined` = the file has none. */
  edit: Edit<Look | undefined>
  /** What the style cards render: the current object, or a sphere. */
  thumbs: StyleThumbSource
  /** Shown under the style description (e.g. a material override that wins over the style's own). */
  note?: ReactNode
  /** Catalog to list; the engine's by default (tests pass a fake entry). */
  styles?: readonly StyleDef[]
}

interface Ctx {
  def: StyleDef
  look: Look | undefined
  values: Record<string, ParamValue>
  /** Live while dragging (`live`), else one discrete write. */
  set(changes: Record<string, ParamValue | undefined>, live?: boolean): void
  commit(): void
}

/**
 * The Visual tab's style: a card per catalog style (thumbnail rendered from the current object), then every
 * parameter of the selected style, generated from the catalog and grouped: primary ones first, then Material,
 * each light, Shadow, Background, Outline and each post pass. Reset per parameter, group and style; only
 * values that differ from the style's defaults reach the file.
 */
export function StylePanel({ edit, thumbs, note, styles }: StylePanelProps) {
  const look = edit.shown
  const list = pickerStyles(styles)
  const id = styleIdOf(look)
  const def = list.find((s) => s.id === id) ?? list[0]!
  const values = valuesOf(def, look)
  const ctx: Ctx = {
    def,
    look,
    values,
    set: (changes, live = false) => (live ? edit.update((l) => assignParams(l, def, changes)) : edit.set((l) => assignParams(l, def, changes))),
    commit: () => edit.end('commit'),
  }
  const anyModified = def.params.some((p) => isModified(def, look, p))
  const primary = primaryParams(def)
  const groups = paramGroups(def)

  return (
    <>
      <PanelSection title="Style" storageKey="inspector.visual.style">
        <CardGrid
          label="Style"
          minTileWidth={72}
          value={def.id}
          onChange={(next) => edit.set((l) => selectStyle(l, next))}
          options={list.map((s) => ({
            value: s.id,
            label: s.label,
            testId: `style-card-${s.id}`,
            preview: <StyleThumb source={thumbs} style={s.id} />,
          }))}
        />
        <Note testId="style-description">{def.description}</Note>
        {note}
      </PanelSection>
      <PanelSection
        title="Parameters"
        storageKey="inspector.visual.params"
        actions={
          anyModified ? (
            <IconButton
              label="Reset style"
              title="Reset every parameter to the style's defaults"
              size="sm"
              tooltip={false}
              data-testid="style-reset-all"
              icon={<IconReset size={14} />}
              onClick={() => edit.set((l) => resetStyle(l, def))}
            />
          ) : null
        }
      >
        {def.params.length === 0 ? (
          <Note testId="style-no-params">This style has no adjustable parameters yet.</Note>
        ) : (
          <>
            {primary.length > 0 && (
              <div className="flex flex-col gap-2" data-testid="style-primary">
                {primary.map((p) => (
                  <ParamRow key={styleParamId(p)} p={p} ctx={ctx} title={p.label} />
                ))}
              </div>
            )}
            {groups.length > 0 && (
              <div className={cx('-mx-4 flex flex-col px-4', primary.length > 0 && 'border-t border-line pt-1')}>
                {groups.map((g) => (
                  <GroupBox key={`${def.id}:${g.group}`} g={g} ctx={ctx} />
                ))}
              </div>
            )}
          </>
        )}
      </PanelSection>
    </>
  )
}

// ---------------------------------------------------------------------------------------------
// Groups
// ---------------------------------------------------------------------------------------------

function ResetButton({ label, onClick, testId }: { label: string; onClick(): void; testId?: string }) {
  return (
    <IconButton label={label} title={label} size="sm" tooltip={false} data-testid={testId} icon={<IconReset size={13} />} onClick={onClick} className="text-fg-subtle hover:text-fg" />
  )
}

function GroupBox({ g, ctx }: { g: ParamGroup; ctx: Ctx }) {
  const { def, look, values } = ctx
  const toggleId = g.toggle ? styleParamId(g.toggle) : null
  const on = toggleId === null ? true : Boolean(values[toggleId])
  const prefKey = `zee.ui.style-group.${g.group}`
  const [open, setOpen] = useState(() => (on ? readPref(prefKey, g.group === 'material') : false))
  const modified = g.params.some((p) => isModified(def, look, p))
  const toggleOpen = (next: boolean) => {
    setOpen(next)
    writePref(prefKey, next)
  }
  const resetGroup = () => ctx.set(Object.fromEntries(g.params.map((p) => [styleParamId(p), undefined])))
  const hasBody = g.body.length > 0

  const header = (
    <div className="flex min-h-8 items-center gap-1">
      {hasBody ? (
        <Collapsible.Trigger
          data-testid={`style-group-${g.group}`}
          className="group/grp -ml-1 flex h-8 min-w-0 flex-1 items-center gap-1 rounded-inner px-1 text-left text-label font-medium text-fg zee-focus zee-transition hover:bg-hover"
        >
          <IconChevronRight size={14} className="shrink-0 text-fg-subtle transition-transform duration-150 ease-zee group-data-panel-open/grp:rotate-90" />
          <span className="truncate">{g.title}</span>
        </Collapsible.Trigger>
      ) : (
        <span data-testid={`style-group-${g.group}`} className="min-w-0 flex-1 truncate pl-0.5 text-label font-medium text-fg">
          {g.title}
        </span>
      )}
      {modified && <ResetButton label={`Reset ${g.title}`} testId={`style-reset-group-${g.group}`} onClick={resetGroup} />}
      {g.toggle && toggleId && (
        <Switch
          label={`${g.title} on`}
          testId={`style-param-${toggleId}`}
          checked={on}
          onChange={(next) => {
            ctx.set({ [toggleId]: next })
            if (hasBody) toggleOpen(next)
          }}
        />
      )}
    </div>
  )

  return (
    <Collapsible.Root open={hasBody && open} onOpenChange={toggleOpen} className="border-b border-line last:border-b-0" data-group={g.group}>
      {header}
      {hasBody && (
        <Collapsible.Panel className="zee-disclosure">
          <div>
            <div className="flex flex-col gap-2 pt-1 pb-3">
              <GroupBody g={g} ctx={ctx} />
            </div>
          </div>
        </Collapsible.Panel>
      )}
    </Collapsible.Root>
  )
}

function GroupBody({ g, ctx }: { g: ParamGroup; ctx: Ctx }) {
  const dir = directionOf(g)
  const rest = g.body.filter((p) => p !== dir?.azimuth && p !== dir?.elevation)
  return (
    <>
      {dir && <DirectionRow g={g} az={dir.azimuth} el={dir.elevation} ctx={ctx} />}
      {rest.map((p) => (
        <ParamRow key={styleParamId(p)} p={p} ctx={ctx} title={g.title} />
      ))}
    </>
  )
}

/** Compact direction pad next to the azimuth and elevation fields. */
function DirectionRow({ g, az, el, ctx }: { g: ParamGroup; az: StyleParamDef; el: StyleParamDef; ctx: Ctx }) {
  const azId = styleParamId(az)
  const elId = styleParamId(el)
  const azimuth = Number(ctx.values[azId])
  const elevation = Number(ctx.values[elId])
  return (
    <div className="flex items-center gap-3">
      <DirectionPad
        label={`${g.title} direction`}
        testId={`style-direction-${g.group}`}
        azimuth={azimuth}
        elevation={elevation}
        azimuthRange={[az.min ?? -180, az.max ?? 180]}
        elevationRange={[el.min ?? 1, el.max ?? 90]}
        onChange={(a, e) => ctx.set({ [azId]: a, [elId]: e }, true)}
        onCommit={ctx.commit}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <ParamRow p={az} ctx={ctx} title={g.title} />
        <ParamRow p={el} ctx={ctx} title={g.title} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------------------------
// Parameters
// ---------------------------------------------------------------------------------------------

function ParamRow({ p, ctx, title }: { p: StyleParamDef; ctx: Ctx; title: string }) {
  const id = styleParamId(p)
  const swatches = p.group === 'background' && p.key === 'color' && ctx.def.params.some((d) => d.group === 'background' && d.key === 'dark')
  const ids = swatches ? [id, 'background.dark'] : [id]
  const modified = swatches
    ? ctx.def.params.filter((d) => ids.includes(styleParamId(d))).some((d) => isModified(ctx.def, ctx.look, d))
    : isModified(ctx.def, ctx.look, p)
  const label = shortLabel(p, title)
  return (
    <div className="flex items-start gap-1" data-param={id} title={p.description}>
      <div className="min-w-0 flex-1">
        {swatches ? <BackgroundSwatches p={p} ctx={ctx} label={label} /> : <Control p={p} ctx={ctx} label={label} />}
      </div>
      <span className="grid size-6 shrink-0 place-items-center">
        {modified && (
          <ResetButton
            label={`Reset ${label}`}
            testId={`style-reset-${id}`}
            onClick={() => ctx.set(Object.fromEntries(ids.map((x) => [x, undefined])))}
          />
        )}
      </span>
    </div>
  )
}

/** Label left, control right: the layout of every control that is not a slider. */
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center gap-3">
      <span className="w-[34%] max-w-28 shrink-0 text-label leading-4 text-pretty text-fg-muted">{label}</span>
      <div className="flex min-w-0 flex-1 items-center justify-end">{children}</div>
    </div>
  )
}

function Control({ p, ctx, label }: { p: StyleParamDef; ctx: Ctx; label: string }) {
  const id = styleParamId(p)
  const value = ctx.values[id]
  const testId = `style-param-${id}`
  switch (p.type) {
    case 'number':
      return (
        <Slider
          label={label}
          testId={testId}
          value={Number(value)}
          min={p.min}
          max={p.max}
          step={p.step}
          integer={p.integer}
          unit={unitLabel(p.unit)}
          onChange={(v) => ctx.set({ [id]: v }, true)}
          onCommit={ctx.commit}
        />
      )
    case 'boolean':
      return (
        <Field label={label}>
          <Switch label={label} testId={testId} checked={Boolean(value)} onChange={(b) => ctx.set({ [id]: b })} />
        </Field>
      )
    case 'color':
      return (
        <Field label={label}>
          <ColorSwatch
            label={label}
            testId={testId}
            showValue
            value={String(value)}
            onChange={(c) => {
              const hex = normalizeHex(c)
              if (hex) ctx.set({ [id]: hex }, true)
            }}
            onCommit={ctx.commit}
          />
        </Field>
      )
    case 'select': {
      const options = p.options ?? []
      if (options.length <= 4) {
        return (
          <div className="flex flex-col gap-1.5">
            <span className="text-label text-fg-muted">{label}</span>
            <Segmented label={label} size="sm" fullWidth value={String(value)} onChange={(v) => ctx.set({ [id]: v })} options={options.map((o) => ({ value: o.value, label: o.label }))} />
          </div>
        )
      }
      return (
        <Field label={label}>
          <Select label={label} testId={testId} className="w-full" value={String(value)} onChange={(v) => ctx.set({ [id]: v })} options={options.map((o) => ({ value: o.value, label: o.label }))} />
        </Field>
      )
    }
  }
}

/** Background colour as the shared swatches (each with its dark tone) plus a custom colour. */
function BackgroundSwatches({ p, ctx, label }: { p: StyleParamDef; ctx: Ctx; label: string }) {
  const id = styleParamId(p)
  const color = String(ctx.values[id]).toLowerCase()
  const colors = BACKGROUNDS.map((b) => b.color)
  const set = (c: string, live = false) => {
    const bg = backgroundFor(c)
    if (bg !== 'auto') ctx.set({ [id]: bg.color, 'background.dark': bg.dark }, live)
  }
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-label text-fg-muted">{label}</span>
      <div className="flex items-start gap-1.5">
        <SwatchRow label={label} colors={colors.includes(color) ? colors : [...colors, color]} value={color} onChange={(c) => set(c)} className="min-w-0 flex-1" />
        <ColorSwatch
          label="Custom background"
          testId={`style-param-${id}`}
          value={color}
          onChange={(c) => {
            const hex = normalizeHex(c)
            if (hex) set(hex, true)
          }}
          onCommit={ctx.commit}
        />
      </div>
    </div>
  )
}
