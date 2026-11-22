import { z } from 'zod';
import type * as Erp from './erp';

/**
 * Each schema is annotated with its interface from ./erp, so the two cannot
 * drift apart without a compile error.
 */
const isoTimestamp = z.iso.datetime();
const isoDate = z.iso.date();
const centavos = z.int();
const syncStatus = z.enum(['synced', 'pending', 'failed']);

export const connectionSchema: z.ZodType<Erp.Connection> = z.object({
  id: z.enum(['sap', 'quickbooks', 'czeth']),
  simulatedOutage: z.boolean(),
  heartbeats: z.array(z.number().nullable()),
  lastHeartbeatAt: isoTimestamp.nullable(),
  tokenExpiresAt: isoTimestamp.nullable(),
});

export const transactionSchema: z.ZodType<Erp.IntegrationTransaction> = z.object({
  id: z.string(),
  idempotencyKey: z.string().min(1),
  source: z.enum(['quickbooks', 'czeth']),
  object: z.enum(['invoice', 'bill', 'payment', 'journal', 'time-event', 'overtime', 'leave']),
  sourceRef: z.string(),
  summary: z.string(),
  status: syncStatus,
  pendingReason: z.enum(['payroll-lock', 'in-flight']).nullable(),
  payload: z.record(z.string(), z.unknown()),
  sapDocument: z.string().nullable(),
  attempts: z.array(
    z.object({ at: isoTimestamp, outcome: syncStatus, code: z.string(), message: z.string() }),
  ),
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
});

export const stagedTransactionSchema: z.ZodType<Erp.StagedTransaction> = z.object({
  id: z.string(),
  object: z.enum(['invoice', 'bill', 'payment', 'journal']),
  qboId: z.string().min(1),
  syncToken: z.int().nonnegative(),
  docNumber: z.string().min(1),
  partnerQboId: z.string().nullable(),
  partnerName: z.string().nullable(),
  partnerRole: z.enum(['customer', 'vendor']).nullable(),
  txnDate: isoDate,
  lines: z
    .array(
      z.object({
        description: z.string(),
        qboAccountId: z.string().min(1),
        qboTaxCodeId: z.string().nullable(),
        amount: centavos.positive(),
        side: z.enum(['debit', 'credit']),
      }),
    )
    .min(1),
  taxAmount: centavos.nonnegative(),
  totalAmount: centavos.positive(),
  receivedAt: isoTimestamp,
});

export const accountMappingInput = z.object({
  qboAccountId: z.string().min(1),
  glAccount: z.string().min(1, 'Choose a GL account.'),
  costCenter: z.string().nullable(),
});

export const taxMappingInput = z.object({
  qboTaxCodeId: z.string().min(1),
  sapTaxCode: z.string().min(1, 'Choose an SAP tax code.'),
});

export const personnelNumberInput = z
  .string()
  .regex(/^\d{8}$/, 'An SAP personnel number is exactly 8 digits.');

export const employeeSchema: z.ZodType<Erp.Employee> = z.object({
  employeeId: z.string().regex(/^EISSS-\d{4}-\d{4}$/),
  rawFirstName: z.string(),
  rawMiddleName: z.string(),
  rawLastName: z.string(),
  email: z.email(),
  birthdate: isoDate,
  gender: z.string(),
  maritalStatus: z.string(),
  position: z.string(),
  department: z.string(),
  costCenter: z.string(),
  government: z.object({ sss: z.string(), philHealth: z.string(), pagIbig: z.string(), tin: z.string() }),
  sapPersonnelNumber: z.string().nullable(),
});

export const timeRecordSchema: z.ZodType<Erp.TimeRecord> = z.object({
  id: z.string(),
  employeeId: z.string(),
  workDate: isoDate,
  timeIn: isoTimestamp.nullable(),
  lunchOut: isoTimestamp.nullable(),
  lunchIn: isoTimestamp.nullable(),
  timeOut: isoTimestamp.nullable(),
});

export const overtimeRecordSchema: z.ZodType<Erp.OvertimeRecord> = z.object({
  id: z.string(),
  employeeId: z.string(),
  workDate: isoDate,
  start: isoTimestamp,
  end: isoTimestamp,
  reason: z.string(),
});

export const leaveRecordSchema: z.ZodType<Erp.LeaveRecord> = z.object({
  id: z.string(),
  employeeId: z.string(),
  leaveType: z.string(),
  from: isoDate,
  to: isoDate,
  days: z.number(),
  reason: z.string(),
});

export const hubStateSchema: z.ZodType<Erp.HubState> = z.object({
  schemaVersion: z.literal(1),
  sapTarget: z.enum(['B1', 'S4']),
  payrollLock: z.object({ active: z.boolean(), from: isoDate, to: isoDate }),
  connections: z.array(connectionSchema),
  transactions: z.array(transactionSchema),
  sapDocuments: z.array(
    z.object({
      documentNumber: z.string(),
      idempotencyKey: z.string(),
      endpoint: z.string(),
      postedAt: isoTimestamp,
    }),
  ),
  nextSapDocument: z.int(),
  glAccounts: z.array(
    z.object({ code: z.string(), name: z.string(), kind: z.enum(['balance-sheet', 'profit-loss']) }),
  ),
  costCenters: z.array(z.object({ code: z.string(), name: z.string(), owner: z.string() })),
  sapTaxCodes: z.array(z.object({ code: z.string(), name: z.string(), ratePercent: z.number() })),
  businessPartners: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      role: z.enum(['customer', 'vendor']),
      quickbooksId: z.string(),
      blocked: z.boolean(),
    }),
  ),
  postingPeriods: z.array(z.object({ period: z.string(), open: z.boolean() })),
  accountMappings: z.array(
    z.object({
      qboAccountId: z.string(),
      qboAccountName: z.string(),
      qboAccountType: z.string(),
      glAccount: z.string().nullable(),
      costCenter: z.string().nullable(),
    }),
  ),
  taxMappings: z.array(
    z.object({
      qboTaxCodeId: z.string(),
      qboTaxName: z.string(),
      ratePercent: z.number(),
      sapTaxCode: z.string().nullable(),
    }),
  ),
  staged: z.array(stagedTransactionSchema),
  employees: z.array(employeeSchema),
  timeRecords: z.array(timeRecordSchema),
  overtimeRecords: z.array(overtimeRecordSchema),
  leaveRecords: z.array(leaveRecordSchema),
});
