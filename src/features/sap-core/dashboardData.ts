/** Fictional dashboard data. Names, email and figures do not describe real people or projects. */
export const SIGNED_IN_USER = { name: 'Demo User', email: 'demo.user@example.com' };

export const PROJECTS = {
  total: 84,
  health: 'Critical',
  completionRate: 57,
  completionTarget: 70,
  highPriorityIssues: 5,
  overdue: 9,
  budgetUtilization: 74,
  budgetNote: 'P103.2M spent of P140.0M planned',
};

export const DISTRIBUTION = [
  { label: 'Planned', count: 10, percent: 12, fill: 'bg-slate-400', chip: 'slate' },
  { label: 'In Progress', count: 26, percent: 31, fill: 'bg-blue-500', chip: 'blue' },
  { label: 'Completed', count: 48, percent: 57, fill: 'bg-emerald-500', chip: 'emerald' },
  { label: 'Cancelled', count: 0, percent: 0, fill: 'bg-rose-500', chip: 'rose' },
] as const;

export const RISK = [
  { label: 'High', count: 5, percent: 6, fill: 'bg-red-500' },
  { label: 'Medium', count: 70, percent: 83, fill: 'bg-amber-500' },
  { label: 'Low', count: 9, percent: 11, fill: 'bg-slate-400' },
];

export const BURN = [
  { label: 'CapEx', spend: 'P42.0M / P50.0M', percent: 84, fill: 'bg-indigo-500' },
  { label: 'OpEx', spend: 'P61.2M / P90.0M', percent: 68, fill: 'bg-violet-500' },
];

export const BUDGET_TOTALS = { budget: 'P140.0M', expenditure: 'P103.2M', variance: 'P36.8M' };

export interface WorkloadRow {
  name: string;
  projects: number;
  tasks: number;
  bandwidth: number;
}

const row = (name: string, projects: number, tasks = 0, bandwidth = 100): WorkloadRow => ({
  name,
  projects,
  tasks,
  bandwidth,
});

export const MANAGERS: WorkloadRow[] = [
  row('SAMPLE MANAGER A', 8),
  row('SAMPLE MANAGER B', 14, 2),
  row('SAMPLE MANAGER C', 11),
  row('SAMPLE MANAGER D', 17, 1),
];

export const LEADS: WorkloadRow[] = [
  row('SAMPLE LEAD A', 8),
  row('SAMPLE LEAD B', 5),
  row('SAMPLE LEAD C', 14, 2),
  row('SAMPLE LEAD D', 11),
  row('SAMPLE LEAD E', 17, 1),
  row('SAMPLE LEAD F', 5),
  row('SAMPLE LEAD G', 6),
  row('SAMPLE LEAD H', 3, 0, 90),
  row('SAMPLE LEAD I', 3, 0, 90),
  row('SAMPLE LEAD J', 2, 0, 60),
  row('SAMPLE LEAD K', 2, 0, 60),
];
