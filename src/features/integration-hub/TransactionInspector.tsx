import { Copy, RefreshCw, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { integrationService } from '@/services/integrationService';
import { sapService } from '@/services/sapService';
import { useHub } from '@/services/store';
import { toast } from '@/shared/components/toast';
import { Button, StatusBadge } from '@/shared/components/ui';
import { useServiceAction } from '@/shared/hooks';
import { formatDateTime } from '@/shared/lib/time';
import type { IntegrationTransaction } from '@/types/erp';

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?/g;

function highlight(json: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let last = 0;
  for (const match of json.matchAll(TOKEN)) {
    const [text, quoted, colon] = match;
    nodes.push(json.slice(last, match.index));
    const tone = quoted
      ? colon
        ? 'text-sky-700 dark:text-sky-300'
        : 'text-emerald-700 dark:text-emerald-300'
      : 'text-amber-800 dark:text-amber-300';
    nodes.push(
      <span key={match.index} className={tone}>
        {quoted ?? text}
      </span>,
      colon ?? '',
    );
    last = match.index + text.length;
  }
  nodes.push(json.slice(last));
  return nodes;
}

/** One-click retry: re-runs validation and posts under the same idempotency key. */
export function useRetry() {
  return useServiceAction(async (tx: IntegrationTransaction) => {
    const outcome = await integrationService.process(tx.id);
    if (outcome === 'synced') return `${tx.summary}: synced.`;
    if (outcome === 'pending') {
      toast('Still held by the payroll lock window.', 'info');
      return;
    }
    throw new Error(`${tx.summary}: ${integrationService.lastAttempt(tx.id)?.message ?? 'Retry failed.'}`);
  });
}

export function TransactionInspector({
  transactionId,
  onClose,
}: {
  transactionId: string | null;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const transactions = useHub((s) => s.transactions);
  const target = useHub((s) => s.sapTarget);
  const tx = transactions.find((item) => item.id === transactionId);
  const retry = useRetry();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (tx && dialog && !dialog.open) dialog.showModal();
    if (!tx && dialog?.open) dialog.close();
  }, [tx]);

  const json = tx ? JSON.stringify(tx.payload, null, 2) : '';

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && onClose()}
      aria-labelledby="inspector-title"
      className="fixed top-0 right-0 left-auto m-0 h-dvh max-h-none w-full max-w-xl border-l border-line bg-surface text-body"
    >
      {tx && (
        <div className="flex h-full flex-col">
          <header className="flex items-start justify-between gap-3 border-b border-line p-5">
            <div className="min-w-0">
              <h2 id="inspector-title" className="text-base font-bold text-ink">
                {tx.summary}
              </h2>
              <p className="mt-1.5">
                <StatusBadge status={tx.pendingReason ?? tx.status} />
              </p>
            </div>
            <button type="button" aria-label="Close inspector" onClick={onClose} className="rounded-md p-1 text-muted hover:bg-raised hover:text-ink">
              <X className="size-5" aria-hidden />
            </button>
          </header>

          <div className="scroll-slim flex-1 space-y-6 overflow-y-auto p-5">
            <dl className="divide-y divide-line text-xs">
              {(
                [
                  ['Idempotency key', tx.idempotencyKey],
                  ['Endpoint', `POST ${sapService.endpointFor(target, tx.object)}`],
                  ['SAP document', tx.sapDocument ?? 'None yet'],
                  ['Received', formatDateTime(tx.createdAt)],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-6 py-2">
                  <dt className="shrink-0 text-muted">{label}</dt>
                  <dd className="text-right font-mono text-[11px] break-all text-ink">{value}</dd>
                </div>
              ))}
            </dl>

            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-xs font-semibold text-ink">Payload</h3>
                <Button
                  variant="ghost"
                  icon={Copy}
                  onClick={() =>
                    navigator.clipboard.writeText(json).then(
                      () => toast('Payload copied.'),
                      () => toast('The browser blocked clipboard access.', 'error'),
                    )
                  }
                >
                  Copy JSON
                </Button>
              </div>
              <pre className="scroll-slim max-h-96 overflow-auto rounded-xl border border-line bg-inset p-4 font-mono text-[11px] leading-relaxed">
                {highlight(json)}
              </pre>
            </section>

            <section>
              <h3 className="mb-2 text-xs font-semibold text-ink">Attempts ({tx.attempts.length})</h3>
              <ol className="space-y-3">
                {tx.attempts.toReversed().map((attempt, index) => (
                  <li key={`${attempt.at}-${index}`} className="border-l-2 border-line pl-3 text-xs">
                    <p className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={attempt.outcome} />
                      <span className="font-mono text-[11px] text-ink">{attempt.code}</span>
                    </p>
                    <p className="mt-1 text-muted">{attempt.message}</p>
                    <p className="text-[11px] text-faint">{formatDateTime(attempt.at)}</p>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          {tx.status !== 'synced' && (
            <footer className="flex justify-end border-t border-line p-4">
              <Button variant="primary" icon={RefreshCw} busy={retry.pending} onClick={() => retry.run(tx)}>
                Retry Sync
              </Button>
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
