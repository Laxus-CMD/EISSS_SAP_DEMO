import {
  Ban,
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  Inbox,
  LoaderCircle,
  LockKeyhole,
  type LucideIcon,
} from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cx } from '@/shared/lib/format';

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cx('rounded-2xl border border-line bg-surface', className)}>{children}</section>;
}

export function CardHeader({
  title,
  subtitle,
  icon: Icon,
  actions,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {subtitle && <p className="text-xs text-faint">{subtitle}</p>}
      </div>
      {actions}
      {Icon && <Icon className="size-5 text-faint" aria-hidden />}
    </header>
  );
}

/** Label / value / fill bar. The label always carries the meaning, never the colour alone. */
export function Meter({
  percent,
  fill,
  label,
  size = 'md',
  marker,
}: {
  percent: number;
  fill: string;
  label: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  marker?: number;
}) {
  const value = Math.min(100, Math.max(0, percent));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      title={`${label}: ${Math.round(value)}%`}
      className={cx(
        'relative w-full rounded-full bg-track',
        size === 'sm' && 'h-1.5',
        size === 'md' && 'h-2',
        size === 'lg' && 'h-2.5',
        size === 'xl' && 'h-3',
      )}
    >
      <div className={cx('h-full rounded-full', fill)} style={{ width: `${value}%` }} />
      {marker !== undefined && (
        <span
          className="absolute inset-y-0 w-0.5 rounded-full bg-slate-500 dark:bg-slate-400"
          style={{ left: `${marker}%` }}
          aria-hidden
        />
      )}
    </div>
  );
}

type Tone = 'emerald' | 'amber' | 'rose' | 'sky' | 'violet' | 'slate' | 'blue';

const TONE: Record<Tone, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  amber: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  sky: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  violet: 'bg-violet-50 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  blue: 'bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function Pill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export type BadgeStatus =
  | 'synced'
  | 'pending'
  | 'payroll-lock'
  | 'in-flight'
  | 'failed'
  | 'active'
  | 'not-sent'
  | 'staged'
  | 'blocked';

const STATUS: Record<BadgeStatus, { tone: Tone; icon: LucideIcon; label: string }> = {
  synced: { tone: 'emerald', icon: CircleCheck, label: 'Synced' },
  pending: { tone: 'amber', icon: Clock, label: 'Pending' },
  'payroll-lock': { tone: 'amber', icon: LockKeyhole, label: 'Pending (Payroll Lock Window)' },
  'in-flight': { tone: 'amber', icon: LoaderCircle, label: 'Posting' },
  failed: { tone: 'rose', icon: CircleX, label: 'Failed' },
  active: { tone: 'amber', icon: Clock, label: 'Active Punch' },
  'not-sent': { tone: 'slate', icon: CircleDashed, label: 'Not sent' },
  staged: { tone: 'blue', icon: CircleDashed, label: 'Ready' },
  blocked: { tone: 'rose', icon: Ban, label: 'Needs attention' },
};

export function StatusBadge({ status, label }: { status: BadgeStatus; label?: string }) {
  const { tone, icon: Icon, label: fallback } = STATUS[status];
  return (
    <Pill tone={tone}>
      <Icon className={cx('size-3', status === 'in-flight' && 'animate-spin')} aria-hidden />
      {label ?? fallback}
    </Pill>
  );
}

export function Button({
  variant = 'secondary',
  busy = false,
  icon: Icon,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
  busy?: boolean;
  icon?: LucideIcon;
}) {
  return (
    <button
      type="button"
      disabled={disabled || busy}
      aria-busy={busy}
      className={cx(
        'inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-indigo-600 text-white hover:bg-indigo-500',
        variant === 'secondary' && 'border border-line bg-surface text-ink hover:bg-raised dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700',
        variant === 'ghost' && 'text-link hover:bg-raised',
        className,
      )}
      {...rest}
    >
      {busy ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden /> : Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </button>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-xs text-muted"
    >
      <span
        className={cx(
          'relative h-4.5 w-8 rounded-full transition-colors',
          checked ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700',
        )}
      >
        <span
          className={cx(
            'absolute top-0.5 left-0.5 size-3.5 rounded-full bg-white transition-transform',
            checked && 'translate-x-3.5',
          )}
        />
      </span>
      {label}
    </button>
  );
}

export interface TabItem<K extends string> {
  key: K;
  label: string;
  count?: number;
}

export function Tabs<K extends string>({
  items,
  value,
  onChange,
  label,
}: {
  items: TabItem<K>[];
  value: K;
  onChange: (key: K) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1">
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={item.key === value}
          onClick={() => onChange(item.key)}
          className={cx(
            'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors',
            item.key === value ? 'bg-nav-active text-nav-active-ink' : 'text-muted hover:bg-raised hover:text-ink',
          )}
        >
          {item.label}
          {item.count !== undefined && <span className="tabular-nums opacity-70">{item.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, hint, icon: Icon = Inbox }: { title: string; hint: string; icon?: LucideIcon }) {
  return (
    <div className="flex flex-col items-center gap-1 px-6 py-12 text-center">
      <Icon className="mb-1 size-6 text-faint" aria-hidden />
      <p className="text-sm font-semibold text-ink">{title}</p>
      <p className="max-w-sm text-xs text-muted">{hint}</p>
    </div>
  );
}

export interface Column<T> {
  key: string;
  header: string;
  align?: 'left' | 'right';
  render: (row: T) => ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  empty,
  onRowClick,
  caption,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  empty: ReactNode;
  onRowClick?: (row: T) => void;
  caption: string;
}) {
  if (rows.length === 0) return <>{empty}</>;
  return (
    <div className="scroll-slim relative overflow-x-auto">
      <table className="w-full text-left text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-y border-line bg-inset text-faint">
            {columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cx('px-4 py-2.5 font-semibold whitespace-nowrap', column.align === 'right' && 'text-right')}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick && (() => onRowClick(row))}
              className={cx('text-body', onRowClick && 'cursor-pointer hover:bg-inset')}
            >
              {columns.map((column) => (
                <td
                  key={column.key}
                  className={cx('px-4 py-2.5 align-middle', column.align === 'right' && 'text-right tabular-nums')}
                >
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const fieldClass =
  'h-8 rounded-lg border border-line bg-surface px-2.5 text-xs text-ink placeholder:text-faint dark:border-slate-700 dark:bg-slate-800';
