import type { Task, TaskStatus } from '@/types/database';

export function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

export function filterTasksByDate<T extends Pick<Task, 'task_date' | 'status'>>(
  tasks: T[],
  selectedDate: string,
  carryOver: boolean
): T[] {
  return tasks.filter((t) => {
    if (t.task_date === selectedDate) return true;
    if (carryOver && t.task_date < selectedDate && t.status !== 'done') return true;
    return false;
  });
}

export function computeDailySummary<T extends Pick<Task, 'task_date' | 'status'>>(
  tasks: T[],
  selectedDate: string
) {
  const exactDateTasks = tasks.filter((t) => t.task_date === selectedDate);
  const total = exactDateTasks.length;
  const assigned = exactDateTasks.filter((t) => t.status === 'assigned').length;
  const inProgress = exactDateTasks.filter((t) => t.status === 'in_progress').length;
  const done = exactDateTasks.filter((t) => t.status === 'done').length;
  const completionPct = total === 0 ? 0 : Math.round((done / total) * 100);
  return { total, assigned, inProgress, done, completionPct };
}

export function computeTimestampsForStatus(
  existing: Pick<Task, 'started_at' | 'completed_at'>,
  toStatus: TaskStatus,
  nowIso: string
): { started_at: string | null; completed_at: string | null } {
  if (toStatus === 'assigned') {
    return { started_at: null, completed_at: null };
  }
  if (toStatus === 'done') {
    return { started_at: existing.started_at ?? nowIso, completed_at: nowIso };
  }
  return { started_at: existing.started_at ?? nowIso, completed_at: null };
}
