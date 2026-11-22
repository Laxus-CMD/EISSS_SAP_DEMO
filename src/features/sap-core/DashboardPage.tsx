import { Activity, CircleCheck, PhilippinePeso, TrendingDown, TriangleAlert, Users, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card, CardHeader, Meter, Pill } from '@/shared/components/ui';
import { cx } from '@/shared/lib/format';
import { BUDGET_TOTALS, BURN, DISTRIBUTION, LEADS, MANAGERS, PROJECTS, RISK, type WorkloadRow } from './dashboardData';

function Kpi({
  label,
  icon: Icon,
  iconClass = 'text-faint',
  children,
}: {
  label: string;
  icon: LucideIcon;
  iconClass?: string;
  children: ReactNode;
}) {
  return (
    <Card className="relative min-h-40 p-5">
      <p className="pr-10 text-xs font-medium tracking-wider text-faint uppercase">{label}</p>
      <Icon className={cx('absolute top-5 right-5 size-8', iconClass)} strokeWidth={1.75} aria-hidden />
      {children}
    </Card>
  );
}

const figure = 'mt-1 text-2xl font-bold text-ink';

function BarRow({ label, count, percent, fill }: { label: string; count: number; percent: number; fill: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="font-medium text-body">{label}</span>
        <span className="text-faint tabular-nums">
          {count} ({percent}%)
        </span>
      </div>
      <Meter percent={percent} fill={fill} label={label} />
    </div>
  );
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

function Workload({
  title,
  subtitle,
  role,
  rows,
}: {
  title: string;
  subtitle: string;
  role: 'Manager' | 'Lead';
  rows: WorkloadRow[];
}) {
  return (
    <Card className="p-6">
      <CardHeader title={title} subtitle={subtitle} icon={Users} />
      <ul className="mt-5 space-y-4">
        {rows.map((row) => (
          <li key={row.name}>
            <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium text-ink">{row.name}</span>
                <Pill tone={role === 'Manager' ? 'sky' : 'violet'} className="px-1.5! text-[10px]!">
                  {role}
                </Pill>
              </span>
              <span className="shrink-0 text-faint tabular-nums">
                {plural(row.projects, 'project')} · {plural(row.tasks, 'task')}
              </span>
            </div>
            <Meter percent={row.bandwidth} fill={row.bandwidth >= 100 ? 'bg-amber-500' : 'bg-sky-500'} label={`${row.name} bandwidth`} size="lg" />
            <p className="mt-1 text-xs text-faint">{row.bandwidth}% bandwidth</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function DashboardPage() {
  const scheduleGap = PROJECTS.completionRate - PROJECTS.completionTarget;
  return (
    <div className="space-y-5.5">
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Project Health" icon={Activity}>
          <p className={figure}>
            {PROJECTS.total} <span className="text-sm font-normal text-faint">total</span>
          </p>
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-red-300 bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
            <span className="size-1.5 rounded-full bg-red-500" aria-hidden />
            {PROJECTS.health}
          </span>
        </Kpi>

        <Kpi label="Completion Rate" icon={CircleCheck}>
          <p className={figure}>{PROJECTS.completionRate}%</p>
          <div className="mt-3 mb-1 flex justify-between text-xs text-faint">
            <span>Actual</span>
            <span>Target {PROJECTS.completionTarget}%</span>
          </div>
          <Meter
            percent={PROJECTS.completionRate}
            fill="bg-amber-500"
            label="Completion rate"
            marker={PROJECTS.completionTarget}
          />
          <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400">
            <TrendingDown className="size-3" aria-hidden />
            {scheduleGap}% vs target
          </p>
        </Kpi>

        <Kpi label="High-Priority Issues" icon={TriangleAlert} iconClass="text-red-500">
          <p className={cx(figure, 'text-red-600! dark:text-red-400!')}>{PROJECTS.highPriorityIssues}</p>
          <p className="mt-4 text-xs text-body">
            <strong className="text-amber-700 dark:text-amber-400">{PROJECTS.overdue}</strong> projects overdue
          </p>
        </Kpi>

        <Kpi label="Budget Utilization" icon={PhilippinePeso}>
          <p className={figure}>{PROJECTS.budgetUtilization}%</p>
          <div className="mt-2">
            <Meter percent={PROJECTS.budgetUtilization} fill="bg-indigo-500" label="Budget utilization" />
          </div>
          <p className="mt-1.5 text-xs text-faint">{PROJECTS.budgetNote}</p>
        </Kpi>
      </div>

      <div className="grid gap-3.5 xl:grid-cols-3">
        <Card className="p-6">
          <CardHeader title="Project Distribution by Status" subtitle="Breakdown of all projects by lifecycle stage" />
          <div className="mt-5 space-y-4">
            {DISTRIBUTION.map((item) => (
              <BarRow key={item.label} {...item} />
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {DISTRIBUTION.map((item) => (
              <Pill key={item.label} tone={item.chip} className="px-2.5!">
                {item.label}
              </Pill>
            ))}
          </div>
        </Card>

        <div className="grid gap-3.5">
          <Card className="p-6">
            <CardHeader title="Risk Level by Priority" subtitle="Count of active projects per priority tier" />
            <div className="mt-5 space-y-4">
              {RISK.map((item) => (
                <BarRow key={item.label} {...item} />
              ))}
            </div>
          </Card>
          <section className="flex items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-[#5a2c14] dark:bg-[#1a1015]">
            <div>
              <p className="text-xs font-medium tracking-wider text-slate-600 uppercase dark:text-slate-400">
                Schedule Variance (SV)
              </p>
              <p className="mt-0.5 text-2xl font-bold text-amber-700 dark:text-amber-400">{scheduleGap}%</p>
              <p className="text-xs text-body">Behind schedule</p>
              <p className="mt-3 text-xs text-body">
                <strong>{PROJECTS.overdue}</strong> projects past planned end date
              </p>
            </div>
            <TrendingDown className="size-10 text-amber-600 dark:text-amber-400" aria-hidden />
          </section>
        </div>

        <Card className="p-6">
          <CardHeader title="Budget Burn Rate" subtitle="Budget vs expenditure spend by budget category" />
          <div className="mt-6 space-y-6">
            {BURN.map((item) => (
              <div key={item.label}>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 font-semibold text-ink">
                    <span className={cx('size-2.5 rounded-full', item.fill)} aria-hidden />
                    {item.label}
                  </span>
                  <span className="text-xs text-faint tabular-nums">{item.spend}</span>
                </div>
                <Meter percent={item.percent} fill={item.fill} label={`${item.label} utilised`} size="xl" />
                <p className="mt-1 text-xs text-faint">{item.percent}% utilised</p>
              </div>
            ))}
          </div>
          <dl className="mt-6 space-y-2 rounded-xl bg-inset p-4 text-sm">
            <div className="flex justify-between">
              <dt>Total Budget</dt>
              <dd className="font-bold text-ink tabular-nums">{BUDGET_TOTALS.budget}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Total Expenditure</dt>
              <dd className="font-bold text-ink tabular-nums">{BUDGET_TOTALS.expenditure}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Variance</dt>
              <dd className="font-bold text-emerald-700 tabular-nums dark:text-emerald-400">{BUDGET_TOTALS.variance}</dd>
            </div>
          </dl>
        </Card>
      </div>

      <div className="grid gap-3.5 xl:grid-cols-2">
        <Workload title="Manager Workload" subtitle="Active projects & capacity per manager" role="Manager" rows={MANAGERS} />
        <Workload title="Project Lead Workload" subtitle="Assigned tasks & bandwidth per project lead" role="Lead" rows={LEADS} />
      </div>
    </div>
  );
}
