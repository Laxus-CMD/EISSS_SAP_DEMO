import { Search } from 'lucide-react';
import { useState } from 'react';
import { useHub } from '@/services/store';
import { Card, DataTable, EmptyState, fieldClass, Pill, type Column } from '@/shared/components/ui';
import { cx } from '@/shared/lib/format';
import { getRegister } from './registers';

type PillTone = 'emerald' | 'amber' | 'rose' | 'blue' | 'slate';
const TONE: Record<string, PillTone> = {
  Completed: 'emerald',
  Approved: 'emerald',
  Active: 'emerald',
  Linked: 'emerald',
  'Under budget': 'emerald',
  'For Approval': 'amber',
  'In Progress': 'blue',
  Overdue: 'rose',
  Rejected: 'rose',
  Cancelled: 'rose',
  Blocked: 'rose',
  'Not linked': 'rose',
};

export function RegisterPage({ route }: { route: string }) {
  const state = useHub((s) => s);
  const [query, setQuery] = useState('');
  const register = getRegister(route, state);

  if (!register) {
    return (
      <Card>
        <EmptyState title="Page not found" hint="That address does not match a page. Choose one from the menu." />
      </Card>
    );
  }

  const needle = query.trim().toLowerCase();
  const rows = register.rows.filter((row) => !needle || row.some((value) => value.toLowerCase().includes(needle)));
  const columns: Column<string[]>[] = register.columns.map((header, index) => ({
    key: header,
    header,
    render: (row) => {
      const value = row[index] ?? '';
      if (index === register.statusColumn) return <Pill tone={TONE[value] ?? 'slate'}>{value}</Pill>;
      return <span className={cx(index === 0 && 'font-medium text-ink')}>{value}</span>;
    },
  }));

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-4">
        <p className="text-xs text-muted">{register.description}. Read-only sample data.</p>
        <span className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
          <input
            type="search"
            aria-label="Search this list"
            placeholder="Search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={cx(fieldClass, 'w-56 pl-8')}
          />
        </span>
      </div>
      <DataTable
        caption={register.description}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.join('|')}
        empty={<EmptyState title="No matches" hint="Try a different search." />}
      />
    </Card>
  );
}
