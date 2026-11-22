import { normalizePunch, shiftDate, toWorkDate } from '@/shared/lib/time';
import type {
  Employee,
  HubState,
  IntegrationTransaction,
  IsoDate,
  LeaveRecord,
  OvertimeRecord,
  PayrollLock,
  SapDocument,
  StagedTransaction,
  SyncAttempt,
  SyncStatus,
  TimeRecord,
} from '@/types/erp';
import { buildFinancialPayload } from './sapPayload';

/**
 * Sample data. Employees, partners, ID numbers and amounts are fictional.
 * Dates are relative to the first load so the demo never looks stale.
 */

const REALM = '9341453908021';

const EMPLOYEES: Employee[] = [
  {
    employeeId: 'EISSS-1304-0001',
    rawFirstName: 'JUAN MIGUEL.',
    rawMiddleName: '. SANTOS.',
    rawLastName: 'DELA CRUZ',
    email: 'juan.delacruz@example.com',
    birthdate: '1990-04-13',
    gender: 'Male',
    maritalStatus: 'Married',
    position: 'Project Engineer',
    department: 'Engineering',
    costCenter: 'CC-2100',
    government: { sss: '00-0000001-1', philHealth: '00-000000011-1', pagIbig: '0000-0000-1111', tin: '000-000-011-000' },
    sapPersonnelNumber: '00013041',
  },
  {
    employeeId: 'EISSS-1507-0014',
    rawFirstName: 'MA. TERESA',
    rawMiddleName: 'R..',
    rawLastName: 'VILLANUEVA',
    email: 'teresa.villanueva@example.com',
    birthdate: '1988-09-02',
    gender: 'Female',
    maritalStatus: 'Single',
    position: 'Accounting Supervisor',
    department: 'Finance',
    costCenter: 'CC-4100',
    government: { sss: '00-0000002-2', philHealth: '00-000000022-2', pagIbig: '0000-0000-2222', tin: '000-000-022-000' },
    sapPersonnelNumber: '00015072',
  },
  {
    employeeId: 'EISSS-1911-0037',
    rawFirstName: 'PAOLO',
    rawMiddleName: 'NAVARRO.',
    rawLastName: 'OCAMPO JR',
    email: 'paolo.ocampo@example.com',
    birthdate: '1995-12-21',
    gender: 'Male',
    maritalStatus: 'Single',
    position: 'Field Technician',
    department: 'Field Operations',
    costCenter: 'CC-2200',
    government: { sss: '00-0000003-3', philHealth: '00-000000033-3', pagIbig: '0000-0000-3333', tin: '000-000-033-000' },
    sapPersonnelNumber: '00019113',
  },
  {
    employeeId: 'EISSS-2602-0058',
    rawFirstName: 'ANGELA.MARIE',
    rawMiddleName: '.',
    rawLastName: 'BAUTISTA-REYES',
    email: 'angela.bautista@example.com',
    birthdate: '1999-06-30',
    gender: 'Female',
    maritalStatus: 'Married',
    position: 'Procurement Associate',
    department: 'Procurement',
    costCenter: 'CC-3100',
    government: { sss: '00-0000004-4', philHealth: '00-000000044-4', pagIbig: '0000-0000-4444', tin: '000-000-044-000' },
    sapPersonnelNumber: null,
  },
];

/** Wall-clock rows exactly as Czeth exports them, placeholders included. */
const RAW_SHIFTS: [string, string, string, string][] = [
  ['07:58', '12:01', '12:57', '17:04'],
  ['08:03', '12:00', '13:00', '17:31'],
  ['07:49', '12:04', '13:02', '18:46'],
  ['08:11', '--:--', '--:--', '17:02'],
  ['07:55', '12:02', '12:58', '17:10'],
];

const isWeekday = (date: IsoDate) => ![0, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay());

export function createSeedState(now = new Date()): HubState {
  const today = toWorkDate(now);
  const day = (offset: number) => shiftDate(today, offset);
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString();

  const payrollLock: PayrollLock = { active: true, from: day(-9), to: day(-5) };
  const inLock = (date: IsoDate) => date >= payrollLock.from && date <= payrollLock.to;

  const transactions: IntegrationTransaction[] = [];
  const sapDocuments: SapDocument[] = [];
  let nextSapDocument = 1900000101;
  let sequence = 0;

  function log(
    input: Pick<IntegrationTransaction, 'idempotencyKey' | 'source' | 'object' | 'sourceRef' | 'summary' | 'payload'>,
    status: SyncStatus,
    minutesAgo: number,
    failure?: { code: string; message: string; tries?: number },
  ) {
    const createdAt = at(minutesAgo + 1);
    const updatedAt = at(minutesAgo);
    const sapDocument = status === 'synced' ? String(nextSapDocument++) : null;
    if (sapDocument) {
      sapDocuments.push({ documentNumber: sapDocument, idempotencyKey: input.idempotencyKey, endpoint: '', postedAt: updatedAt });
    }
    const attempts: SyncAttempt[] =
      status === 'synced'
        ? [{ at: updatedAt, outcome: 'synced', code: 'POSTED', message: `Posted to SAP as document ${sapDocument}.` }]
        : status === 'pending'
          ? [
              {
                at: updatedAt,
                outcome: 'pending',
                code: 'PAYROLL_LOCK',
                message: `Held: work date falls in the payroll lock window ${payrollLock.from} to ${payrollLock.to}.`,
              },
            ]
          : Array.from({ length: failure?.tries ?? 1 }, (_, i) => ({
              at: at(minutesAgo + ((failure?.tries ?? 1) - 1 - i) * 4),
              outcome: 'failed' as const,
              code: failure?.code ?? 'UNEXPECTED',
              message: failure?.message ?? 'Unexpected error.',
            }));
    transactions.push({
      ...input,
      id: `TX-${String(++sequence).padStart(4, '0')}`,
      status,
      pendingReason: status === 'pending' ? 'payroll-lock' : null,
      sapDocument,
      attempts,
      createdAt: status === 'failed' ? at(minutesAgo + 12) : createdAt,
      updatedAt,
    });
  }

  // ── QuickBooks ─────────────────────────────────────────────────────────
  const staged: StagedTransaction[] = [];
  type StagedInput = Omit<StagedTransaction, 'id' | 'syncToken' | 'receivedAt'> & { minutesAgo: number };
  const OBJECT_LABEL = { invoice: 'Invoice', bill: 'Vendor bill', payment: 'Payment', journal: 'Journal entry' };

  function stage(
    { minutesAgo, ...input }: StagedInput,
    outcome?: { status: 'synced' } | { status: 'failed'; code: string; message: string; tries?: number },
  ) {
    const tx: StagedTransaction = {
      ...input,
      id: `ST-${input.docNumber}`,
      syncToken: 0,
      receivedAt: at(minutesAgo),
    };
    staged.push(tx);
    if (!outcome) return;
    log(
      {
        idempotencyKey: `qbo:${REALM}:${tx.object}:${tx.qboId}:v0`,
        source: 'quickbooks',
        object: tx.object,
        sourceRef: tx.id,
        summary: `${OBJECT_LABEL[tx.object]} ${tx.docNumber}${tx.partnerName ? `, ${tx.partnerName}` : ''}`,
        payload: {},
      },
      outcome.status,
      Math.max(1, minutesAgo - 1),
      outcome.status === 'failed' ? outcome : undefined,
    );
  }

  const customer = (id: string, name: string) =>
    ({ partnerQboId: id, partnerName: name, partnerRole: 'customer' }) as const;
  const vendor = (id: string, name: string) => ({ partnerQboId: id, partnerName: name, partnerRole: 'vendor' }) as const;
  const line = (
    description: string,
    qboAccountId: string,
    qboTaxCodeId: string | null,
    amount: number,
    side: 'debit' | 'credit',
  ) => ({ description, qboAccountId, qboTaxCodeId, amount, side });

  stage({
    object: 'invoice', qboId: '1042', docNumber: 'INV-1042', ...customer('QB-C-12', 'Northgrid Power Corp.'), txnDate: today,
    lines: [line('Protection relay testing', '79', 'TX-12S', 48_000_000, 'credit')],
    taxAmount: 5_760_000, totalAmount: 53_760_000, minutesAgo: 6,
  });
  stage({
    object: 'bill', qboId: '2208', docNumber: 'BILL-2208', ...vendor('QB-V-41', 'Visayas Cable & Conduit Supply'), txnDate: today,
    lines: [line('Crane rental, 3 days', '92', 'TX-12P', 7_500_000, 'debit')],
    taxAmount: 900_000, totalAmount: 8_400_000, minutesAgo: 14,
  });
  stage({
    object: 'payment', qboId: '3311', docNumber: 'PMT-3311', ...customer('QB-C-14', 'Calabarzon Cold Storage Inc.'), txnDate: today,
    lines: [line('Progress billing 2', '35', null, 25_000_000, 'debit')],
    taxAmount: 0, totalAmount: 25_000_000, minutesAgo: 22,
  });
  stage({
    object: 'invoice', qboId: '1041', docNumber: 'INV-1041', ...customer('QB-C-19', 'Bataan Process Utilities'), txnDate: day(-1),
    lines: [line('Boiler controls retrofit, phase 1', '79', 'TX-12S', 91_500_000, 'credit')],
    taxAmount: 10_980_000, totalAmount: 102_480_000, minutesAgo: 41,
  });
  stage({
    object: 'journal', qboId: '4407', docNumber: 'JE-4407', partnerQboId: null, partnerName: null, partnerRole: null, txnDate: day(-1),
    lines: [
      line('Reclass site supplies', '85', null, 3_250_000, 'debit'),
      line('Reclass site supplies', '64', null, 3_205_000, 'credit'),
    ],
    taxAmount: 0, totalAmount: 3_250_000, minutesAgo: 58,
  });
  stage({
    object: 'bill', qboId: '2207', docNumber: 'BILL-2207', ...vendor('QB-V-44', 'Harbor Freight Forwarders'), txnDate: day(-2),
    lines: [line('Zero-rated import freight', '86', 'TX-0P', 11_800_000, 'debit')],
    taxAmount: 0, totalAmount: 11_800_000, minutesAgo: 75,
  });
  stage({
    object: 'bill', qboId: '2199', docNumber: 'BILL-2199', ...vendor('QB-V-41', 'Visayas Cable & Conduit Supply'), txnDate: day(-75),
    lines: [line('Late billing, conduit fittings', '85', 'TX-12P', 2_400_000, 'debit')],
    taxAmount: 288_000, totalAmount: 2_688_000, minutesAgo: 92,
  });
  stage(
    {
      object: 'bill', qboId: '2206', docNumber: 'BILL-2206', ...vendor('QB-V-57', 'Kalayaan Scaffolding Rentals'), txnDate: day(-1),
      lines: [line('Scaffolding rental, October', '86', 'TX-12P', 5_200_000, 'debit')],
      taxAmount: 624_000, totalAmount: 5_824_000, minutesAgo: 120,
    },
    { status: 'failed', code: 'VALIDATION_PARTNER', message: 'Kalayaan Scaffolding Rentals does not exist in SAP. Create the business partner, then post.', tries: 2 },
  );
  stage(
    {
      object: 'invoice', qboId: '1040', docNumber: 'INV-1040', ...customer('QB-C-14', 'Calabarzon Cold Storage Inc.'), txnDate: day(-1),
      lines: [line('Refrigeration PLC upgrade', '79', 'TX-12S', 62_000_000, 'credit')],
      taxAmount: 7_440_000, totalAmount: 69_440_000, minutesAgo: 150,
    },
    { status: 'failed', code: 'SAP_UNREACHABLE', message: 'SAP did not respond (503 Service Unavailable).', tries: 3 },
  );
  const synced = { status: 'synced' } as const;
  stage({
    object: 'payment', qboId: '3310', docNumber: 'PMT-3310', ...customer('QB-C-12', 'Northgrid Power Corp.'), txnDate: day(-1),
    lines: [line('INV-1038 settlement', '35', null, 44_800_000, 'debit')], taxAmount: 0, totalAmount: 44_800_000, minutesAgo: 185,
  }, synced);
  stage({
    object: 'journal', qboId: '4406', docNumber: 'JE-4406', partnerQboId: null, partnerName: null, partnerRole: null, txnDate: day(-2),
    lines: [line('Payroll accrual', '67', null, 138_000_000, 'debit'), line('Payroll accrual', '31', null, 138_000_000, 'credit')],
    taxAmount: 0, totalAmount: 138_000_000, minutesAgo: 240,
  }, synced);
  stage({
    object: 'invoice', qboId: '1039', docNumber: 'INV-1039', ...customer('QB-C-12', 'Northgrid Power Corp.'), txnDate: day(-2),
    lines: [line('Substation maintenance, Q4', '79', 'TX-12S', 72_500_000, 'credit')], taxAmount: 8_700_000, totalAmount: 81_200_000, minutesAgo: 310,
  }, synced);
  stage({
    object: 'bill', qboId: '2205', docNumber: 'BILL-2205', ...vendor('QB-V-41', 'Visayas Cable & Conduit Supply'), txnDate: day(-2),
    lines: [line('Cable tray and fittings', '85', 'TX-12P', 15_600_000, 'debit')], taxAmount: 1_872_000, totalAmount: 17_472_000, minutesAgo: 355,
  }, synced);
  stage({
    object: 'invoice', qboId: '1038', docNumber: 'INV-1038', ...customer('QB-C-12', 'Northgrid Power Corp.'), txnDate: day(-3),
    lines: [line('Relay panel supply', '80', 'TX-12S', 40_000_000, 'credit')], taxAmount: 4_800_000, totalAmount: 44_800_000, minutesAgo: 1480,
  }, synced);
  stage({
    object: 'bill', qboId: '2204', docNumber: 'BILL-2204', ...vendor('QB-V-44', 'Harbor Freight Forwarders'), txnDate: day(-3),
    lines: [line('Inland haulage', '86', 'TX-12P', 4_100_000, 'debit')], taxAmount: 492_000, totalAmount: 4_592_000, minutesAgo: 1530,
  }, synced);
  stage({
    object: 'payment', qboId: '3309', docNumber: 'PMT-3309', ...customer('QB-C-14', 'Calabarzon Cold Storage Inc.'), txnDate: day(-3),
    lines: [line('Progress billing 1', '35', null, 25_000_000, 'debit')], taxAmount: 0, totalAmount: 25_000_000, minutesAgo: 1610,
  }, synced);

  // ── Czeth ──────────────────────────────────────────────────────────────
  const timeRecords: TimeRecord[] = [];
  const overtimeRecords: OvertimeRecord[] = [];
  const leaveRecords: LeaveRecord[] = [];

  EMPLOYEES.forEach((employee, employeeIndex) => {
    const unlinked = employee.sapPersonnelNumber === null;
    const depth = employeeIndex === 0 ? 14 : unlinked ? 4 : 9;
    for (let offset = 1; offset <= depth; offset++) {
      const workDate = day(-offset);
      if (!isWeekday(workDate)) continue;
      const [timeIn, lunchOut, lunchIn, timeOut] = RAW_SHIFTS[(offset + employeeIndex) % RAW_SHIFTS.length]!;
      const record: TimeRecord = {
        id: `TR-${employee.employeeId}-${workDate}`,
        employeeId: employee.employeeId,
        workDate,
        timeIn: normalizePunch(workDate, timeIn),
        lunchOut: normalizePunch(workDate, lunchOut),
        lunchIn: normalizePunch(workDate, lunchIn),
        timeOut: normalizePunch(workDate, timeOut),
      };
      timeRecords.push(record);
      log(
        {
          idempotencyKey: `czeth:${employee.employeeId}:${workDate}:DAY`,
          source: 'czeth',
          object: 'time-event',
          sourceRef: record.id,
          summary: `Daily time events, ${employee.employeeId}`,
          payload: {
            PersonnelNumber: employee.sapPersonnelNumber,
            Infotype: '2011',
            WorkDate: workDate,
            CostCenter: employee.costCenter,
            Events: { P10: record.timeIn, P15: record.lunchOut, P25: record.lunchIn, P20: record.timeOut },
          },
        },
        unlinked ? 'failed' : inLock(workDate) ? 'pending' : 'synced',
        offset * 1440 - 400 + employeeIndex * 3,
        unlinked
          ? { code: 'PERNR_NOT_FOUND', message: `${employee.employeeId} is not linked to an SAP personnel number.` }
          : undefined,
      );
    }
  });

  function overtime(employeeId: string, offset: number, from: string, to: string, reason: string, status?: SyncStatus) {
    const workDate = day(offset);
    const record: OvertimeRecord = {
      id: `OT-${employeeId}-${workDate}`,
      employeeId,
      workDate,
      start: normalizePunch(workDate, from)!,
      end: normalizePunch(workDate, to)!,
      reason,
    };
    overtimeRecords.push(record);
    if (status) {
      log(
        {
          idempotencyKey: `czeth:${employeeId}:ot:${record.id}`,
          source: 'czeth',
          object: 'overtime',
          sourceRef: record.id,
          summary: `Overtime, ${employeeId}`,
          payload: { Infotype: '2005', WorkDate: workDate, StartTimestamp: record.start, EndTimestamp: record.end, Reason: reason },
        },
        status,
        -offset * 1440 - 300,
      );
    }
  }
  function leave(employeeId: string, offset: number, days: number, leaveType: string, reason: string, status?: SyncStatus) {
    const record: LeaveRecord = {
      id: `LV-${employeeId}-${day(offset)}`,
      employeeId,
      leaveType,
      from: day(offset),
      to: day(offset + days - 1),
      days,
      reason,
    };
    leaveRecords.push(record);
    if (status) {
      log(
        {
          idempotencyKey: `czeth:${employeeId}:leave:${record.id}`,
          source: 'czeth',
          object: 'leave',
          sourceRef: record.id,
          summary: `${leaveType}, ${employeeId}`,
          payload: { Infotype: '2001', AbsenceType: leaveType, StartDate: record.from, EndDate: record.to, Days: days },
        },
        status,
        Math.max(10, -offset * 1440 - 200),
      );
    }
  }
  overtime('EISSS-1304-0001', -2, '17:30', '20:00', 'Panel energization support');
  overtime('EISSS-1304-0001', -7, '17:30', '19:30', 'Client walkthrough', 'pending');
  overtime('EISSS-1304-0001', -12, '17:30', '21:00', 'Shutdown works', 'synced');
  overtime('EISSS-1911-0037', -3, '18:00', '22:00', 'Emergency feeder repair', 'synced');
  leave('EISSS-1304-0001', -20, 1, 'Sick leave', 'Medical consultation', 'synced');
  leave('EISSS-1304-0001', 12, 2, 'Vacation leave', 'Family trip');
  leave('EISSS-1507-0014', -18, 1, 'Emergency leave', 'Household emergency', 'synced');

  const months = [0, -31, -62, -93].map((offset) => day(offset).slice(0, 7));
  const currentMonth = today.slice(0, 7);
  const previousMonth = shiftDate(`${currentMonth}-01`, -1).slice(0, 7);

  const heartbeats = (base: number) => Array.from({ length: 24 }, (_, i) => base + ((i * 37) % 71));
  const lastHeartbeatAt = now.toISOString();

  const state: HubState = {
    schemaVersion: 1,
    sapTarget: 'B1',
    payrollLock,
    connections: [
      { id: 'sap', simulatedOutage: false, heartbeats: heartbeats(120), lastHeartbeatAt, tokenExpiresAt: null },
      { id: 'quickbooks', simulatedOutage: false, heartbeats: heartbeats(168), lastHeartbeatAt, tokenExpiresAt: at(-43) },
      { id: 'czeth', simulatedOutage: false, heartbeats: heartbeats(94), lastHeartbeatAt, tokenExpiresAt: null },
    ],
    transactions: transactions.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    sapDocuments,
    nextSapDocument,
    glAccounts: [
      { code: '110100', name: 'Cash in Bank', kind: 'balance-sheet' },
      { code: '115100', name: 'Input VAT', kind: 'balance-sheet' },
      { code: '120100', name: 'Accounts Receivable, Trade', kind: 'balance-sheet' },
      { code: '160100', name: 'Construction Equipment', kind: 'balance-sheet' },
      { code: '210100', name: 'Accounts Payable, Trade', kind: 'balance-sheet' },
      { code: '215100', name: 'Output VAT', kind: 'balance-sheet' },
      { code: '221000', name: 'Accrued Salaries', kind: 'balance-sheet' },
      { code: '410100', name: 'Service Revenue', kind: 'profit-loss' },
      { code: '410200', name: 'Equipment Sales', kind: 'profit-loss' },
      { code: '510100', name: 'Project Materials', kind: 'profit-loss' },
      { code: '510200', name: 'Subcontract Services', kind: 'profit-loss' },
      { code: '510300', name: 'Equipment Rental', kind: 'profit-loss' },
      { code: '610100', name: 'Salaries and Wages', kind: 'profit-loss' },
      { code: '620100', name: 'Site and Office Supplies', kind: 'profit-loss' },
      { code: '630100', name: 'Utilities', kind: 'profit-loss' },
    ],
    costCenters: [
      { code: 'CC-1000', name: 'Corporate', owner: 'Office of the President' },
      { code: 'CC-2100', name: 'Engineering', owner: 'Engineering Manager' },
      { code: 'CC-2200', name: 'Field Operations', owner: 'Operations Manager' },
      { code: 'CC-3100', name: 'Procurement', owner: 'Procurement Manager' },
      { code: 'CC-4100', name: 'Finance', owner: 'Finance Manager' },
      { code: 'CC-5100', name: 'Human Resources', owner: 'HR Manager' },
    ],
    sapTaxCodes: [
      { code: 'OVAT-N', name: 'Output VAT, standard', ratePercent: 12 },
      { code: 'OVAT-Z', name: 'Output VAT, zero-rated', ratePercent: 0 },
      { code: 'IVAT-N', name: 'Input VAT, standard', ratePercent: 12 },
      { code: 'IVAT-Z', name: 'Input VAT, zero-rated', ratePercent: 0 },
      { code: 'IVAT-E', name: 'VAT exempt purchases', ratePercent: 0 },
    ],
    businessPartners: [
      { code: 'C00012', name: 'Northgrid Power Corp.', role: 'customer', quickbooksId: 'QB-C-12', blocked: false },
      { code: 'C00014', name: 'Calabarzon Cold Storage Inc.', role: 'customer', quickbooksId: 'QB-C-14', blocked: false },
      { code: 'C00017', name: 'Laguna Semicon Park', role: 'customer', quickbooksId: 'QB-C-17', blocked: true },
      { code: 'V00041', name: 'Visayas Cable & Conduit Supply', role: 'vendor', quickbooksId: 'QB-V-41', blocked: false },
      { code: 'V00044', name: 'Harbor Freight Forwarders', role: 'vendor', quickbooksId: 'QB-V-44', blocked: false },
      { code: 'V00049', name: 'Metro Safety Gear Trading', role: 'vendor', quickbooksId: 'QB-V-49', blocked: false },
    ],
    postingPeriods: [...new Set([currentMonth, previousMonth, ...months])]
      .sort()
      .reverse()
      .map((period) => ({ period, open: period === currentMonth || period === previousMonth })),
    accountMappings: [
      { qboAccountId: '35', qboAccountName: 'Checking', qboAccountType: 'Bank', glAccount: '110100', costCenter: null },
      { qboAccountId: '84', qboAccountName: 'Accounts Receivable (A/R)', qboAccountType: 'Accounts receivable', glAccount: '120100', costCenter: null },
      { qboAccountId: '33', qboAccountName: 'Accounts Payable (A/P)', qboAccountType: 'Accounts payable', glAccount: '210100', costCenter: null },
      { qboAccountId: '31', qboAccountName: 'Payroll Liabilities', qboAccountType: 'Other current liability', glAccount: '221000', costCenter: null },
      { qboAccountId: '79', qboAccountName: 'Sales of Services', qboAccountType: 'Income', glAccount: '410100', costCenter: 'CC-2100' },
      { qboAccountId: '80', qboAccountName: 'Sales of Product', qboAccountType: 'Income', glAccount: '410200', costCenter: 'CC-2100' },
      { qboAccountId: '85', qboAccountName: 'Job Materials', qboAccountType: 'Cost of goods sold', glAccount: '510100', costCenter: 'CC-2200' },
      { qboAccountId: '86', qboAccountName: 'Subcontractors', qboAccountType: 'Cost of goods sold', glAccount: '510200', costCenter: 'CC-2200' },
      { qboAccountId: '92', qboAccountName: 'Equipment Rental', qboAccountType: 'Expense', glAccount: null, costCenter: null },
      { qboAccountId: '67', qboAccountName: 'Payroll Expenses', qboAccountType: 'Expense', glAccount: '610100', costCenter: 'CC-5100' },
      { qboAccountId: '64', qboAccountName: 'Supplies', qboAccountType: 'Expense', glAccount: '620100', costCenter: 'CC-3100' },
      { qboAccountId: '76', qboAccountName: 'Utilities', qboAccountType: 'Expense', glAccount: null, costCenter: null },
    ],
    taxMappings: [
      { qboTaxCodeId: 'TX-12S', qboTaxName: '12% S, sales', ratePercent: 12, sapTaxCode: 'OVAT-N' },
      { qboTaxCodeId: 'TX-0S', qboTaxName: '0% Z, sales', ratePercent: 0, sapTaxCode: 'OVAT-Z' },
      { qboTaxCodeId: 'TX-12P', qboTaxName: '12% S, purchases', ratePercent: 12, sapTaxCode: 'IVAT-N' },
      { qboTaxCodeId: 'TX-0P', qboTaxName: '0% Z, purchases', ratePercent: 0, sapTaxCode: null },
    ],
    staged,
    employees: EMPLOYEES,
    timeRecords,
    overtimeRecords,
    leaveRecords,
  };

  // Logged QuickBooks documents carry the same body a live post would send.
  return {
    ...state,
    transactions: state.transactions.map((tx) => {
      const source = staged.find((item) => item.id === tx.sourceRef);
      return source ? { ...tx, payload: buildFinancialPayload(source, state) } : tx;
    }),
  };
}
