import { Braces, RefreshCw, Search } from 'lucide-react';
import { useState } from 'react';
import { integrationService } from '@/services/integrationService';
import { useHub } from '@/services/store';
import { toast } from '@/shared/components/toast';
import { Button, Card, CardHeader, DataTable, EmptyState, fieldClass, Pill, StatusBadge, Tabs, type Column } from '@/shared/components/ui';
import { useNow, useServiceAction } from '@/shared/hooks';
import { cx } from '@/shared/lib/format';
import { formatRelative } from '@/shared/lib/time';
import type { IntegrationTransaction, SourceSystem, SyncStatus } from '@/types/erp';
import { TransactionInspector, useRetry } from './TransactionInspector';

const PAGE = 25;

function RetryButton({ tx }: { tx: IntegrationTransaction }) {
  const retry = useRetry();
  if (tx.status === 'synced') return null;
  return (
    <Button icon={RefreshCw} busy={retry.pending || tx.pendingReason === 'in-flight'} onClick={() => retry.run(tx)}>
      Retry Sync
    </Button>
  );
}

export function QueueInspector() {
  const now = useNow(5000).getTime();
  const transactions = useHub((s) => s.transactions);
  const [status, setStatus] = useState<'all' | SyncStatus>('all');
  const [source, setSource] = useState<'all' | SourceSystem>('all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [inspecting, setInspecting] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();
  const scoped = transactions.filter(
    (tx) =>
      (source === 'all' || tx.source === source) &&
      (!needle || [tx.summary, tx.idempotencyKey, tx.sapDocument ?? ''].some((text) => text.toLowerCase().includes(needle))),
  );
  const count = (value: SyncStatus) => scoped.filter((tx) => tx.status === value).length;
  const rows = scoped
    .filter((tx) => status === 'all' || tx.status === status)
    .toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const failed = scoped.filter((tx) => tx.status === 'failed');

  const retryAll = useServiceAction(async (ids: string[]) => {
    const result = await integrationService.retryMany(ids);
    if (result.failed > 0) toast(`${result.failed} still failing. Inspect them for the cause.`, 'error');
    if (result.pending > 0) toast(`${result.pending} held by the payroll lock window.`, 'info');
    if (result.synced > 0) return `${result.synced} synced.`;
  });

  const columns: Column<IntegrationTransaction>[] = [
    {
      key: 'summary',
      header: 'Transaction',
      render: (tx) => (
        <>
          <span className="font-medium text-ink">{tx.summary}</span>
          <span className="block max-w-80 truncate font-mono text-[11px] text-faint" title={tx.idempotencyKey}>
            {tx.idempotencyKey}
          </span>
        </>
      ),
    },
    {
      key: 'source',
      header: 'Source',
      render: (tx) => <Pill tone={tx.source === 'quickbooks' ? 'sky' : 'violet'}>{tx.source === 'quickbooks' ? 'QuickBooks' : 'Czeth'}</Pill>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (tx) => {
        const last = tx.attempts.at(-1);
        return (
          <>
            <StatusBadge status={tx.pendingReason ?? tx.status} />
            {tx.status === 'failed' && last && <span className="mt-1 block font-mono text-[11px] text-rose-700 dark:text-rose-300">{last.code}</span>}
          </>
        );
      },
    },
    { key: 'doc', header: 'SAP document', render: (tx) => <span className="font-mono">{tx.sapDocument ?? '–'}</span> },
    { key: 'tries', header: 'Attempts', align: 'right', render: (tx) => tx.attempts.length },
    { key: 'updated', header: 'Updated', render: (tx) => <span className="whitespace-nowrap">{formatRelative(tx.updatedAt, now)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (tx) => (
        <span className="flex justify-end gap-2">
          <RetryButton tx={tx} />
          <Button icon={Braces} aria-label={`Inspect payload for ${tx.summary}`} onClick={() => setInspecting(tx.id)}>
            Inspect
          </Button>
        </span>
      ),
    },
  ];

  return (
    <Card className="overflow-hidden">
      <div className="space-y-3 p-5 pb-4">
        <CardHeader
          title="Idempotency log and dead-letter queue"
          subtitle="A retry reuses the original key, so SAP never books the same event twice."
          actions={
            <Button
              variant="primary"
              icon={RefreshCw}
              busy={retryAll.pending}
              disabled={failed.length === 0}
              onClick={() => retryAll.run(failed.map((tx) => tx.id))}
            >
              Retry {failed.length} failed
            </Button>
          }
        />
        <div className="flex flex-wrap items-center gap-2">
          <Tabs
            label="Filter by status"
            value={status}
            onChange={(next) => {
              setStatus(next);
              setLimit(PAGE);
            }}
            items={[
              { key: 'all', label: 'All', count: scoped.length },
              { key: 'synced', label: 'Synced', count: count('synced') },
              { key: 'pending', label: 'Pending (Payroll Lock Window)', count: count('pending') },
              { key: 'failed', label: 'Failed', count: count('failed') },
            ]}
          />
          <div className="ml-auto flex flex-wrap gap-2">
            <select
              aria-label="Filter by source"
              value={source}
              onChange={(event) => setSource(event.target.value as typeof source)}
              className={fieldClass}
            >
              <option value="all">All sources</option>
              <option value="quickbooks">QuickBooks</option>
              <option value="czeth">Czeth</option>
            </select>
            <span className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-faint" aria-hidden />
              <input
                type="search"
                aria-label="Search the log"
                placeholder="Document, key or employee"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className={cx(fieldClass, 'w-56 pl-8')}
              />
            </span>
          </div>
        </div>
      </div>
      <DataTable
        caption="Integration transactions"
        columns={columns}
        rows={rows.slice(0, limit)}
        rowKey={(tx) => tx.id}
        empty={<EmptyState title="No transactions match" hint="Change the filters or clear the search." />}
      />
      {rows.length > limit && (
        <div className="border-t border-line p-3 text-center">
          <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
            Show {Math.min(PAGE, rows.length - limit)} more of {rows.length}
          </Button>
        </div>
      )}
      <TransactionInspector transactionId={inspecting} onClose={() => setInspecting(null)} />
    </Card>
  );
}
