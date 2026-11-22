import { CalendarOff, Clock, RefreshCw, Timer } from 'lucide-react';
import { useState } from 'react';
import { czethService, ptRowStatus } from '@/services/czethService';
import { useHub } from '@/services/store';
import { toast } from '@/shared/components/toast';
import { Button, Card, DataTable, EmptyState, StatusBadge, Tabs, type Column } from '@/shared/components/ui';
import { useServiceAction } from '@/shared/hooks';
import { formatDate, formatDuration, formatPunch, toWorkDate } from '@/shared/lib/time';
import type { IsoTimestamp, LeaveRecord, OvertimeRecord, TimeRecord } from '@/types/erp';

type TabKey = 'time' | 'overtime' | 'leave';

function Punch({ value }: { value: IsoTimestamp | null }) {
  return (
    <span className={value ? 'text-ink tabular-nums' : 'text-faint tabular-nums'} title={value ?? 'No punch'}>
      {formatPunch(value)}
    </span>
  );
}

function PtSync({ kind, rowId, openShift = false }: { kind: TabKey; rowId: string; openShift?: boolean }) {
  const transactions = useHub((s) => s.transactions);
  const status = ptRowStatus({ id: rowId }, transactions, openShift);
  const sync = useServiceAction(async () => {
    const outcome = await czethService.syncRow(kind, rowId);
    if (outcome === 'synced') return 'Synced to SAP Time Management.';
    if (outcome === 'pending') toast('Still held by the payroll lock window.', 'info');
    else toast('SAP rejected the record. Open the DLQ inspector for the reason.', 'error');
  });
  const retryable = status === 'failed' || status === 'payroll-lock' || status === 'not-sent';
  return (
    <span className="flex items-center gap-2">
      <StatusBadge status={sync.pending ? 'in-flight' : status} />
      {retryable && (
        <Button variant="ghost" icon={RefreshCw} busy={sync.pending} onClick={() => sync.run()} className="h-7! px-2!">
          {status === 'not-sent' ? 'Sync' : 'Retry'}
        </Button>
      )}
    </span>
  );
}

const byDateDesc = <T,>(pick: (row: T) => string) => (a: T, b: T) => pick(b).localeCompare(pick(a));

export function RecordsTabs({ employeeId }: { employeeId: string }) {
  const [tab, setTab] = useState<TabKey>('time');
  const time = useHub((s) => s.timeRecords).filter((r) => r.employeeId === employeeId);
  const overtime = useHub((s) => s.overtimeRecords).filter((r) => r.employeeId === employeeId);
  const leave = useHub((s) => s.leaveRecords).filter((r) => r.employeeId === employeeId);
  const today = toWorkDate(new Date());

  const timeColumns: Column<TimeRecord>[] = [
    { key: 'date', header: 'Date', render: (r) => <span className="font-medium whitespace-nowrap text-ink">{formatDate(r.workDate)}</span> },
    { key: 'in', header: 'Time In', render: (r) => <Punch value={r.timeIn} /> },
    { key: 'lo', header: 'Lunch Out', render: (r) => <Punch value={r.lunchOut} /> },
    { key: 'li', header: 'Lunch In', render: (r) => <Punch value={r.lunchIn} /> },
    { key: 'out', header: 'Time Out', render: (r) => <Punch value={r.timeOut} /> },
    {
      key: 'pt',
      header: 'Sync to SAP Time Management (PT)',
      render: (r) => <PtSync kind="time" rowId={r.id} openShift={r.timeOut === null && r.workDate === today} />,
    },
  ];
  const overtimeColumns: Column<OvertimeRecord>[] = [
    { key: 'date', header: 'Date', render: (r) => <span className="font-medium whitespace-nowrap text-ink">{formatDate(r.workDate)}</span> },
    { key: 'start', header: 'Start', render: (r) => <Punch value={r.start} /> },
    { key: 'end', header: 'End', render: (r) => <Punch value={r.end} /> },
    { key: 'hours', header: 'Duration', render: (r) => formatDuration(Date.parse(r.end) - Date.parse(r.start)) },
    { key: 'reason', header: 'Reason', render: (r) => r.reason },
    { key: 'pt', header: 'Sync to SAP Time Management (PT)', render: (r) => <PtSync kind="overtime" rowId={r.id} /> },
  ];
  const leaveColumns: Column<LeaveRecord>[] = [
    { key: 'type', header: 'Type', render: (r) => <span className="font-medium text-ink">{r.leaveType}</span> },
    { key: 'from', header: 'From', render: (r) => formatDate(r.from) },
    { key: 'to', header: 'To', render: (r) => formatDate(r.to) },
    { key: 'days', header: 'Days', align: 'right', render: (r) => r.days },
    { key: 'reason', header: 'Reason', render: (r) => r.reason },
    { key: 'pt', header: 'Sync to SAP Time Management (PT)', render: (r) => <PtSync kind="leave" rowId={r.id} /> },
  ];

  return (
    <Card className="overflow-hidden">
      <div className="px-4 py-3">
        <Tabs
          label="Records"
          value={tab}
          onChange={setTab}
          items={[
            { key: 'time', label: 'Time Record', count: time.length },
            { key: 'overtime', label: 'Overtime Record', count: overtime.length },
            { key: 'leave', label: 'Leave Record', count: leave.length },
          ]}
        />
      </div>
      {tab === 'time' && (
        <DataTable
          caption="Time records"
          columns={timeColumns}
          rows={time.toSorted(byDateDesc((r) => r.workDate))}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={Clock} title="No time records yet" hint="Punch in above to start today's record." />}
        />
      )}
      {tab === 'overtime' && (
        <DataTable
          caption="Overtime records"
          columns={overtimeColumns}
          rows={overtime.toSorted(byDateDesc((r) => r.workDate))}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={Timer} title="No overtime filed" hint="Approved overtime from Czeth appears here." />}
        />
      )}
      {tab === 'leave' && (
        <DataTable
          caption="Leave records"
          columns={leaveColumns}
          rows={leave.toSorted(byDateDesc((r) => r.from))}
          rowKey={(r) => r.id}
          empty={<EmptyState icon={CalendarOff} title="No leave filed" hint="Approved leave from Czeth appears here." />}
        />
      )}
    </Card>
  );
}
