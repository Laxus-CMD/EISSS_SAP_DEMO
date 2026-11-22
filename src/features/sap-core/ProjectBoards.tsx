import { Card, CardHeader, Meter, Pill } from '@/shared/components/ui';
import { cx } from '@/shared/lib/format';
import { formatDate, shiftDate, toWorkDate } from '@/shared/lib/time';
import { SAMPLE_PROJECTS, type ProjectStatus } from './sampleProjects';

const FILL: Record<ProjectStatus, string> = {
  Planned: 'bg-slate-400',
  'In Progress': 'bg-blue-500',
  Completed: 'bg-emerald-500',
  Cancelled: 'bg-rose-500',
};
const STATUSES = Object.keys(FILL) as ProjectStatus[];
const PRIORITY_TONE = { High: 'rose', Medium: 'amber', Low: 'slate' } as const;

export function KanbanPage() {
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
      {STATUSES.map((status) => {
        const projects = SAMPLE_PROJECTS.filter((project) => project.status === status);
        return (
          <Card key={status} className="p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <span className={cx('size-2.5 rounded-full', FILL[status])} aria-hidden />
              {status}
              <span className="font-normal text-faint">{projects.length}</span>
            </h2>
            <ul className="mt-3 space-y-2">
              {projects.map((project) => (
                <li key={project.code} className="rounded-xl bg-inset p-3">
                  <p className="text-xs font-semibold text-ink">{project.name}</p>
                  <p className="mb-2 text-[11px] text-muted">
                    {project.code}, {project.client}
                  </p>
                  <Meter percent={project.progress} fill={FILL[status]} label={`${project.name} progress`} size="sm" />
                  <p className="mt-2 flex items-center justify-between text-[11px] text-muted">
                    <span>Due {formatDate(project.end)}</span>
                    <Pill tone={PRIORITY_TONE[project.priority]}>{project.priority}</Pill>
                  </p>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}

const DAY = 86_400_000;

export function GanttPage() {
  const today = toWorkDate(new Date());
  const from = Date.parse(shiftDate(today, -90));
  const to = Date.parse(shiftDate(today, 90));
  const position = (date: string) => ((Date.parse(date) - from) / (to - from)) * 100;
  const ticks = Array.from({ length: 7 }, (_, index) => new Date(from + index * 30 * DAY).toISOString().slice(0, 10));

  return (
    <Card className="p-5">
      <CardHeader
        title="Project timeline"
        subtitle="90 days either side of today. Read-only sample data."
        actions={
          <ul className="flex flex-wrap gap-3 text-xs text-muted">
            {STATUSES.map((status) => (
              <li key={status} className="flex items-center gap-1.5">
                <span className={cx('size-2.5 rounded-full', FILL[status])} aria-hidden />
                {status}
              </li>
            ))}
          </ul>
        }
      />
      <div className="scroll-slim mt-4 overflow-x-auto">
        <div className="min-w-180">
          <div className="grid grid-cols-[220px_1fr] text-[11px] text-faint">
            <span />
            <div className="relative h-5">
              {ticks.slice(0, -1).map((tick) => (
                <span key={tick} className="absolute" style={{ left: `${position(tick)}%` }}>
                  {formatDate(tick).slice(0, 6)}
                </span>
              ))}
            </div>
          </div>
          <ul>
            {SAMPLE_PROJECTS.map((project) => (
              <li key={project.code} className="grid grid-cols-[220px_1fr] items-center border-t border-line py-2.5">
                <div className="pr-3">
                  <p className="truncate text-xs font-medium text-ink">{project.name}</p>
                  <p className="text-[11px] text-faint">{project.code}</p>
                </div>
                <div className="relative h-5">
                  <span className="absolute inset-y-[-10px] left-1/2 w-px bg-slate-400 dark:bg-slate-600" aria-hidden />
                  <span
                    role="img"
                    aria-label={`${project.status}, ${formatDate(project.start)} to ${formatDate(project.end)}`}
                    title={`${project.name}: ${formatDate(project.start)} to ${formatDate(project.end)}, ${project.progress}%`}
                    className={cx('absolute inset-y-1 rounded-full', FILL[project.status])}
                    style={{ left: `${position(project.start)}%`, width: `${position(project.end) - position(project.start)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Card>
  );
}
