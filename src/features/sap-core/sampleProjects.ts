import { shiftDate, toWorkDate } from '@/shared/lib/time';

/** Fictional projects shared by the registers, the Kanban board and the Gantt chart. */
export type ProjectStatus = 'Planned' | 'In Progress' | 'Completed' | 'Cancelled';

export interface SampleProject {
  code: string;
  name: string;
  client: string;
  status: ProjectStatus;
  priority: 'High' | 'Medium' | 'Low';
  start: string;
  end: string;
  budget: number;
  spent: number;
  progress: number;
}

const today = toWorkDate(new Date());

const define = (
  serial: number,
  name: string,
  client: string,
  status: ProjectStatus,
  priority: SampleProject['priority'],
  startOffset: number,
  endOffset: number,
  budgetMillions: number,
  progress: number,
): SampleProject => ({
  code: `PRJ-${serial}`,
  name,
  client,
  status,
  priority,
  start: shiftDate(today, startOffset),
  end: shiftDate(today, endOffset),
  budget: budgetMillions * 100_000_000,
  spent: Math.round(budgetMillions * 100_000_000 * (progress / 100) * 0.94),
  progress,
});

export const SAMPLE_PROJECTS: SampleProject[] = [
  define(2601, 'Substation relay upgrade', 'Northgrid Power Corp.', 'In Progress', 'High', -62, 24, 12.4, 68),
  define(2602, 'Cold store PLC retrofit', 'Calabarzon Cold Storage Inc.', 'In Progress', 'Medium', -40, 38, 8.6, 45),
  define(2603, 'Boiler controls, phase 1', 'Bataan Process Utilities', 'In Progress', 'High', -75, -6, 9.2, 82),
  define(2604, 'Solar carport design', 'Laguna Semicon Park', 'Planned', 'Medium', 14, 82, 6.1, 0),
  define(2605, 'Feeder maintenance, Q4', 'Northgrid Power Corp.', 'Completed', 'Medium', -88, -18, 4.8, 100),
  define(2606, 'Warehouse lighting audit', 'Calabarzon Cold Storage Inc.', 'Completed', 'Low', -80, -42, 1.2, 100),
  define(2607, 'Generator synchronisation', 'Bataan Process Utilities', 'Planned', 'Medium', 28, 74, 7.5, 0),
  define(2608, 'Cable tray expansion', 'Laguna Semicon Park', 'Cancelled', 'Low', -30, 12, 2.2, 10),
];
