import { ChevronDown, CircleCheck, CircleX, Send, UserPlus } from 'lucide-react';
import { Fragment, useState } from 'react';
import { FINANCIAL_LABEL, idempotencyKeyFor, quickbooksService, stagingStatus, type StagingStatus } from '@/services/quickbooksService';
import { sapService } from '@/services/sapService';
import { useHub } from '@/services/store';
import { isValid, validateStaged } from '@/services/validation';
import { toast } from '@/shared/components/toast';
import { Button, Card, CardHeader, EmptyState, StatusBadge, Tabs, type BadgeStatus } from '@/shared/components/ui';
import { useNow, useServiceAction } from '@/shared/hooks';
import { cx, formatPeso } from '@/shared/lib/format';
import { formatDate, formatRelative } from '@/shared/lib/time';
import type { StagedTransaction, ValidationCheck } from '@/types/erp';

type Filter = 'open' | 'attention' | 'posted' | 'all';

interface Row {
  tx: StagedTransaction;
  status: StagingStatus;
  checks: ValidationCheck[];
  valid: boolean;
}

const badgeFor = (row: Row): BadgeStatus =>
  row.status === 'staged' ? (row.valid ? 'staged' : 'blocked') : row.status === 'pending' ? 'in-flight' : row.status;

const needsAttention = (row: Row) => row.status === 'failed' || (row.status === 'staged' && !row.valid);

function RowDetail({ row }: { row: Row }) {
  const { tx, checks } = row;
  const partnerMissing = checks.some((c) => c.id === 'partner' && !c.passed && c.detail.includes('does not exist'));
  const create = useServiceAction(async () => {
    if (!tx.partnerRole || !tx.partnerQboId || !tx.partnerName) return;
    const partner = await sapService.createBusinessPartner({
      name: tx.partnerName,
      role: tx.partnerRole,
      quickbooksId: tx.partnerQboId,
    });
    return `${partner.name} created in SAP as ${partner.code}.`;
  });

  return (
    <div className="grid gap-5 bg-inset px-4 py-4 lg:grid-cols-2">
      <div>
        <h3 className="mb-2 text-xs font-semibold text-ink">Validation checks</h3>
        <ul className="space-y-2">
          {checks.map((check) => {
            const Icon = check.passed ? CircleCheck : CircleX;
            return (
              <li key={check.id} className="flex items-start gap-2 text-xs">
                <Icon
                  className={cx('mt-px size-4 shrink-0', check.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}
                  aria-label={check.passed ? 'Passed' : 'Failed'}
                />
                <span>
                  <span className="font-medium text-ink">{check.label}.</span> <span className="text-muted">{check.detail}</span>
                </span>
              </li>
            );
          })}
        </ul>
        {partnerMissing && (
          <Button className="mt-3" icon={UserPlus} busy={create.pending} onClick={() => create.run()}>
            Create {tx.partnerRole} in SAP
          </Button>
        )}
        {checks.some((c) => (c.id === 'accounts' || c.id === 'tax' || c.id === 'cost-center') && !c.passed) && (
          <a href="#/quickbooks/mapping" className="mt-3 inline-block text-xs font-semibold text-link hover:underline">
            Fix in account and tax mapping
          </a>
        )}
      </div>
      <div className="min-w-0">
        <h3 className="mb-2 text-xs font-semibold text-ink">Lines</h3>
        <ul className="divide-y divide-line text-xs">
          {tx.lines.map((line, index) => (
            <li key={index} className="flex justify-between gap-4 py-1.5">
              <span>
                {line.description}
                <span className="block text-[11px] text-faint">
                  Account {line.qboAccountId}
                  {line.qboTaxCodeId && `, tax ${line.qboTaxCodeId}`}
                  {tx.object === 'journal' && `, ${line.side}`}
                </span>
              </span>
              <span className="text-ink tabular-nums">{formatPeso(line.amount)}</span>
            </li>
          ))}
          <li className="flex justify-between gap-4 py-1.5 text-muted">
            <span>Tax</span>
            <span className="tabular-nums">{formatPeso(tx.taxAmount)}</span>
          </li>
          <li className="flex justify-between gap-4 py-1.5 font-semibold text-ink">
            <span>Total</span>
            <span className="tabular-nums">{formatPeso(tx.totalAmount)}</span>
          </li>
        </ul>
        <p className="mt-2 font-mono text-[11px] break-all text-faint">{idempotencyKeyFor(tx)}</p>
      </div>
    </div>
  );
}

function StagingRow({ row, open, onToggle, now }: { row: Row; open: boolean; onToggle: () => void; now: number }) {
  const { tx } = row;
  const failing = row.checks.filter((check) => !check.passed);
  const post = useServiceAction(async () => {
    const outcome = await quickbooksService.post(tx.id);
    if (outcome === 'synced') return `${tx.docNumber} posted to SAP.`;
    toast(`${tx.docNumber} failed and moved to the DLQ.`, 'error');
  });
  const detailId = `staged-${tx.id}`;
  const cell = 'px-4 py-2.5 align-middle';
  return (
    <Fragment>
      <tr className="text-body">
        <td className={cell}>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={detailId}
            onClick={onToggle}
            className="flex items-center gap-2 text-left"
          >
            <ChevronDown className={cx('size-4 shrink-0 text-faint transition-transform', !open && '-rotate-90')} aria-hidden />
            <span>
              <span className="font-medium whitespace-nowrap text-ink">{tx.docNumber}</span>
              <span className="block text-[11px] text-faint">{FINANCIAL_LABEL[tx.object]}</span>
            </span>
          </button>
        </td>
        <td className={cell}>{tx.partnerName ?? <span className="text-faint">No partner</span>}</td>
        <td className={cx(cell, 'whitespace-nowrap')}>
          {formatDate(tx.txnDate)}
          <span className="block text-[11px] text-faint">Received {formatRelative(tx.receivedAt, now)}</span>
        </td>
        <td className={cx(cell, 'text-right text-ink tabular-nums')}>{formatPeso(tx.totalAmount)}</td>
        <td className={cell}>
          <span className={failing.length ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}>
            {row.checks.length - failing.length} of {row.checks.length} pass
          </span>
          {failing[0] && <span className="block max-w-56 text-[11px] text-muted">{failing.map((c) => c.label).join(', ')}</span>}
        </td>
        <td className={cell}>
          <StatusBadge status={post.pending ? 'in-flight' : badgeFor(row)} />
        </td>
        <td className={cx(cell, 'text-right')}>
          {row.status === 'staged' && (
            <Button
              icon={Send}
              variant={row.valid ? 'primary' : 'secondary'}
              disabled={!row.valid}
              busy={post.pending}
              title={row.valid ? undefined : 'Resolve the failing checks first'}
              onClick={() => post.run()}
            >
              Post
            </Button>
          )}
          {row.status === 'failed' && (
            <Button icon={Send} busy={post.pending} onClick={() => post.run()}>
              Retry
            </Button>
          )}
        </td>
      </tr>
      {open && (
        <tr id={detailId}>
          <td colSpan={7} className="p-0">
            <RowDetail row={row} />
          </td>
        </tr>
      )}
    </Fragment>
  );
}

export function StagingTable() {
  const now = useNow(15_000).getTime();
  const state = useHub((s) => s);
  const [filter, setFilter] = useState<Filter>('open');
  const [openId, setOpenId] = useState<string | null>(null);

  const rows: Row[] = state.staged.map((tx) => {
    const checks = validateStaged(tx, state);
    return { tx, status: stagingStatus(tx.id, state.transactions), checks, valid: isValid(checks) };
  });
  const groups: Record<Filter, Row[]> = {
    open: rows.filter((row) => row.status !== 'synced'),
    attention: rows.filter(needsAttention),
    posted: rows.filter((row) => row.status === 'synced'),
    all: rows,
  };
  const ready = rows.filter((row) => row.status === 'staged' && row.valid);
  const postAll = useServiceAction(async () => {
    const result = await quickbooksService.postMany(ready.map((row) => row.tx.id));
    if (result.failed > 0) toast(`${result.failed} failed and moved to the DLQ.`, 'error');
    if (result.synced > 0) return `${result.synced} posted to SAP FI/CO.`;
  });
  const visible = groups[filter];
  const head = 'px-4 py-2.5 font-semibold whitespace-nowrap';

  return (
    <Card className="overflow-hidden">
      <div className="space-y-3 p-5 pb-4">
        <CardHeader
          title="Transaction staging"
          subtitle="Incoming QuickBooks payloads are checked against SAP master data before anything posts."
          actions={
            <Button variant="primary" icon={Send} busy={postAll.pending} disabled={ready.length === 0} onClick={() => postAll.run()}>
              Post {ready.length} ready
            </Button>
          }
        />
        <Tabs
          label="Filter staged transactions"
          value={filter}
          onChange={setFilter}
          items={[
            { key: 'open', label: 'Open', count: groups.open.length },
            { key: 'attention', label: 'Needs attention', count: groups.attention.length },
            { key: 'posted', label: 'Posted', count: groups.posted.length },
            { key: 'all', label: 'All', count: rows.length },
          ]}
        />
      </div>
      {visible.length === 0 ? (
        <EmptyState title="Nothing here" hint="No staged transactions match this filter." />
      ) : (
        <div className="scroll-slim relative overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">Staged QuickBooks transactions</caption>
            <thead>
              <tr className="border-y border-line bg-inset text-faint">
                <th scope="col" className={head}>Document</th>
                <th scope="col" className={head}>Customer or vendor</th>
                <th scope="col" className={head}>Date</th>
                <th scope="col" className={cx(head, 'text-right')}>Total</th>
                <th scope="col" className={head}>Validation</th>
                <th scope="col" className={head}>Status</th>
                <th scope="col" className={head}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((row) => (
                <StagingRow
                  key={row.tx.id}
                  row={row}
                  now={now}
                  open={openId === row.tx.id}
                  onToggle={() => setOpenId(openId === row.tx.id ? null : row.tx.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
