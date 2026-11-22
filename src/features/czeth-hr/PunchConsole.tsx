import { Coffee, LogIn, LogOut, Undo2, type LucideIcon } from 'lucide-react';
import { startTransition, useOptimistic } from 'react';
import { allowedPunches, currentTimeRecord, czethService, PUNCHES, ptRowStatus, workedMs } from '@/services/czethService';
import { errorMessage, useHub } from '@/services/store';
import { toast } from '@/shared/components/toast';
import { Card, StatusBadge } from '@/shared/components/ui';
import { useNow } from '@/shared/hooks';
import { cx } from '@/shared/lib/format';
import { formatClock, formatDuration, formatLongDate, formatPunch } from '@/shared/lib/time';
import type { Employee, IsoTimestamp, PunchKind, TimeRecord } from '@/types/erp';

const ICONS: Record<PunchKind, LucideIcon> = {
  'punch-in': LogIn,
  'break-out': Coffee,
  'break-in': Undo2,
  'punch-out': LogOut,
};

interface OptimisticPunch {
  kind: PunchKind;
  at: IsoTimestamp;
}

/** Idempotent: React replays this over the saved record until the transition ends. */
function applyPunch(record: TimeRecord, punch: OptimisticPunch): TimeRecord {
  const field = PUNCHES.find((item) => item.kind === punch.kind)?.field;
  return field && record[field] === null ? { ...record, [field]: punch.at } : record;
}

export function PunchConsole({ employee }: { employee: Employee }) {
  const now = useNow();
  const timeRecords = useHub((s) => s.timeRecords);
  const transactions = useHub((s) => s.transactions);
  const connections = useHub((s) => s.connections);

  const saved = currentTimeRecord(timeRecords, employee.employeeId, now);
  const [record, addPunch] = useOptimistic(saved, applyPunch);
  const saving = PUNCHES.some((punch) => record[punch.field] !== saved[punch.field]);
  const allowed = allowedPunches(record);
  const openShift = record.timeIn !== null && record.timeOut === null;
  const status = ptRowStatus(record, transactions, openShift);
  const offline = connections.some((c) => c.id === 'czeth' && c.simulatedOutage);

  function punch(kind: PunchKind, label: string) {
    const at = new Date().toISOString();
    startTransition(async () => {
      addPunch({ kind, at });
      try {
        await czethService.punch(employee.employeeId, kind, at);
        toast(`${label} recorded at ${formatPunch(at)}.`);
      } catch (error) {
        toast(errorMessage(error), 'error');
      }
    });
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">Live Attendance</h2>
          <p className="text-xs text-faint">{formatLongDate(now)}, Manila time</p>
        </div>
        {record.timeIn ? (
          <StatusBadge status={status === 'not-sent' ? 'pending' : status} />
        ) : (
          <StatusBadge status="not-sent" label="Not punched in" />
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <time dateTime={now.toISOString()} className="text-5xl font-bold tracking-tight text-ink tabular-nums">
          {formatClock(now)}
        </time>
        <p className="text-right text-xs text-muted">
          Worked today
          <span className="block text-lg font-bold text-ink tabular-nums">{formatDuration(workedMs(record, now.getTime()))}</span>
        </p>
      </div>

      {offline && (
        <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
          The Czeth connector is offline. Punches will not be recorded until it is back.
        </p>
      )}

      <div className="mt-5 grid grid-cols-2 gap-3 2xl:grid-cols-4">
        {PUNCHES.map((item) => {
          const Icon = ICONS[item.kind];
          const value = record[item.field];
          const enabled = allowed.includes(item.kind) && !saving;
          const primary = enabled && allowed[0] === item.kind;
          return (
            <button
              key={item.kind}
              type="button"
              disabled={!enabled}
              onClick={() => punch(item.kind, item.label)}
              className={cx(
                'flex flex-col items-start gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed',
                primary && 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-emerald-700 dark:hover:bg-emerald-600',
                enabled && !primary && 'border-line bg-inset text-ink hover:bg-raised dark:border-slate-700',
                !enabled && 'border-line bg-inset text-muted',
              )}
            >
              <span className="flex w-full items-center justify-between text-xs font-semibold">
                {item.label}
                <Icon className="size-4" aria-hidden />
              </span>
              <span className={cx('text-xl font-bold tabular-nums', value && !primary && 'text-ink')}>{formatPunch(value)}</span>
              <span className="w-full truncate font-mono text-[10px] opacity-80" title={value ?? undefined}>
                {value ?? `SAP event ${item.sapEvent}`}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-faint" aria-live="polite">
        {saving
          ? 'Saving to Czeth…'
          : record.timeOut
            ? 'Shift complete. Each punch posts to SAP PT as its own time event.'
            : 'Each punch is stored as a UTC timestamp and posted to SAP PT.'}
      </p>
    </Card>
  );
}
