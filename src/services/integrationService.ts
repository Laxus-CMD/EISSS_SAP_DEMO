import type {
  ConnectionId,
  HubState,
  IntegrationTransaction,
  IsoDate,
  PendingReason,
  SyncAttempt,
  SyncStatus,
} from '@/types/erp';
import { buildFinancialPayload } from './sapPayload';
import { sapService } from './sapService';
import { getConnection, ServiceError, store, wait } from './store';
import { validateStaged } from './validation';

/** The middleware: idempotent enqueue, processing, retries and health checks. */

const HEARTBEAT_WINDOW = 24;
const TOKEN_LIFETIME_MS = 60 * 60_000;

/** Transactions being posted by this tab. Stops a double click posting twice. */
const inFlight = new Set<string>();

type NewTransaction = Pick<
  IntegrationTransaction,
  'idempotencyKey' | 'source' | 'object' | 'sourceRef' | 'summary' | 'payload'
>;

function patch(id: string, change: (tx: IntegrationTransaction) => IntegrationTransaction) {
  store.update((s) => ({ transactions: s.transactions.map((tx) => (tx.id === id ? change(tx) : tx)) }));
}

function settle(
  id: string,
  status: SyncStatus,
  attempt: Pick<SyncAttempt, 'code' | 'message'>,
  extra: { pendingReason?: PendingReason; sapDocument?: string } = {},
) {
  const at = new Date().toISOString();
  patch(id, (tx) => ({
    ...tx,
    status,
    pendingReason: extra.pendingReason ?? null,
    sapDocument: extra.sapDocument ?? tx.sapDocument,
    updatedAt: at,
    attempts: [...tx.attempts, { at, outcome: status, ...attempt }],
  }));
}

export function isInsideLock(date: IsoDate, lock: HubState['payrollLock']): boolean {
  return lock.active && date >= lock.from && date <= lock.to;
}

/** Work date and employee behind a Czeth transaction. */
function findTimeSource(tx: IntegrationTransaction, state: HubState): { employeeId: string; date: IsoDate } | null {
  const time = state.timeRecords.find((r) => r.id === tx.sourceRef);
  if (time) return { employeeId: time.employeeId, date: time.workDate };
  const overtime = state.overtimeRecords.find((r) => r.id === tx.sourceRef);
  if (overtime) return { employeeId: overtime.employeeId, date: overtime.workDate };
  const leave = state.leaveRecords.find((r) => r.id === tx.sourceRef);
  if (leave) return { employeeId: leave.employeeId, date: leave.from };
  return null;
}

/** Throws when SAP would reject the transaction; returns a reason when it must wait. */
function preflight(tx: IntegrationTransaction): 'post' | 'payroll-lock' {
  const state = store.get();

  if (tx.source === 'quickbooks') {
    const staged = state.staged.find((item) => item.id === tx.sourceRef);
    if (!staged) throw new ServiceError('SOURCE_MISSING', 'The staged QuickBooks payload no longer exists.');
    patch(tx.id, (t) => ({ ...t, payload: buildFinancialPayload(staged, state) }));
    const failed = validateStaged(staged, state).find((check) => !check.passed);
    if (failed) throw new ServiceError(`VALIDATION_${failed.id.toUpperCase().replace('-', '_')}`, failed.detail);
    return 'post';
  }

  const source = findTimeSource(tx, state);
  if (!source) throw new ServiceError('SOURCE_MISSING', 'The Czeth record no longer exists.');
  const employee = state.employees.find((item) => item.employeeId === source.employeeId);
  if (!employee?.sapPersonnelNumber) {
    throw new ServiceError('PERNR_NOT_FOUND', `${source.employeeId} is not linked to an SAP personnel number.`);
  }
  const personnelNumber = employee.sapPersonnelNumber;
  patch(tx.id, (t) => ({ ...t, payload: { ...t.payload, PersonnelNumber: personnelNumber } }));
  return isInsideLock(source.date, state.payrollLock) ? 'payroll-lock' : 'post';
}

async function process(id: string): Promise<SyncStatus> {
  const current = store.get().transactions.find((tx) => tx.id === id);
  if (!current) throw new ServiceError('NOT_FOUND', 'That transaction is no longer in the log.');
  if (current.status === 'synced') return 'synced';
  if (inFlight.has(id)) return 'pending';

  inFlight.add(id);
  patch(id, (tx) => ({ ...tx, status: 'pending', pendingReason: 'in-flight', updatedAt: new Date().toISOString() }));
  try {
    if (preflight(current) === 'payroll-lock') {
      const { from, to } = store.get().payrollLock;
      await wait(150, 300);
      settle(
        id,
        'pending',
        { code: 'PAYROLL_LOCK', message: `Held: work date falls in the payroll lock window ${from} to ${to}.` },
        { pendingReason: 'payroll-lock' },
      );
      return 'pending';
    }
    const { documentNumber, replayed } = await sapService.post(current);
    settle(
      id,
      'synced',
      replayed
        ? { code: 'IDEMPOTENT_REPLAY', message: `Already posted as ${documentNumber}. No second document created.` }
        : { code: 'POSTED', message: `Posted to SAP as document ${documentNumber}.` },
      { sapDocument: documentNumber },
    );
    return 'synced';
  } catch (error) {
    settle(id, 'failed', {
      code: error instanceof ServiceError ? error.code : 'UNEXPECTED',
      message: error instanceof Error ? error.message : 'Unexpected error.',
    });
    return 'failed';
  } finally {
    inFlight.delete(id);
  }
}

export const integrationService = {
  /** One log entry per idempotency key, however many times a source delivers it. */
  enqueue(input: NewTransaction): { id: string; duplicate: boolean } {
    const existing = store.get().transactions.find((tx) => tx.idempotencyKey === input.idempotencyKey);
    if (existing) return { id: existing.id, duplicate: true };

    const at = new Date().toISOString();
    const transaction: IntegrationTransaction = {
      ...input,
      id: crypto.randomUUID(),
      status: 'pending',
      pendingReason: 'in-flight',
      sapDocument: null,
      attempts: [],
      createdAt: at,
      updatedAt: at,
    };
    store.update((s) => ({ transactions: [transaction, ...s.transactions] }));
    return { id: transaction.id, duplicate: false };
  },

  process,

  lastAttempt: (id: string): SyncAttempt | undefined =>
    store.get().transactions.find((tx) => tx.id === id)?.attempts.at(-1),

  async retryMany(ids: string[]): Promise<Record<SyncStatus, number>> {
    const outcomes = await Promise.all(ids.map(process));
    return {
      synced: outcomes.filter((o) => o === 'synced').length,
      pending: outcomes.filter((o) => o === 'pending').length,
      failed: outcomes.filter((o) => o === 'failed').length,
    };
  },

  setPayrollLock(active: boolean) {
    store.update((s) => ({ payrollLock: { ...s.payrollLock, active } }));
  },

  async ping(id: ConnectionId): Promise<number | null> {
    await wait(80, 260);
    const base = { sap: 118, quickbooks: 164, czeth: 92 }[id];
    const latency = getConnection(id).simulatedOutage ? null : Math.round(base + Math.random() * 90);
    const now = Date.now();
    store.update((s) => ({
      connections: s.connections.map((c) =>
        c.id !== id
          ? c
          : {
              ...c,
              heartbeats: [...c.heartbeats, latency].slice(-HEARTBEAT_WINDOW),
              lastHeartbeatAt: latency === null ? c.lastHeartbeatAt : new Date(now).toISOString(),
              // The listener refreshes its own token shortly before it expires.
              tokenExpiresAt:
                c.tokenExpiresAt && latency !== null && Date.parse(c.tokenExpiresAt) - now < 5 * 60_000
                  ? new Date(now + TOKEN_LIFETIME_MS).toISOString()
                  : c.tokenExpiresAt,
            },
      ),
    }));
    return latency;
  },

  async refreshToken() {
    await wait();
    if (getConnection('quickbooks').simulatedOutage) {
      throw new ServiceError('QBO_UNREACHABLE', 'QuickBooks did not respond, so the token was not refreshed.');
    }
    store.update((s) => ({
      connections: s.connections.map((c) =>
        c.id === 'quickbooks' ? { ...c, tokenExpiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS).toISOString() } : c,
      ),
    }));
  },

  setOutage(id: ConnectionId, simulatedOutage: boolean) {
    store.update((s) => ({
      connections: s.connections.map((c) => (c.id === id ? { ...c, simulatedOutage } : c)),
    }));
  },
};
