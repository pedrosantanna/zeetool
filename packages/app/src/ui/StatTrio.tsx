import { cx } from './theme'

export interface Stat {
  value: number | string
  label: string
}

export interface StatTrioProps {
  stats: readonly Stat[]
  /** Number locale (default: the browser's). */
  locale?: string
  className?: string
}

/** Big tabular numbers with small muted labels, side by side ("35.728 triangles"). */
export function StatTrio({ stats, locale, className }: StatTrioProps) {
  const fmt = new Intl.NumberFormat(locale)
  return (
    <dl className={cx('m-0 grid gap-3', className)} style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
      {stats.map((s) => (
        <div key={s.label} className="flex min-w-0 flex-col-reverse gap-0.5">
          <dt className="truncate text-label text-fg-muted">{s.label}</dt>
          <dd className="m-0 truncate text-heading font-semibold tracking-tight text-fg zee-numeric">{typeof s.value === 'number' ? fmt.format(s.value) : s.value}</dd>
        </div>
      ))}
    </dl>
  )
}
