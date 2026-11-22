import { ChevronDown, Eye, EyeOff, Link2, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { czethService } from '@/services/czethService';
import { Button, Card, fieldClass, Pill } from '@/shared/components/ui';
import { useServiceAction } from '@/shared/hooks';
import { cx } from '@/shared/lib/format';
import { initials, maskId, sanitizeName } from '@/shared/lib/names';
import { formatDate } from '@/shared/lib/time';
import type { Employee, GovernmentInfo } from '@/types/erp';

const GOVERNMENT_FIELDS: { key: keyof GovernmentInfo; label: string }[] = [
  { key: 'sss', label: 'SSS' },
  { key: 'philHealth', label: 'PhilHealth' },
  { key: 'pagIbig', label: 'Pag-IBIG' },
  { key: 'tin', label: 'TIN' },
];

function GovernmentRow({ label, value }: { label: string; value: string }) {
  const [revealed, setRevealed] = useState(false);
  const Icon = revealed ? EyeOff : Eye;
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="flex items-center gap-2">
        <span className="font-mono text-xs text-ink">{revealed ? value : maskId(value)}</span>
        <button
          type="button"
          aria-pressed={revealed}
          aria-label={`${revealed ? 'Hide' : 'Reveal'} ${label} number`}
          onClick={() => setRevealed(!revealed)}
          className="rounded-md p-1 text-muted hover:bg-raised hover:text-ink"
        >
          <Icon className="size-3.5" aria-hidden />
        </button>
      </dd>
    </div>
  );
}

function LinkPersonnelNumber({ employeeId }: { employeeId: string }) {
  const [value, setValue] = useState('');
  const link = useServiceAction(
    async () => {
      await czethService.linkPersonnelNumber(employeeId, value);
      return `Linked to SAP personnel number ${value.trim()}. Failed time events can now be retried.`;
    },
    { toastErrors: false },
  );
  const errorId = `pernr-error-${employeeId}`;
  return (
    <form
      className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/30 dark:bg-amber-500/10"
      onSubmit={(event) => {
        event.preventDefault();
        link.run();
      }}
    >
      <label htmlFor={`pernr-${employeeId}`} className="text-xs font-semibold text-ink">
        Not linked to SAP HCM
      </label>
      <p className="mb-2 text-xs text-muted">Time events fail until a personnel number is assigned.</p>
      <div className="flex gap-2">
        <input
          id={`pernr-${employeeId}`}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="00026024"
          inputMode="numeric"
          aria-invalid={link.error !== null}
          aria-describedby={link.error ? errorId : undefined}
          className={cx(fieldClass, 'min-w-0 flex-1 font-mono')}
        />
        <Button type="submit" variant="primary" icon={Link2} busy={link.pending}>
          Link
        </Button>
      </div>
      {link.error && (
        <p id={errorId} className="mt-1.5 text-xs text-rose-700 dark:text-rose-300">
          {link.error}
        </p>
      )}
    </form>
  );
}

export function ProfileCard({ employee }: { employee: Employee }) {
  const [open, setOpen] = useState(false);
  const fullName = sanitizeName(employee.rawFirstName, employee.rawMiddleName, employee.rawLastName);
  const rawName = [employee.rawFirstName, employee.rawMiddleName, employee.rawLastName].join(' ');
  const details: [string, string][] = [
    ['Email', employee.email],
    ['Birthdate', formatDate(employee.birthdate)],
    ['Gender', employee.gender],
    ['Marital status', employee.maritalStatus],
    ['Department', `${employee.department} (${employee.costCenter})`],
    ['SAP personnel no.', employee.sapPersonnelNumber ?? 'Not linked'],
  ];

  return (
    <Card className="p-5">
      <div className="flex items-start gap-4">
        <span
          className="grid size-12 shrink-0 place-items-center rounded-full bg-indigo-600 text-sm font-bold text-white"
          aria-hidden
        >
          {initials(fullName)}
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-ink">{fullName}</h2>
          <p className="text-xs text-muted">{employee.position}</p>
          <Pill tone="sky" className="mt-1.5 font-mono">
            {employee.employeeId}
          </Pill>
        </div>
      </div>

      <dl className="mt-4 divide-y divide-line">
        {details.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-2 text-xs">
            <dt className="text-muted">{label}</dt>
            <dd className="min-w-0 text-right font-medium break-words text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <p className="mt-1 text-[11px] text-faint">
        Name as exported by Czeth: <span className="font-mono">{rawName}</span>
      </p>

      {!employee.sapPersonnelNumber && <LinkPersonnelNumber employeeId={employee.employeeId} />}

      <div className="mt-4 rounded-xl border border-line">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="government-info"
          onClick={() => setOpen(!open)}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-ink hover:bg-inset"
        >
          <ShieldCheck className="size-4 text-muted" aria-hidden />
          <span className="flex-1 text-left">Government Information</span>
          <ChevronDown className={cx('size-4 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
        </button>
        {/* Unmounted when closed, so reopening always starts masked. */}
        {open && (
          <dl id="government-info" className="divide-y divide-line border-t border-line px-3">
            {GOVERNMENT_FIELDS.map((field) => (
              <GovernmentRow key={field.key} label={field.label} value={employee.government[field.key]} />
            ))}
          </dl>
        )}
      </div>
    </Card>
  );
}
