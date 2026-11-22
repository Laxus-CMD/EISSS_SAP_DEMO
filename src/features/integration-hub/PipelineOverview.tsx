import { Fingerprint, KeyRound, Lock, PlugZap, RotateCcw, Server, Webhook, type LucideIcon } from 'lucide-react';
import { integrationService } from '@/services/integrationService';
import { SAP_TARGET_LABEL, sapService } from '@/services/sapService';
import { store, useHub } from '@/services/store';
import { Button, Card, CardHeader, Pill, Tabs, Toggle } from '@/shared/components/ui';
import { useNow, useServiceAction } from '@/shared/hooks';
import { cx } from '@/shared/lib/format';
import { formatDate, formatRelative } from '@/shared/lib/time';
import type { Connection, ConnectionId, SapTarget } from '@/types/erp';

const META: Record<ConnectionId, { title: string; icon: LucideIcon; role: string }> = {
  sap: { title: 'SAP Service Layer / OData API', icon: Server, role: 'Target' },
  quickbooks: { title: 'QuickBooks OAuth 2.0 Webhook Listener', icon: Webhook, role: 'Accounting source' },
  czeth: { title: 'Czeth Attendance Connector', icon: Fingerprint, role: 'Attendance source' },
};

function health(connection: Connection): { label: string; tone: 'emerald' | 'amber' | 'rose' } {
  const recent = connection.heartbeats.slice(-5);
  if (connection.simulatedOutage || recent.at(-1) === null) return { label: 'Down', tone: 'rose' };
  if (recent.includes(null)) return { label: 'Recovering', tone: 'amber' };
  return { label: 'Healthy', tone: 'emerald' };
}

function Heartbeats({ connection }: { connection: Connection }) {
  const beats = connection.heartbeats.filter((beat): beat is number => beat !== null);
  const max = Math.max(1, ...beats);
  const failed = connection.heartbeats.length - beats.length;
  return (
    <div
      role="img"
      aria-label={`Last ${connection.heartbeats.length} heartbeats, ${failed} failed`}
      className="flex h-9 items-end gap-0.5"
    >
      {connection.heartbeats.map((beat, index) => (
        <span
          key={index}
          title={beat === null ? 'No response' : `${beat} ms`}
          className={cx('flex-1 rounded-t-sm', beat === null ? 'bg-rose-500' : 'bg-emerald-500')}
          style={{ height: `${beat === null ? 100 : Math.max(20, (beat / max) * 100)}%` }}
        />
      ))}
    </div>
  );
}

function ConnectionCard({ connection, now }: { connection: Connection; now: number }) {
  const { title, icon: Icon, role } = META[connection.id];
  const target = useHub((s) => s.sapTarget);
  const { label, tone } = health(connection);
  const latency = connection.heartbeats.at(-1) ?? null;
  const ok = connection.heartbeats.filter((beat) => beat !== null).length;
  const uptime = connection.heartbeats.length ? Math.round((ok / connection.heartbeats.length) * 100) : 0;

  const test = useServiceAction(async () => {
    const result = await integrationService.ping(connection.id);
    if (result === null) throw new Error(`${title} did not respond.`);
    return `${title} responded in ${result} ms.`;
  });
  const refresh = useServiceAction(async () => {
    await integrationService.refreshToken();
    return 'QuickBooks access token refreshed for 60 minutes.';
  });
  const minutesLeft = connection.tokenExpiresAt
    ? Math.max(0, Math.round((Date.parse(connection.tokenExpiresAt) - now) / 60_000))
    : null;

  const facts: [string, string][] = [
    ['Latency', latency === null ? 'No response' : `${latency} ms`],
    ['Recent uptime', `${uptime}%`],
    ['Last heartbeat', connection.lastHeartbeatAt ? formatRelative(connection.lastHeartbeatAt, now) : 'Never'],
  ];
  if (connection.id === 'sap') facts.push(['Endpoint', sapService.endpointFor(target, 'journal')]);
  if (minutesLeft !== null) facts.push(['Access token', minutesLeft > 0 ? `Expires in ${minutesLeft} min` : 'Expired']);
  if (connection.id === 'czeth') facts.push(['Feeds', 'SAP HCM and PT']);

  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-raised text-muted">
          <Icon className="size-4.5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <p className="text-xs text-faint">{connection.id === 'sap' ? `${role}, ${SAP_TARGET_LABEL[target]}` : role}</p>
        </div>
        <Pill tone={tone}>
          <span className={cx('size-1.5 rounded-full', { emerald: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500' }[tone])} aria-hidden />
          {label}
        </Pill>
      </div>
      <div className="mt-4">
        <Heartbeats connection={connection} />
      </div>
      <dl className="mt-3 flex-1 divide-y divide-line text-xs">
        {facts.map(([key, value]) => (
          <div key={key} className="flex justify-between gap-4 py-1.5">
            <dt className="shrink-0 text-muted">{key}</dt>
            <dd className={cx('min-w-0 text-right font-medium break-all text-ink tabular-nums', key === 'Endpoint' && 'font-mono text-[11px]')}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button icon={PlugZap} busy={test.pending} onClick={() => test.run()}>
            Test
          </Button>
          {connection.id === 'quickbooks' && (
            <Button icon={KeyRound} busy={refresh.pending} onClick={() => refresh.run()}>
              Renew
            </Button>
          )}
        </div>
        <Toggle
          label="Simulate outage"
          checked={connection.simulatedOutage}
          onChange={(next) => {
            integrationService.setOutage(connection.id, next);
            void integrationService.ping(connection.id);
          }}
        />
      </div>
    </Card>
  );
}

export function PipelineOverview() {
  const now = useNow(1000).getTime();
  const connections = useHub((s) => s.connections);
  const transactions = useHub((s) => s.transactions);
  const staged = useHub((s) => s.staged);
  const lock = useHub((s) => s.payrollLock);
  const target = useHub((s) => s.sapTarget);

  const count = (status: string) => transactions.filter((tx) => tx.status === status).length;
  const logged = new Set(transactions.map((tx) => tx.sourceRef));
  const awaiting = staged.filter((tx) => !logged.has(tx.id)).length;
  const stages = [
    { label: 'Received', value: transactions.length + awaiting, note: 'QuickBooks and Czeth', tone: 'text-ink' },
    { label: 'Staged', value: awaiting, note: 'Awaiting post', tone: 'text-blue-700 dark:text-blue-400' },
    { label: 'Pending', value: count('pending'), note: 'Held or in flight', tone: 'text-amber-700 dark:text-amber-400' },
    { label: 'Failed (DLQ)', value: count('failed'), note: 'Needs a retry', tone: 'text-rose-700 dark:text-rose-400' },
    { label: 'Synced', value: count('synced'), note: `In ${SAP_TARGET_LABEL[target]}`, tone: 'text-emerald-700 dark:text-emerald-400' },
  ];

  return (
    <div className="space-y-3">
      <Card className="p-5">
        <CardHeader
          title="Pipeline"
          subtitle="Every event is logged once, then held, failed or posted"
          actions={
            <Tabs<SapTarget>
              label="SAP target"
              value={target}
              onChange={(next) => sapService.setTarget(next)}
              items={[
                { key: 'B1', label: 'SAP Business One' },
                { key: 'S4', label: 'SAP S/4HANA' },
              ]}
            />
          }
        />
        <ol className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-5">
          {stages.map((stage) => (
            <li key={stage.label} className="rounded-xl bg-inset px-4 py-3">
              <p className="text-[11px] font-medium tracking-wider text-muted uppercase">{stage.label}</p>
              <p className={cx('mt-0.5 text-xl font-bold tabular-nums', stage.tone)}>{stage.value}</p>
              <p className="text-[11px] text-muted">{stage.note}</p>
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-3 xl:grid-cols-3">
        {connections.map((connection) => (
          <ConnectionCard key={connection.id} connection={connection} now={now} />
        ))}
      </div>

      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex items-start gap-3">
          <Lock className={cx('mt-0.5 size-4.5', lock.active ? 'text-amber-600 dark:text-amber-400' : 'text-faint')} aria-hidden />
          <div>
            <h2 className="text-sm font-semibold text-ink">Payroll lock window</h2>
            <p className="text-xs text-muted">
              {lock.active
                ? `Czeth records dated ${formatDate(lock.from)} to ${formatDate(lock.to)} are held. Release the window, then retry them.`
                : `Released. Records dated ${formatDate(lock.from)} to ${formatDate(lock.to)} can now post.`}
            </p>
          </div>
        </div>
        <Toggle label={lock.active ? 'Locked' : 'Released'} checked={lock.active} onChange={(next) => integrationService.setPayrollLock(next)} />
      </Card>

      <p className="flex flex-wrap items-center gap-2 px-1 text-xs text-muted">
        All connections are simulated and all records are sample data stored in this browser.
        <Button
          variant="ghost"
          icon={RotateCcw}
          onClick={() => {
            store.reset();
            window.location.reload();
          }}
        >
          Reset sample data
        </Button>
      </p>
    </div>
  );
}
