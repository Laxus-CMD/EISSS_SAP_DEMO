import { BookOpen, FileText, HandCoins, Receipt, RotateCcw, Webhook, type LucideIcon } from 'lucide-react';
import { FINANCIAL_LABEL, quickbooksService, stagingStatus } from '@/services/quickbooksService';
import { useHub } from '@/services/store';
import { isValid, validateStaged } from '@/services/validation';
import { toast } from '@/shared/components/toast';
import { Button, Card, CardHeader, DataTable, EmptyState, Meter, StatusBadge, type Column } from '@/shared/components/ui';
import { useNow, useServiceAction } from '@/shared/hooks';
import { formatPeso, formatPesoCompact } from '@/shared/lib/format';
import { formatRelative } from '@/shared/lib/time';
import type { FinancialObject, IntegrationTransaction } from '@/types/erp';

const STREAMS: { object: FinancialObject; title: string; icon: LucideIcon }[] = [
  { object: 'invoice', title: 'Invoices (AR)', icon: FileText },
  { object: 'bill', title: 'Vendor Bills (AP)', icon: Receipt },
  { object: 'payment', title: 'Payments', icon: HandCoins },
  { object: 'journal', title: 'Journal Entries', icon: BookOpen },
];

export function SyncDashboard() {
  const now = useNow(5000).getTime();
  const staged = useHub((s) => s.staged);
  const transactions = useHub((s) => s.transactions);
  const state = useHub((s) => s);

  const receive = useServiceAction(async () => {
    const event = await quickbooksService.receiveWebhook();
    return `${FINANCIAL_LABEL[event.object]} ${event.docNumber} received and staged.`;
  });
  const redeliver = useServiceAction(async () => {
    const result = await quickbooksService.redeliverLatest();
    if (result.accepted) return `${result.docNumber} accepted.`;
    toast(`${result.docNumber} was redelivered and ignored. Its idempotency key is already known.`, 'info');
  });
  const postAll = useServiceAction(async (ids: string[]) => {
    const result = await quickbooksService.postMany(ids);
    if (result.failed > 0) toast(`${result.failed} failed. See the DLQ inspector.`, 'error');
    if (result.synced > 0) return `${result.synced} posted to SAP FI/CO.`;
  });

  const ready = staged.filter((tx) => stagingStatus(tx.id, transactions) === 'staged' && isValid(validateStaged(tx, state)));
  const recent = transactions.filter((tx) => tx.source === 'quickbooks').toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8);

  const columns: Column<IntegrationTransaction>[] = [
    { key: 'summary', header: 'Transaction', render: (tx) => <span className="font-medium text-ink">{tx.summary}</span> },
    { key: 'doc', header: 'SAP document', render: (tx) => <span className="font-mono">{tx.sapDocument ?? '–'}</span> },
    { key: 'when', header: 'Updated', render: (tx) => formatRelative(tx.updatedAt, now) },
    { key: 'status', header: 'Status', render: (tx) => <StatusBadge status={tx.pendingReason ?? tx.status} /> },
  ];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {STREAMS.map(({ object, title, icon: Icon }) => {
          const items = staged.filter((tx) => tx.object === object);
          const statuses = items.map((tx) => stagingStatus(tx.id, transactions));
          const count = (status: string) => statuses.filter((item) => item === status).length;
          const synced = count('synced');
          const failed = count('failed');
          const waiting = items.length - synced - failed;
          const value = items.reduce((total, tx) => total + tx.totalAmount, 0);
          const last = transactions
            .filter((tx) => tx.object === object && tx.status === 'synced')
            .map((tx) => tx.updatedAt)
            .sort()
            .at(-1);
          const percent = items.length ? (synced / items.length) * 100 : 0;
          return (
            <Card key={object} className="relative p-4.5">
              <p className="text-[11px] font-medium tracking-wider text-muted uppercase">{title}</p>
              <Icon className="absolute top-4.5 right-4.5 size-5 text-faint" aria-hidden />
              <p className="mt-1 text-xl font-bold text-ink">
                {formatPesoCompact(value)} <span className="text-xs font-normal text-muted">{items.length} received</span>
              </p>
              <div className="mt-3">
                <Meter percent={percent} fill="bg-emerald-500" label={`${title} synced`} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <StatusBadge status="synced" label={`${synced} synced`} />
                <StatusBadge status="pending" label={`${waiting} pending`} />
                <StatusBadge status="failed" label={`${failed} failed`} />
              </div>
              <p className="mt-3 text-[11px] text-muted">{last ? `Last posted ${formatRelative(last, now)}` : 'Nothing posted yet'}</p>
            </Card>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <div className="p-5 pb-4">
          <CardHeader
            title="Recent activity"
            subtitle="QuickBooks to SAP FI/CO, newest first"
            actions={
              <div className="flex flex-wrap gap-2">
                <Button icon={Webhook} busy={receive.pending} onClick={() => receive.run()}>
                  Receive sample webhook
                </Button>
                <Button icon={RotateCcw} busy={redeliver.pending} onClick={() => redeliver.run()}>
                  Redeliver last webhook
                </Button>
                <Button
                  variant="primary"
                  busy={postAll.pending}
                  disabled={ready.length === 0}
                  onClick={() => postAll.run(ready.map((tx) => tx.id))}
                >
                  Post {ready.length} ready to SAP
                </Button>
              </div>
            }
          />
          {ready.length > 0 && (
            <p className="mt-2 text-xs text-muted">
              Ready to post: {formatPeso(ready.reduce((total, tx) => total + tx.totalAmount, 0))} across {ready.length}{' '}
              {ready.length === 1 ? 'document' : 'documents'}. All validation checks pass.
            </p>
          )}
        </div>
        <DataTable
          caption="Recent QuickBooks activity"
          columns={columns}
          rows={recent}
          rowKey={(tx) => tx.id}
          empty={<EmptyState title="No activity yet" hint="Receive a sample webhook to begin." />}
        />
      </Card>
    </div>
  );
}
