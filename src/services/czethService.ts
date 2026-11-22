import { toWorkDate } from '@/shared/lib/time';
import type {
  Employee,
  HubState,
  IntegrationTransaction,
  IsoDate,
  IsoTimestamp,
  LeaveRecord,
  OvertimeRecord,
  PtRowStatus,
  PunchField,
  PunchKind,
  SyncStatus,
  TimeRecord,
} from '@/types/erp';
import { personnelNumberInput } from '@/types/schemas';
import { integrationService } from './integrationService';
import { getConnection, ServiceError, store, wait } from './store';

/** Simulated Czeth attendance connector. */

interface PunchDefinition {
  kind: PunchKind;
  field: PunchField;
  label: string;
  /** SAP PT time event type (infotype 2011). */
  sapEvent: string;
}

export const PUNCHES: readonly PunchDefinition[] = [
  { kind: 'punch-in', field: 'timeIn', label: 'Punch In', sapEvent: 'P10' },
  { kind: 'break-out', field: 'lunchOut', label: 'Break Out', sapEvent: 'P15' },
  { kind: 'break-in', field: 'lunchIn', label: 'Break In', sapEvent: 'P25' },
  { kind: 'punch-out', field: 'timeOut', label: 'Punch Out', sapEvent: 'P20' },
];

/** An open shift can cross midnight; after this it is treated as a missed punch out. */
const MAX_SHIFT_MS = 18 * 60 * 60_000;

export const blankTimeRecord = (employeeId: string, workDate: IsoDate): TimeRecord => ({
  id: `TR-${employeeId}-${workDate}`,
  employeeId,
  workDate,
  timeIn: null,
  lunchOut: null,
  lunchIn: null,
  timeOut: null,
});

const isOpenShift = (record: TimeRecord, now: Date) =>
  record.timeIn !== null && record.timeOut === null && now.getTime() - Date.parse(record.timeIn) < MAX_SHIFT_MS;

/** The shift punches apply to: one still open, else today's. */
export function currentTimeRecord(records: TimeRecord[], employeeId: string, now: Date): TimeRecord {
  const today = toWorkDate(now);
  const own = records.filter((record) => record.employeeId === employeeId);
  return (
    own.find((record) => isOpenShift(record, now)) ??
    own.find((record) => record.workDate === today) ??
    blankTimeRecord(employeeId, today)
  );
}

/** In → (Break Out → Break In) → Out. Lunch is optional, but a started break must end. */
export function allowedPunches(record: TimeRecord): PunchKind[] {
  if (record.timeOut) return [];
  if (!record.timeIn) return ['punch-in'];
  if (!record.lunchOut) return ['break-out', 'punch-out'];
  if (!record.lunchIn) return ['break-in'];
  return ['punch-out'];
}

export function workedMs(record: TimeRecord, now: number): number {
  if (!record.timeIn) return 0;
  const end = record.timeOut ? Date.parse(record.timeOut) : now;
  const breakEnd = record.lunchIn ? Date.parse(record.lunchIn) : end;
  const lunch = record.lunchOut ? breakEnd - Date.parse(record.lunchOut) : 0;
  return Math.max(0, end - Date.parse(record.timeIn) - lunch);
}

/** Row badge: the worst state among the row's transactions. */
export function ptRowStatus(
  row: { id: string },
  transactions: IntegrationTransaction[],
  openShift = false,
): PtRowStatus {
  const own = transactions.filter((tx) => tx.sourceRef === row.id);
  if (own.some((tx) => tx.status === 'failed')) return 'failed';
  if (own.some((tx) => tx.pendingReason === 'payroll-lock')) return 'payroll-lock';
  if (openShift) return 'active';
  if (own.some((tx) => tx.status === 'pending')) return 'pending';
  return own.length > 0 ? 'synced' : 'not-sent';
}

function findEmployee(state: HubState, employeeId: string): Employee {
  const employee = state.employees.find((item) => item.employeeId === employeeId);
  if (!employee) throw new ServiceError('EMPLOYEE_NOT_FOUND', `${employeeId} does not exist in Czeth.`);
  return employee;
}

function enqueueTimeRecord(record: TimeRecord, note: string): string[] {
  const employee = findEmployee(store.get(), record.employeeId);
  return PUNCHES.flatMap((punch) => {
    const at = record[punch.field];
    if (!at) return [];
    const { id } = integrationService.enqueue({
      idempotencyKey: `czeth:${record.employeeId}:${record.workDate}:${punch.sapEvent}`,
      source: 'czeth',
      object: 'time-event',
      sourceRef: record.id,
      summary: `${punch.label}, ${record.employeeId}`,
      payload: {
        PersonnelNumber: employee.sapPersonnelNumber,
        Infotype: '2011',
        TimeEventType: punch.sapEvent,
        EventTimestamp: at,
        WorkDate: record.workDate,
        CostCenter: employee.costCenter,
        Origin: note,
      },
    });
    return [id];
  });
}

async function processAll(ids: string[]): Promise<SyncStatus> {
  const outcomes = await Promise.all(ids.map((id) => integrationService.process(id)));
  if (outcomes.includes('failed')) return 'failed';
  return outcomes.includes('pending') ? 'pending' : 'synced';
}

export const czethService = {
  /** Records a punch. SAP posting continues in the background, so a slow SAP never blocks it. */
  async punch(employeeId: string, kind: PunchKind, at: IsoTimestamp): Promise<TimeRecord> {
    await wait(500, 900);
    if (getConnection('czeth').simulatedOutage) {
      throw new ServiceError('CZETH_UNREACHABLE', 'Czeth is offline, so the punch was not recorded. Try again.');
    }
    const state = store.get();
    findEmployee(state, employeeId);
    const definition = PUNCHES.find((punch) => punch.kind === kind);
    const current = currentTimeRecord(state.timeRecords, employeeId, new Date(at));
    if (!definition || !allowedPunches(current).includes(kind)) {
      throw new ServiceError('PUNCH_OUT_OF_ORDER', `${definition?.label ?? kind} is not available right now.`);
    }
    const next: TimeRecord = { ...current, [definition.field]: at };
    store.update((s) => ({
      timeRecords: s.timeRecords.some((r) => r.id === next.id)
        ? s.timeRecords.map((r) => (r.id === next.id ? next : r))
        : [next, ...s.timeRecords],
    }));
    void processAll(enqueueTimeRecord(next, 'Web punch console'));
    return next;
  },

  /** Sends a row that has never been sent, or retries one that has not synced. */
  async syncRow(kind: 'time' | 'overtime' | 'leave', rowId: string): Promise<SyncStatus> {
    const state = store.get();
    const existing = state.transactions.filter((tx) => tx.sourceRef === rowId);
    if (existing.length > 0) {
      return processAll(existing.filter((tx) => tx.status !== 'synced').map((tx) => tx.id));
    }
    if (kind === 'time') {
      const record = state.timeRecords.find((r) => r.id === rowId);
      if (!record) throw new ServiceError('NOT_FOUND', 'That time record no longer exists.');
      return processAll(enqueueTimeRecord(record, 'Manual sync'));
    }
    const { id } =
      kind === 'overtime'
        ? enqueueOvertime(state, state.overtimeRecords.find((r) => r.id === rowId))
        : enqueueLeave(state, state.leaveRecords.find((r) => r.id === rowId));
    return integrationService.process(id);
  },

  async linkPersonnelNumber(employeeId: string, personnelNumber: string) {
    const parsed = personnelNumberInput.safeParse(personnelNumber.trim());
    if (!parsed.success) {
      throw new ServiceError('PERNR_INVALID', parsed.error.issues[0]?.message ?? 'Invalid personnel number.');
    }
    const state = store.get();
    findEmployee(state, employeeId);
    const taken = state.employees.find((item) => item.sapPersonnelNumber === parsed.data);
    if (taken) throw new ServiceError('PERNR_TAKEN', `${parsed.data} is already linked to ${taken.employeeId}.`);
    await wait();
    store.update((s) => ({
      employees: s.employees.map((item) =>
        item.employeeId === employeeId ? { ...item, sapPersonnelNumber: parsed.data } : item,
      ),
    }));
  },
};

function enqueueOvertime(state: HubState, record: OvertimeRecord | undefined) {
  if (!record) throw new ServiceError('NOT_FOUND', 'That overtime record no longer exists.');
  return integrationService.enqueue({
    idempotencyKey: `czeth:${record.employeeId}:ot:${record.id}`,
    source: 'czeth',
    object: 'overtime',
    sourceRef: record.id,
    summary: `Overtime, ${record.employeeId}`,
    payload: {
      PersonnelNumber: findEmployee(state, record.employeeId).sapPersonnelNumber,
      Infotype: '2005',
      WorkDate: record.workDate,
      StartTimestamp: record.start,
      EndTimestamp: record.end,
      Reason: record.reason,
    },
  });
}

function enqueueLeave(state: HubState, record: LeaveRecord | undefined) {
  if (!record) throw new ServiceError('NOT_FOUND', 'That leave record no longer exists.');
  return integrationService.enqueue({
    idempotencyKey: `czeth:${record.employeeId}:leave:${record.id}`,
    source: 'czeth',
    object: 'leave',
    sourceRef: record.id,
    summary: `${record.leaveType}, ${record.employeeId}`,
    payload: {
      PersonnelNumber: findEmployee(state, record.employeeId).sapPersonnelNumber,
      Infotype: '2001',
      AbsenceType: record.leaveType,
      StartDate: record.from,
      EndDate: record.to,
      Days: record.days,
    },
  });
}
