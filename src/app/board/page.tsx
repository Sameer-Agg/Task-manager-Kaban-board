'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import {
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { KanbanColumn } from '@/components/board/KanbanColumn';
import { AddColumnModal } from '@/components/board/AddColumnModal';
import { TaskDetailDrawer } from '@/components/board/TaskDetailDrawer';
import { EmployeeDayModal } from '@/components/board/EmployeeDayModal';
import { BoardSkeleton } from '@/components/ui/Skeleton';
import { TaskModal } from '@/components/tasks/TaskModal';
import { DeleteTaskDialog } from '@/components/tasks/DeleteTaskDialog';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getCached, setCached } from '@/lib/cache';
import {
  computeDailySummary,
  computeTimestampsForStatus,
  filterTasksByDate,
  shiftDate,
} from '@/lib/board-helpers';
import type { BoardColumn, TaskPriority, TaskStatus } from '@/types/database';
import type { TaskWithAssignee } from '@/app/api/tasks/route';

const FALLBACK_COLUMNS: BoardColumn[] = [
  { id: 'assigned', key: 'assigned', label: 'Assigned', color: '#94a3b8', position: 0, is_default: true, created_at: '' },
  { id: 'in_progress', key: 'in_progress', label: 'In Progress', color: '#f59e0b', position: 1, is_default: true, created_at: '' },
  { id: 'done', key: 'done', label: 'Done', color: '#10b981', position: 2, is_default: true, created_at: '' },
];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function BoardPage() {
  const { profile, profiles } = useAuth();
  const { showToast } = useToast();

  const [today, setToday] = useState<string>('');

  const [columns, setColumns] = useState<BoardColumn[]>(FALLBACK_COLUMNS);
  const [tasks, setTasks] = useState<TaskWithAssignee[]>(
    () => getCached<TaskWithAssignee[]>('tasks') ?? []
  );
  const [loading, setLoading] = useState(
    () => getCached<TaskWithAssignee[]>('tasks') === null
  );
  const [error, setError] = useState<string | null>(null);

  // Date & Carry-over state
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [carryOver, setCarryOver] = useState<boolean>(false);
  const [movingUnfinished, setMovingUnfinished] = useState(false);

  // Filters
  const [searchTitle, setSearchTitle] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>('all');

  // Modals / Drawers
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [defaultTaskStatus, setDefaultTaskStatus] = useState<TaskStatus>('assigned');
  const [addColumnOpen, setAddColumnOpen] = useState(false);
  const [editingColumn, setEditingColumn] = useState<BoardColumn | null>(null);
  const [editingTask, setEditingTask] = useState<TaskWithAssignee | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskWithAssignee | null>(null);
  const [detailTask, setDetailTask] = useState<TaskWithAssignee | null>(null);
  const [dayEmployeeId, setDayEmployeeId] = useState<string | null>(null);

  // DnD
  const [activeDragTask, setActiveDragTask] = useState<TaskWithAssignee | null>(null);
  const [activeDragColumn, setActiveDragColumn] = useState<BoardColumn | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const isPrivileged = profile.role === 'admin' || profile.role === 'manager';
  const activeEmployees = useMemo(
    () => profiles.filter((p) => p.is_active),
    [profiles]
  );

  const fetchTasks = useCallback(async () => {
    setError(null);
    try {
      const [res, colsRes] = await Promise.all([
        fetch('/api/tasks'),
        fetch('/api/columns'),
      ]);
      const json = (await res.json()) as {
        tasks?: TaskWithAssignee[];
        error?: string;
      };
      const colsJson = (await colsRes.json()) as { columns?: BoardColumn[] };
      if (!res.ok) {
        setError(json.error ?? 'Failed to load tasks.');
        return;
      }
      const nextTasks = json.tasks ?? [];
      setTasks(nextTasks);
      setCached('tasks', nextTasks);
      if (colsRes.ok && colsJson.columns && colsJson.columns.length > 0) {
        setColumns(colsJson.columns);
      }
    } catch {
      setError('Network error while loading tasks.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      const t = getTodayDateString();
      setToday(t);
      setSelectedDate((prev) => prev || t);
      void fetchTasks();
    });
  }, [fetchTasks]);

  // Keyboard shortcuts: N = new task, Left/Right arrows = previous/next day
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (taskModalOpen || deletingTask || detailTask || dayEmployeeId) {
        return;
      }
      if ((e.key === 'n' || e.key === 'N') && isPrivileged) {
        e.preventDefault();
        setEditingTask(null);
        setTaskModalOpen(true);
      } else if (e.key === 'ArrowLeft' && selectedDate) {
        e.preventDefault();
        setSelectedDate((d) => shiftDate(d, -1));
      } else if (e.key === 'ArrowRight' && selectedDate) {
        e.preventDefault();
        setSelectedDate((d) => shiftDate(d, 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPrivileged, selectedDate, taskModalOpen, deletingTask, detailTask, dayEmployeeId]);

  // Role-scoped tasks (before date/filters)
  const roleScopedTasks = useMemo(() => {
    if (isPrivileged) return tasks;
    return tasks.filter((t) => t.assignee_id === profile.id);
  }, [tasks, isPrivileged, profile.id]);

  // Date-scoped tasks (exact selectedDate, or carried over unfinished from earlier dates)
  const dateScopedTasks = useMemo(
    () => filterTasksByDate(roleScopedTasks, selectedDate, carryOver),
    [roleScopedTasks, selectedDate, carryOver]
  );

  // Daily summary for exact selectedDate
  const dailySummary = useMemo(
    () => computeDailySummary(roleScopedTasks, selectedDate),
    [roleScopedTasks, selectedDate]
  );

  // Apply top filters (assignee, priority, title search)
  const filteredTasks = useMemo(() => {
    const q = searchTitle.trim().toLowerCase();
    return dateScopedTasks.filter((t) => {
      if (assigneeFilter !== 'all' && t.assignee_id !== assigneeFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (q && !t.title.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [dateScopedTasks, assigneeFilter, priorityFilter, searchTitle]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<string, TaskWithAssignee[]> = {};
    for (const col of columns) {
      grouped[col.key] = [];
    }
    for (const task of filteredTasks) {
      if (!grouped[task.status]) grouped[task.status] = [];
      grouped[task.status].push(task);
    }
    for (const key of Object.keys(grouped)) {
      grouped[key].sort((a, b) => a.position - b.position);
    }
    return grouped;
  }, [filteredTasks, columns]);

  const persistMove = async (
    movedTask: TaskWithAssignee,
    toStatus: TaskStatus,
    orderedIds: string[],
    previousTasks: TaskWithAssignee[]
  ) => {
    try {
      const res = await fetch('/api/tasks/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task_id: movedTask.id,
          to_status: toStatus,
          ordered_ids: orderedIds,
          actor_id: profile.id,
        }),
      });
      const json = (await res.json()) as { task?: TaskWithAssignee; error?: string };
      if (!res.ok || !json.task) {
        setTasks(previousTasks);
        showToast(json.error ?? 'Failed to save task move. Rolled back.', 'error');
        return;
      }
      setTasks((prev) =>
        prev.map((t) =>
          t.id === movedTask.id
            ? {
                ...t,
                status: json.task!.status,
                started_at: json.task!.started_at,
                completed_at: json.task!.completed_at,
                position: json.task!.position,
              }
            : t
        )
      );
    } catch {
      setTasks(previousTasks);
      showToast('Network error while moving task. Rolled back.', 'error');
    }
  };

  const handleMoveTo = (task: TaskWithAssignee, toStatus: TaskStatus) => {
    if (task.status === toStatus) return;
    const previousTasks = tasks;
    const targetList = tasksByStatus[toStatus] ?? [];
    const nextPos = targetList.length;
    const orderedIds = [...targetList.map((t) => t.id), task.id];

    const nowIso = new Date().toISOString();
    const nextTimestamps = computeTimestampsForStatus(task, toStatus, nowIso);
    const optimistic: TaskWithAssignee = {
      ...task,
      status: toStatus,
      position: nextPos,
      ...nextTimestamps,
    };

    setTasks((prev) => prev.map((t) => (t.id === task.id ? optimistic : t)));
    void persistMove(task, toStatus, orderedIds, previousTasks);
  };

  const handleDragStart = (event: DragStartEvent) => {
    const activeId = String(event.active.id);
    if (activeId.startsWith('col:')) {
      const key = activeId.slice(4);
      setActiveDragColumn(columns.find((c) => c.key === key) ?? null);
      setActiveDragTask(null);
    } else {
      setActiveDragTask(tasks.find((t) => t.id === activeId) ?? null);
      setActiveDragColumn(null);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragTask(null);
    setActiveDragColumn(null);
    const { active, over } = event;
    if (!over) return;

    const activeId = String(active.id);
    const overId = String(over.id);
    if (activeId === overId) return;

    if (activeId.startsWith('col:')) {
      const activeKey = activeId.slice(4);
      let overKey = overId.startsWith('col:') ? overId.slice(4) : overId;
      if (!columns.some((c) => c.key === overKey)) {
        const overTask = tasks.find((t) => t.id === overId);
        if (!overTask) return;
        overKey = overTask.status;
      }
      const oldIdx = columns.findIndex((c) => c.key === activeKey);
      const newIdx = columns.findIndex((c) => c.key === overKey);
      if (oldIdx === -1 || newIdx === -1 || oldIdx === newIdx) return;

      const prevCols = columns;
      const reordered = arrayMove(columns, oldIdx, newIdx).map((c, idx) => ({
        ...c,
        position: idx,
      }));
      setColumns(reordered);

      try {
        const res = await fetch('/api/columns', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ordered_keys: reordered.map((c) => c.key) }),
        });
        if (!res.ok) {
          setColumns(prevCols);
          showToast('Failed to reorder columns.', 'error');
        }
      } catch {
        setColumns(prevCols);
        showToast('Network error while reordering columns.', 'error');
      }
      return;
    }

    const draggedTask = tasks.find((t) => t.id === activeId);
    if (!draggedTask) return;

    const columnKeys = columns.map((c) => c.key);
    let targetStatus: TaskStatus;
    if (overId.startsWith('col:')) {
      targetStatus = overId.slice(4);
    } else if (columnKeys.includes(overId)) {
      targetStatus = overId;
    } else {
      const overTask = tasks.find((t) => t.id === overId);
      if (!overTask) return;
      targetStatus = overTask.status;
    }

    const previousTasks = tasks;
    const sourceColTasks = tasksByStatus[draggedTask.status] ?? [];
    const targetColTasks = tasksByStatus[targetStatus] ?? [];

    let orderedIds: string[] = [];

    if (draggedTask.status === targetStatus) {
      const oldIndex = sourceColTasks.findIndex((t) => t.id === activeId);
      const newIndex = sourceColTasks.findIndex((t) => t.id === overId);
      if (oldIndex === -1 || newIndex === -1) return;
      const reordered = arrayMove(sourceColTasks, oldIndex, newIndex);
      orderedIds = reordered.map((t) => t.id);

      const posMap = new Map<string, number>();
      orderedIds.forEach((id, idx) => posMap.set(id, idx));

      setTasks((prev) =>
        prev.map((t) => (posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t))
      );
      void persistMove(draggedTask, targetStatus, orderedIds, previousTasks);
    } else {
      const overIndex = targetColTasks.findIndex((t) => t.id === overId);
      const insertIndex = overIndex >= 0 ? overIndex : targetColTasks.length;
      const nextTargetIds = targetColTasks.map((t) => t.id);
      nextTargetIds.splice(insertIndex, 0, activeId);
      orderedIds = nextTargetIds;

      const posMap = new Map<string, number>();
      orderedIds.forEach((id, idx) => posMap.set(id, idx));

      const nowIso = new Date().toISOString();
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === activeId) {
            const nextTimestamps = computeTimestampsForStatus(t, targetStatus, nowIso);
            return {
              ...t,
              status: targetStatus,
              position: posMap.get(t.id) ?? 0,
              ...nextTimestamps,
            };
          }
          if (posMap.has(t.id)) {
            return { ...t, position: posMap.get(t.id)! };
          }
          return t;
        })
      );
      void persistMove(draggedTask, targetStatus, orderedIds, previousTasks);
    }
  };

  const handleMoveUnfinishedToToday = async () => {
    if (selectedDate === today) return;
    setMovingUnfinished(true);
    try {
      const res = await fetch('/api/tasks/carry-over', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from_date: selectedDate,
          to_date: today,
          actor_id: profile.id,
        }),
      });
      const json = (await res.json()) as { moved_count?: number; error?: string };
      if (!res.ok) {
        showToast(json.error ?? 'Failed to move unfinished tasks.', 'error');
        return;
      }
      const count = json.moved_count ?? 0;
      if (count === 0) {
        showToast('No unfinished tasks to move from this date.');
      } else {
        setTasks((prev) =>
          prev.map((t) =>
            t.task_date === selectedDate && t.status !== 'done'
              ? { ...t, task_date: today }
              : t
          )
        );
        showToast(`Moved ${count} unfinished task${count > 1 ? 's' : ''} to today.`);
      }
    } catch {
      showToast('Network error while moving unfinished tasks.', 'error');
    } finally {
      setMovingUnfinished(false);
    }
  };

  const handleCreated = (created: TaskWithAssignee[]) => {
    setTasks((prev) => [...prev, ...created]);
    setTaskModalOpen(false);
    setEditingTask(null);
    showToast(
      created.length > 1
        ? `Created ${created.length} tasks successfully.`
        : 'Task created successfully.'
    );
  };

  const handleUpdated = (updated: TaskWithAssignee) => {
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    setTaskModalOpen(false);
    setEditingTask(null);
    showToast('Task updated successfully.');
  };

  const handleDeleted = (taskId: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    setDeletingTask(null);
    if (detailTask?.id === taskId) setDetailTask(null);
    showToast('Task deleted.');
  };

  return (
    <AppShell>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
              Kanban Board
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Viewing as <span className="font-medium">{profile.full_name}</span> ({profile.role})
              <span className="hidden sm:inline text-xs text-slate-400 dark:text-zinc-500 ml-3">
                Shortcuts: <kbd className="rounded border border-slate-300 dark:border-zinc-700 px-1">N</kbd> new task,{' '}
                <kbd className="rounded border border-slate-300 dark:border-zinc-700 px-1">←</kbd>{' '}
                <kbd className="rounded border border-slate-300 dark:border-zinc-700 px-1">→</kbd> date
              </span>
            </p>
          </div>
          {isPrivileged && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAddColumnOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Columns3 className="h-3.5 w-3.5" />
                <span>+ Add Column</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingTask(null);
                  setDefaultTaskStatus('assigned');
                  setTaskModalOpen(true);
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
              >
                <Plus className="h-4 w-4" />
                <span>New Task</span>
              </button>
            </div>
          )}
        </div>

        {/* Date Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 shadow-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDate(d, -1))}
              aria-label="Previous day"
              className="rounded-lg border border-slate-200 dark:border-zinc-700 p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              aria-label="Select board date"
              className="rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-sm font-medium text-slate-900 dark:text-zinc-100"
            />

            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDate(d, 1))}
              aria-label="Next day"
              className="rounded-lg border border-slate-200 dark:border-zinc-700 p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setSelectedDate(today)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedDate === today
                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                  : 'border border-slate-200 dark:border-zinc-700 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
            >
              Today
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={carryOver}
                onChange={(e) => setCarryOver(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Carry over unfinished work
            </label>

            {isPrivileged && selectedDate !== today && (
              <button
                type="button"
                disabled={movingUnfinished}
                onClick={handleMoveUnfinishedToToday}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 disabled:opacity-50"
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>
                  {movingUnfinished ? 'Moving...' : 'Move unfinished tasks to today'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Daily Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Total
            </p>
            <p className="mt-1 text-xl font-bold text-slate-900 dark:text-zinc-100 tabular-nums">
              {dailySummary.total}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              Assigned
            </p>
            <p className="mt-1 text-xl font-bold text-slate-700 dark:text-zinc-200 tabular-nums">
              {dailySummary.assigned}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-amber-600 dark:text-amber-400">
              In Progress
            </p>
            <p className="mt-1 text-xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
              {dailySummary.inProgress}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Done
            </p>
            <p className="mt-1 text-xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {dailySummary.done}
            </p>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
            <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Completion
            </p>
            <p className="mt-1 text-xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
              {dailySummary.completionPct}%
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchTitle}
              onChange={(e) => setSearchTitle(e.target.value)}
              placeholder="Search tasks by title..."
              aria-label="Search tasks by title"
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {isPrivileged && (
            <select
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              aria-label="Filter by assignee"
              className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100"
            >
              <option value="all">All Assignees</option>
              {activeEmployees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.full_name}
                </option>
              ))}
            </select>
          )}

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TaskPriority)}
            aria-label="Filter by priority"
            className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100"
          >
            <option value="all">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>

        {/* Columns */}
        {loading ? (
          <BoardSkeleton />
        ) : error ? (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-6 text-center">
            <AlertCircle className="h-6 w-6 text-rose-600 dark:text-rose-400 mx-auto" />
            <p className="mt-2 text-sm font-medium text-rose-800 dark:text-rose-300">
              {error}
            </p>
            <button
              type="button"
              onClick={fetchTasks}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-300 dark:border-rose-800 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCorners}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
          >
              <SortableContext
                items={columns.map((c) => `col:${c.key}`)}
                strategy={horizontalListSortingStrategy}
              >
                <div className="flex flex-col md:flex-row gap-4 md:gap-5 md:overflow-x-auto pb-4 items-stretch md:items-start">
                  {columns.map((col) => (
                    <div key={col.key} className="w-full md:w-80 md:shrink-0 lg:flex-1 lg:min-w-[280px]">
                      <KanbanColumn
                        column={col}
                        allColumns={columns}
                        tasks={tasksByStatus[col.key] ?? []}
                        selectedDate={selectedDate}
                        isPrivileged={isPrivileged}
                        currentProfileId={profile.id}
                        onAddClick={() => {
                          setEditingTask(null);
                          setDefaultTaskStatus(col.key);
                          setTaskModalOpen(true);
                        }}
                        onEditColumn={(c) => {
                          setEditingColumn(c);
                          setAddColumnOpen(true);
                        }}
                        onOpenDetail={(t) => setDetailTask(t)}
                        onEdit={(t) => {
                          setEditingTask(t);
                          setTaskModalOpen(true);
                        }}
                        onDelete={(t) => setDeletingTask(t)}
                        onMoveTo={handleMoveTo}
                        onOpenEmployeeDay={(empId) => setDayEmployeeId(empId)}
                      />
                    </div>
                  ))}
                </div>
              </SortableContext>

              <DragOverlay>
                {activeDragTask ? (
                  <div className="rounded-xl border border-indigo-400 bg-white dark:bg-zinc-900 p-3.5 shadow-xl opacity-95 w-72">
                    <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      {activeDragTask.title}
                    </p>
                  </div>
                ) : activeDragColumn ? (
                  <div className="rounded-xl border border-indigo-400 bg-slate-100 dark:bg-zinc-900 p-4 shadow-xl opacity-90 w-72">
                    <p className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      {activeDragColumn.label}
                    </p>
                  </div>
                ) : null}
              </DragOverlay>
          </DndContext>
        )}
      </div>

      {addColumnOpen && (
        <AddColumnModal
          column={editingColumn}
          onClose={() => {
            setAddColumnOpen(false);
            setEditingColumn(null);
          }}
          onCreated={(col) => {
            setColumns((prev) => [...prev, col]);
            setAddColumnOpen(false);
            setEditingColumn(null);
            showToast(`Column "${col.label}" added.`);
          }}
          onUpdated={(col) => {
            setColumns((prev) => prev.map((c) => (c.id === col.id ? col : c)));
            setAddColumnOpen(false);
            setEditingColumn(null);
            showToast(`Column renamed to "${col.label}".`);
          }}
        />
      )}

      {taskModalOpen && (
        <TaskModal
          task={editingTask}
          activeEmployees={activeEmployees}
          actorId={profile.id}
          defaultStatus={defaultTaskStatus}
          onClose={() => {
            setTaskModalOpen(false);
            setEditingTask(null);
          }}
          onCreated={handleCreated}
          onUpdated={handleUpdated}
        />
      )}

      {deletingTask && (
        <DeleteTaskDialog
          task={deletingTask}
          onCancel={() => setDeletingTask(null)}
          onDeleted={handleDeleted}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {detailTask && (
        <TaskDetailDrawer
          task={detailTask}
          onClose={() => setDetailTask(null)}
        />
      )}

      {dayEmployeeId && (
        <EmployeeDayModal
          employeeId={dayEmployeeId}
          date={selectedDate}
          onClose={() => setDayEmployeeId(null)}
        />
      )}
    </AppShell>
  );
}
