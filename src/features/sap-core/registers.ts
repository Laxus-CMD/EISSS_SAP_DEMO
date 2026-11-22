import { formatPeso, formatPesoCompact } from '@/shared/lib/format';
import { sanitizeName } from '@/shared/lib/names';
import { formatDate, shiftDate, toWorkDate } from '@/shared/lib/time';
import type { HubState } from '@/types/erp';
import { SAMPLE_PROJECTS } from './sampleProjects';

/**
 * Read-only registers for the remaining EISSS menu entries. SAP master data
 * comes from the live hub state; everything else is sample rows.
 */
export interface Register {
  description: string;
  columns: string[];
  /** Index of the column shown as a status pill, if any. */
  statusColumn?: number;
  rows: string[][];
}

const today = toWorkDate(new Date());
const date = (offset: number) => formatDate(shiftDate(today, offset));
const peso = (pesos: number) => formatPeso(pesos * 100);
const [p1, p2, p3, p4, p5] = SAMPLE_PROJECTS.map((project) => project.code);

const documents = (
  prefix: string,
  rows: [subject: string, project: string | undefined, amount: number, offset: number, status: string][],
): Pick<Register, 'columns' | 'rows' | 'statusColumn'> => ({
  columns: ['Reference', 'Description', 'Project', 'Amount', 'Date', 'Status'],
  statusColumn: 5,
  rows: rows.map(([subject, project, amount, offset, status], index) => [
    `${prefix}-${3021 + index}`,
    subject,
    project ?? '',
    peso(amount),
    date(offset),
    status,
  ]),
});

const SAMPLE: Record<string, Register> = {
  'my-tasks': {
    description: 'Tasks assigned to you',
    columns: ['Task', 'Project', 'Due', 'Status'],
    statusColumn: 3,
    rows: [
      ['Approve relay test report', p1!, date(2), 'In Progress'],
      ['Review PLC I/O list', p2!, date(4), 'Planned'],
      ['Sign off boiler punch list', p3!, date(-1), 'Overdue'],
      ['Close out feeder maintenance', p5!, date(-12), 'Completed'],
    ],
  },
  'cost-approvals': {
    description: 'Cost entries waiting for approval',
    ...documents('CE', [
      ['Site mobilisation', p1, 84_500, -1, 'For Approval'],
      ['Calibration services', p2, 46_200, -2, 'For Approval'],
      ['Consumables', p3, 12_750, -3, 'For Approval'],
    ]),
  },
  projects: {
    description: 'All projects',
    columns: ['Code', 'Project', 'Client', 'Priority', 'Start', 'End', 'Budget', 'Status'],
    statusColumn: 7,
    rows: SAMPLE_PROJECTS.map((p) => [p.code, p.name, p.client, p.priority, formatDate(p.start), formatDate(p.end), formatPesoCompact(p.budget), p.status]),
  },
  'project-tasks': {
    description: 'Tasks across all projects',
    columns: ['Task', 'Project', 'Owner role', 'Due', 'Status'],
    statusColumn: 4,
    rows: [
      ['Relay settings calculation', p1!, 'Protection engineer', date(5), 'In Progress'],
      ['Panel wiring check', p1!, 'Field technician', date(9), 'Planned'],
      ['PLC program FAT', p2!, 'Controls engineer', date(12), 'In Progress'],
      ['Loop checks', p3!, 'Field technician', date(-4), 'Overdue'],
      ['Final documentation', p5!, 'Document controller', date(-15), 'Completed'],
    ],
  },
  'cost-entries': {
    description: 'Costs booked to projects',
    ...documents('CE', [
      ['Site mobilisation', p1, 84_500, -1, 'For Approval'],
      ['Relay test set rental', p1, 65_000, -4, 'Approved'],
      ['Fuel and transport', p3, 18_940, -6, 'Approved'],
      ['Duplicate fuel claim', p3, 18_940, -6, 'Rejected'],
    ]),
  },
  'purchase-requisitions': {
    description: 'Requests raised by project teams',
    ...documents('PR', [
      ['XLPE cable, 3C x 95 sqmm', p1, 187_500, -2, 'For Approval'],
      ['PLC I/O modules', p2, 342_000, -5, 'Approved'],
      ['Pressure transmitters', p3, 128_400, -9, 'Approved'],
    ]),
  },
  'purchase-orders': {
    description: 'Orders issued to vendors',
    ...documents('PO', [
      ['Visayas Cable & Conduit Supply', p1, 187_500, -1, 'Planned'],
      ['Metro Safety Gear Trading', p2, 54_300, -7, 'In Progress'],
      ['Harbor Freight Forwarders', p3, 41_000, -14, 'Completed'],
    ]),
  },
  'payment-requests': {
    description: 'Requests for payment',
    ...documents('RFP', [
      ['Crane rental, 3 days', p1, 84_000, -1, 'For Approval'],
      ['Inland haulage', p3, 45_920, -5, 'Approved'],
      ['Safety gear', p2, 54_300, -8, 'Completed'],
    ]),
  },
  'cash-advances': {
    description: 'Advances and their liquidation',
    ...documents('CA', [
      ['Field allowance, Bataan', p3, 25_000, -3, 'In Progress'],
      ['Site petty cash', p1, 15_000, -10, 'Completed'],
      ['Permit fees', p4, 8_500, -2, 'For Approval'],
    ]),
  },
  milestones: {
    description: 'Billing milestones',
    ...documents('MS', [
      ['Design approval, 30%', p2, 2_580_000, -21, 'Completed'],
      ['Equipment delivery, 40%', p2, 3_440_000, 6, 'In Progress'],
      ['Commissioning, 30%', p2, 2_580_000, 38, 'Planned'],
    ]),
  },
  'material-requests': {
    description: 'Materials requested from stock',
    columns: ['Reference', 'Material', 'Quantity', 'Project', 'Needed by', 'Status'],
    statusColumn: 5,
    rows: [
      ['MR-1180', 'Cable lug, 95 sqmm', '120 pcs', p1!, date(3), 'For Approval'],
      ['MR-1179', 'DIN rail, 35 mm', '40 m', p2!, date(5), 'Approved'],
      ['MR-1178', 'Conduit, 25 mm IMC', '60 lengths', p3!, date(-2), 'Completed'],
    ],
  },
  'material-usages': {
    description: 'Materials consumed per project',
    columns: ['Project', 'Material', 'Issued', 'Used', 'Returned'],
    rows: [
      [p1!, 'Cable lug, 95 sqmm', '80 pcs', '74 pcs', '6 pcs'],
      [p2!, 'DIN rail, 35 mm', '30 m', '28 m', '2 m'],
      [p3!, 'Conduit, 25 mm IMC', '60 lengths', '60 lengths', '0'],
    ],
  },
  'project-comparison': {
    description: 'Budget, spend and progress side by side',
    columns: ['Project', 'Budget', 'Spent', 'Budget used', 'Progress'],
    rows: SAMPLE_PROJECTS.map((p) => [p.name, formatPesoCompact(p.budget), formatPesoCompact(p.spent), `${Math.round((p.spent / p.budget) * 100)}%`, `${p.progress}%`]),
  },
  'variance-reports': {
    description: 'Planned against actual spend to date',
    columns: ['Project', 'Planned to date', 'Actual', 'Variance', 'Status'],
    statusColumn: 4,
    rows: SAMPLE_PROJECTS.filter((p) => p.progress > 0).map((p) => {
      const planned = Math.round(p.budget * (p.progress / 100));
      return [p.name, formatPesoCompact(planned), formatPesoCompact(p.spent), formatPesoCompact(planned - p.spent), 'Under budget'];
    }),
  },
  'sales-reports': {
    description: 'Invoiced sales by client',
    columns: ['Client', 'Invoices', 'Invoiced', 'Collected'],
    rows: [
      ['Northgrid Power Corp.', '3', peso(1_797_600), peso(448_000)],
      ['Calabarzon Cold Storage Inc.', '1', peso(694_400), peso(250_000)],
      ['Bataan Process Utilities', '1', peso(1_024_800), peso(0)],
    ],
  },
  users: {
    description: 'Workspace accounts',
    columns: ['Account', 'Role', 'Last sign-in', 'Status'],
    statusColumn: 3,
    rows: [
      ['finance.lead@example.com', 'Finance', date(0), 'Active'],
      ['hr.lead@example.com', 'HR', date(-1), 'Active'],
      ['integration.admin@example.com', 'Integration admin', date(0), 'Active'],
      ['former.user@example.com', 'Viewer', date(-64), 'Inactive'],
    ],
  },
  roles: {
    description: 'What each role can do',
    columns: ['Role', 'Integration hub', 'QuickBooks mapping', 'Government IDs', 'Payroll lock'],
    rows: [
      ['Integration admin', 'Retry and inspect', 'Edit', 'No access', 'View'],
      ['Finance', 'Inspect', 'Edit', 'No access', 'View'],
      ['HR', 'Inspect', 'No access', 'Reveal', 'Edit'],
      ['Viewer', 'View', 'View', 'No access', 'View'],
    ],
  },
  'work-order-categories': {
    description: 'Categories used on work orders',
    columns: ['Code', 'Category', 'Default cost center'],
    rows: [
      ['WO-ELE', 'Electrical', 'CC-2200'],
      ['WO-INS', 'Instrumentation', 'CC-2100'],
      ['WO-CIV', 'Civil works', 'CC-2200'],
    ],
  },
  'work-order-accounts': {
    description: 'GL accounts charged by work orders',
    columns: ['Category', 'GL account', 'Name'],
    rows: [
      ['Electrical', '510100', 'Project Materials'],
      ['Instrumentation', '510100', 'Project Materials'],
      ['Civil works', '510200', 'Subcontract Services'],
    ],
  },
};

export function getRegister(route: string, state: HubState): Register | null {
  const partners = (role: 'customer' | 'vendor'): Register => ({
    description: `SAP ${role} master, linked to QuickBooks`,
    columns: ['SAP code', 'Name', 'QuickBooks ID', 'Status'],
    statusColumn: 3,
    rows: state.businessPartners
      .filter((bp) => bp.role === role)
      .map((bp) => [bp.code, bp.name, bp.quickbooksId, bp.blocked ? 'Blocked' : 'Active']),
  });

  switch (route) {
    case 'cost-centers':
      return {
        description: 'SAP CO cost centers',
        columns: ['Code', 'Name', 'Responsible'],
        rows: state.costCenters.map((c) => [c.code, c.name, c.owner]),
      };
    case 'chart-of-accounts':
      return {
        description: 'SAP general ledger accounts',
        columns: ['GL account', 'Name', 'Type', 'Mapped QuickBooks accounts'],
        rows: state.glAccounts.map((a) => [
          a.code,
          a.name,
          a.kind === 'profit-loss' ? 'Profit and loss' : 'Balance sheet',
          state.accountMappings.filter((m) => m.glAccount === a.code).map((m) => m.qboAccountName).join(', ') || 'None',
        ]),
      };
    case 'customers':
      return partners('customer');
    case 'vendors':
      return partners('vendor');
    case 'employees':
      return {
        description: 'Czeth employees and their SAP personnel numbers',
        columns: ['Employee ID', 'Name', 'Position', 'Cost center', 'SAP personnel no.', 'Status'],
        statusColumn: 5,
        rows: state.employees.map((e) => [
          e.employeeId,
          sanitizeName(e.rawFirstName, e.rawMiddleName, e.rawLastName),
          e.position,
          e.costCenter,
          e.sapPersonnelNumber ?? 'None',
          e.sapPersonnelNumber ? 'Linked' : 'Not linked',
        ]),
      };
    default:
      return SAMPLE[route] ?? null;
  }
}
