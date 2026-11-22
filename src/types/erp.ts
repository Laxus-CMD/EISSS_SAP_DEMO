/** Domain model for the hub. Runtime counterparts live in ./schemas.ts. */

/** UTC ISO-8601 instant, e.g. 2026-11-22T00:02:11.000Z */
export type IsoTimestamp = string;
/** Calendar day in Asia/Manila, YYYY-MM-DD */
export type IsoDate = string;
/** Money is held as integer centavos so validation never compares floats. */
export type Centavos = number;

// ─── Integration middleware ────────────────────────────────────────────────

export type SapTarget = 'B1' | 'S4';
export type SyncStatus = 'synced' | 'pending' | 'failed';
export type PendingReason = 'payroll-lock' | 'in-flight';
export type SourceSystem = 'quickbooks' | 'czeth';
export type ConnectionId = 'sap' | 'quickbooks' | 'czeth';

export interface Connection {
  id: ConnectionId;
  simulatedOutage: boolean;
  /** Last heartbeats, oldest first. `null` marks a failed beat. */
  heartbeats: (number | null)[];
  lastHeartbeatAt: IsoTimestamp | null;
  /** OAuth access-token expiry. QuickBooks only. */
  tokenExpiresAt: IsoTimestamp | null;
}

export type TransactionObject =
  | 'invoice'
  | 'bill'
  | 'payment'
  | 'journal'
  | 'time-event'
  | 'overtime'
  | 'leave';

export interface SyncAttempt {
  at: IsoTimestamp;
  outcome: 'synced' | 'pending' | 'failed';
  code: string;
  message: string;
}

export interface IntegrationTransaction {
  id: string;
  idempotencyKey: string;
  source: SourceSystem;
  object: TransactionObject;
  /** Id of the staged transaction, time record, overtime or leave record. */
  sourceRef: string;
  summary: string;
  status: SyncStatus;
  pendingReason: PendingReason | null;
  payload: Record<string, unknown>;
  sapDocument: string | null;
  attempts: SyncAttempt[];
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
}

export interface SapDocument {
  documentNumber: string;
  idempotencyKey: string;
  endpoint: string;
  postedAt: IsoTimestamp;
}

export interface PayrollLock {
  active: boolean;
  from: IsoDate;
  to: IsoDate;
}

// ─── SAP master data ───────────────────────────────────────────────────────

export interface GlAccount {
  code: string;
  name: string;
  kind: 'balance-sheet' | 'profit-loss';
}

export interface CostCenter {
  code: string;
  name: string;
  owner: string;
}

export interface SapTaxCode {
  code: string;
  name: string;
  ratePercent: number;
}

export interface BusinessPartner {
  code: string;
  name: string;
  role: 'customer' | 'vendor';
  quickbooksId: string;
  blocked: boolean;
}

export interface PostingPeriod {
  /** YYYY-MM */
  period: string;
  open: boolean;
}

// ─── QuickBooks → SAP FI/CO ────────────────────────────────────────────────

export interface AccountMapping {
  qboAccountId: string;
  qboAccountName: string;
  qboAccountType: string;
  glAccount: string | null;
  costCenter: string | null;
}

export interface TaxMapping {
  qboTaxCodeId: string;
  qboTaxName: string;
  ratePercent: number;
  sapTaxCode: string | null;
}

export type FinancialObject = 'invoice' | 'bill' | 'payment' | 'journal';

export interface StagedLine {
  description: string;
  qboAccountId: string;
  qboTaxCodeId: string | null;
  amount: Centavos;
  side: 'debit' | 'credit';
}

export interface StagedTransaction {
  id: string;
  object: FinancialObject;
  qboId: string;
  syncToken: number;
  docNumber: string;
  /** QuickBooks customer/vendor id. Journals have no partner. */
  partnerQboId: string | null;
  partnerName: string | null;
  partnerRole: 'customer' | 'vendor' | null;
  txnDate: IsoDate;
  lines: StagedLine[];
  taxAmount: Centavos;
  totalAmount: Centavos;
  receivedAt: IsoTimestamp;
}

export type ValidationCheckId =
  | 'schema'
  | 'partner'
  | 'accounts'
  | 'cost-center'
  | 'tax'
  | 'balance'
  | 'period';

export interface ValidationCheck {
  id: ValidationCheckId;
  label: string;
  passed: boolean;
  detail: string;
}

// ─── Czeth HR → SAP HCM / PT ───────────────────────────────────────────────

export interface GovernmentInfo {
  sss: string;
  philHealth: string;
  pagIbig: string;
  tin: string;
}

export interface Employee {
  employeeId: string;
  /** Name parts exactly as Czeth delivers them; sanitise before display. */
  rawFirstName: string;
  rawMiddleName: string;
  rawLastName: string;
  email: string;
  birthdate: IsoDate;
  gender: string;
  maritalStatus: string;
  position: string;
  department: string;
  costCenter: string;
  government: GovernmentInfo;
  /** SAP HCM personnel number (PERNR). Null until linked. */
  sapPersonnelNumber: string | null;
}

export type PunchKind = 'punch-in' | 'break-out' | 'break-in' | 'punch-out';
export type PunchField = 'timeIn' | 'lunchOut' | 'lunchIn' | 'timeOut';

export interface TimeRecord {
  id: string;
  employeeId: string;
  workDate: IsoDate;
  timeIn: IsoTimestamp | null;
  lunchOut: IsoTimestamp | null;
  lunchIn: IsoTimestamp | null;
  timeOut: IsoTimestamp | null;
}

export interface OvertimeRecord {
  id: string;
  employeeId: string;
  workDate: IsoDate;
  start: IsoTimestamp;
  end: IsoTimestamp;
  reason: string;
}

export interface LeaveRecord {
  id: string;
  employeeId: string;
  leaveType: string;
  from: IsoDate;
  to: IsoDate;
  days: number;
  reason: string;
}

/** Per-row badge, derived from the row's transactions in the hub log. */
export type PtRowStatus = SyncStatus | 'payroll-lock' | 'active' | 'not-sent';

// ─── Aggregate state ───────────────────────────────────────────────────────

export interface HubState {
  schemaVersion: 1;
  sapTarget: SapTarget;
  payrollLock: PayrollLock;
  connections: Connection[];
  transactions: IntegrationTransaction[];
  sapDocuments: SapDocument[];
  nextSapDocument: number;
  glAccounts: GlAccount[];
  costCenters: CostCenter[];
  sapTaxCodes: SapTaxCode[];
  businessPartners: BusinessPartner[];
  postingPeriods: PostingPeriod[];
  accountMappings: AccountMapping[];
  taxMappings: TaxMapping[];
  staged: StagedTransaction[];
  employees: Employee[];
  timeRecords: TimeRecord[];
  overtimeRecords: OvertimeRecord[];
  leaveRecords: LeaveRecord[];
}
