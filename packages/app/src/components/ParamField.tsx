import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Switch } from '@base-ui/react/switch'
import { BUILTIN_TEXTURES, COLOR_PATTERN, type ParamDef, type ParamValue } from '@zee-tool/engine'
import { parseNumber, roundTo, scrubMultiplier, useScrub } from '../state/gesture'

/** Field look shared with the Transform section: a raised box with a scrub handle and an input. */
export const FIELD_CLASS =
  'group/field flex h-6 min-w-0 items-center rounded-sm border border-transparent bg-panel-raised hover:border-border focus-within:border-accent data-[invalid]:border-danger data-[scrubbing]:border-accent has-[:disabled]:opacity-40 has-[:disabled]:hover:border-transparent'
export const SCRUB_HANDLE_CLASS =
  'grid h-full w-5 shrink-0 cursor-ew-resize touch-none place-items-center text-[10px] font-semibold uppercase select-none hover:bg-border/60 active:bg-border group-has-[:disabled]/field:cursor-default'
export const FIELD_INPUT_CLASS =
  'h-full w-full min-w-0 bg-transparent pr-1 tabular-nums text-foreground outline-none disabled:cursor-not-allowed'

export interface ParamFieldProps {
  def: ParamDef
  /** Resolved value (`resolveParams(...).values[def.key]`), so it always has the def's type. */
  value: ParamValue
  /** Every live change (typed, scrubbed, picked). */
  onChange(v: ParamValue): void
  /** End of a gesture: Enter, blur, pointer-up, picker closed, or a discrete pick (switch, select). */
  onCommitGesture(): void
  /** Escape, or blur with an invalid draft: restore the value the gesture started from. */
  onCancelGesture?(): void
  disabled?: boolean
  /** Test id of the main control (default `param-<key>`); sub-elements append `-scrub`, `-swatch`, … */
  testId?: string
}

function testIdOf(props: Pick<ParamFieldProps, 'def' | 'testId'>): string {
  return props.testId ?? `param-${props.def.key}`
}

/** Default scrub step per pointer pixel when a (module) def has none. */
const DEFAULT_STEP = 0.01

function decimalsOf(step: number): number {
  const s = String(step)
  const exp = /e-(\d+)$/.exec(s)
  if (exp) return Number(exp[1])
  return s.split('.')[1]?.length ?? 0
}

/** One labeled row of the Material section; the control depends on `def.type`. */
export function ParamField(props: ParamFieldProps) {
  const { def } = props
  let control: ReactNode
  switch (def.type) {
    case 'number':
      control = <NumberControl {...props} />
      break
    case 'color':
      control = <ColorControl {...props} />
      break
    case 'boolean':
      control = <BooleanControl {...props} />
      break
    case 'texture':
      control = <TextureControl {...props} />
      break
  }
  return (
    <div className="grid grid-cols-[96px_1fr] items-center gap-1">
      <span className="truncate text-muted" title={def.description ?? def.label}>
        {def.label}
      </span>
      {control}
    </div>
  )
}

function useLatest<T>(v: T) {
  const ref = useRef(v)
  ref.current = v
  return ref
}

/**
 * Number: typed (live per keystroke, Enter/blur commits, Escape cancels) or scrubbed on the handle
 * (`def.step` per px, Shift ×10, Alt ×0.1), always clamped to min/max and rounded when `integer`.
 */
function NumberControl({ testId, def, value, onChange, onCommitGesture, onCancelGesture, disabled = false }: ParamFieldProps) {
  const latest = useLatest({ onCommitGesture })
  const [draft, setDraft] = useState<string | null>(null)
  /** Unrounded scrub value, so slow (Alt) drags on integer params still accumulate. */
  const acc = useRef(0)
  const emitted = useRef(0)
  const { scrubbing, bind } = useScrub({ disabled, onEnd: () => latest.current.onCommitGesture() })

  const step = def.step ?? (def.integer ? 1 : DEFAULT_STEP)
  const decimals = decimalsOf(step) + 1
  const current = typeof value === 'number' ? value : Number(def.default)
  const clamp = (n: number) => Math.min(def.max ?? Infinity, Math.max(def.min ?? -Infinity, n))
  const shown = def.integer ? String(current) : String(roundTo(current, decimals))
  const invalid = draft !== null && parseNumber(draft) === null

  const handlers = bind(
    def.key,
    (dx, mods) => {
      acc.current = clamp(acc.current + dx * step * scrubMultiplier(mods))
      const next = def.integer ? Math.round(acc.current) : roundTo(acc.current, decimals)
      if (next === emitted.current) return
      emitted.current = next
      onChange(next)
    },
    () => {
      acc.current = current
      emitted.current = current
    },
  )

  const onType = (text: string) => {
    setDraft(text)
    const n = parseNumber(text)
    if (n === null) return
    const c = clamp(n)
    onChange(def.integer ? Math.round(c) : c)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      setDraft(null)
      onCommitGesture()
      e.currentTarget.select()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setDraft(null)
      onCancelGesture?.()
    }
  }

  return (
    <div data-invalid={invalid || undefined} data-scrubbing={scrubbing !== null || undefined} className={FIELD_CLASS}>
      <span
        data-testid={`${testIdOf({ def, testId })}-scrub`}
        aria-hidden
        title={disabled ? undefined : `Drag to change ${def.label.toLowerCase()} (Shift ×10, Alt ×0.1)`}
        {...handlers}
        className={`${SCRUB_HANDLE_CLASS} text-muted`}
      >
        <svg viewBox="0 0 10 10" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M1 5h8M3 3 1 5l2 2M7 3l2 2-2 2" />
        </svg>
      </span>
      <input
        data-testid={testIdOf({ def, testId })}
        aria-label={def.label}
        aria-invalid={invalid || undefined}
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        value={draft ?? shown}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => {
          setDraft(null)
          onCommitGesture()
        }}
        className={FIELD_INPUT_CLASS}
      />
    </div>
  )
}

/**
 * Color: a swatch that opens the native picker (live while picking, commits when it closes) and a
 * hex input. A hex that is not `#rrggbb` marks the field invalid and is never applied or committed.
 */
function ColorControl({ testId, def, value, onChange, onCommitGesture, onCancelGesture, disabled = false }: ParamFieldProps) {
  const latest = useLatest({ onCommitGesture })
  const [draft, setDraft] = useState<string | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const hex = (typeof value === 'string' && COLOR_PATTERN.test(value) ? value : String(def.default)).toLowerCase()
  const invalid = draft !== null && !COLOR_PATTERN.test(draft.trim())

  // React's onChange fires on `input` (every pick); the native `change` fires once the picker closes.
  useEffect(() => {
    const el = picker.current
    if (!el) return
    const onNativeChange = () => latest.current.onCommitGesture()
    el.addEventListener('change', onNativeChange)
    return () => el.removeEventListener('change', onNativeChange)
  }, [latest])

  const onType = (text: string) => {
    setDraft(text)
    const t = text.trim()
    if (COLOR_PATTERN.test(t)) onChange(t.toLowerCase())
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (invalid) return
      setDraft(null)
      onCommitGesture()
      e.currentTarget.select()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setDraft(null)
      onCancelGesture?.()
    }
  }

  return (
    <div data-invalid={invalid || undefined} className={`relative ${FIELD_CLASS}`}>
      <button
        type="button"
        data-testid={`${testIdOf({ def, testId })}-swatch`}
        aria-label={`Pick ${def.label.toLowerCase()}`}
        disabled={disabled}
        onClick={() => picker.current?.click()}
        style={{ backgroundColor: hex }}
        className="mx-1 size-3.5 shrink-0 rounded-xs ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      <input
        ref={picker}
        type="color"
        data-testid={`${testIdOf({ def, testId })}-picker`}
        tabIndex={-1}
        aria-hidden
        disabled={disabled}
        value={hex}
        onChange={(e) => onChange(e.target.value.toLowerCase())}
        className="sr-only"
      />
      <input
        data-testid={testIdOf({ def, testId })}
        aria-label={def.label}
        aria-invalid={invalid || undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        value={draft ?? hex}
        onChange={(e) => onType(e.target.value)}
        onKeyDown={onKeyDown}
        onFocus={(e) => e.currentTarget.select()}
        onBlur={() => {
          setDraft(null)
          if (invalid) onCancelGesture?.()
          else onCommitGesture()
        }}
        className={`${FIELD_INPUT_CLASS} font-mono text-[11px]`}
      />
    </div>
  )
}

function BooleanControl({ testId, def, value, onChange, onCommitGesture, disabled = false }: ParamFieldProps) {
  return (
    <Switch.Root
      data-testid={testIdOf({ def, testId })}
      aria-label={def.label}
      checked={value === true}
      disabled={disabled}
      onCheckedChange={(checked) => {
        onChange(checked)
        onCommitGesture()
      }}
      className="relative flex h-4 w-7 shrink-0 items-center rounded-full bg-border p-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent data-[checked]:bg-accent data-[disabled]:opacity-40"
    >
      <Switch.Thumb className="size-3 rounded-full bg-foreground transition-transform data-[checked]:translate-x-3" />
    </Switch.Root>
  )
}

const CUSTOM_TEXTURE = 'custom'

/** Texture: a built-in from the select, or "Custom path…" with a path relative to the object file. */
function TextureControl({ testId, def, value, onChange, onCommitGesture, disabled = false }: ParamFieldProps) {
  const text = typeof value === 'string' ? value : String(def.default)
  const builtin = BUILTIN_TEXTURES.some((t) => t.ref === text)
  const [customOpen, setCustomOpen] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const pathInput = useRef<HTMLInputElement>(null)
  const custom = !builtin || customOpen

  useEffect(() => {
    if (customOpen && builtin) pathInput.current?.focus()
  }, [customOpen, builtin])

  const commitPath = () => {
    if (draft === null) return
    const t = draft.trim()
    setDraft(null)
    if (t === '') {
      if (builtin) setCustomOpen(false)
      return
    }
    if (t !== text) {
      onChange(t)
      onCommitGesture()
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <select
        data-testid={testIdOf({ def, testId })}
        aria-label={def.label}
        disabled={disabled}
        value={custom ? CUSTOM_TEXTURE : text}
        onChange={(e) => {
          const v = e.target.value
          if (v === CUSTOM_TEXTURE) {
            setCustomOpen(true)
            return
          }
          setCustomOpen(false)
          setDraft(null)
          onChange(v)
          onCommitGesture()
        }}
        className="h-6 w-full min-w-0 rounded-sm border border-transparent bg-panel-raised px-1 text-foreground outline-none hover:border-border focus-visible:border-accent disabled:opacity-40"
      >
        {BUILTIN_TEXTURES.map((t) => (
          <option key={t.ref} value={t.ref}>
            {t.label}
          </option>
        ))}
        <option value={CUSTOM_TEXTURE}>Custom path…</option>
      </select>
      {custom && (
        <div className={FIELD_CLASS}>
          <input
            ref={pathInput}
            data-testid={`${testIdOf({ def, testId })}-path`}
            aria-label={`${def.label} path`}
            placeholder="./texture.png"
            autoComplete="off"
            spellCheck={false}
            disabled={disabled}
            value={draft ?? (builtin ? '' : text)}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitPath()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setDraft(null)
                if (builtin) setCustomOpen(false)
              }
            }}
            onBlur={commitPath}
            className={`${FIELD_INPUT_CLASS} pl-1.5 font-mono text-[11px]`}
          />
        </div>
      )}
    </div>
  )
}
