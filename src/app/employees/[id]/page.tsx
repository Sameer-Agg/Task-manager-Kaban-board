'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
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
  ArrowLeft,
  Columns3,
  Plus,
  RefreshCw,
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
import { computeTimestampsForStatus } from '@/lib/board-helpers';
import type { BoardColumn, Profile, TaskStatus } from '@/types/database';
import type { TaskWithAssignee } from '@/app/api/tasks/route';

const FALLBACK_COLUMNS: BoardColumn[] = [
  { id: 'assigned', key: 'assigned', label: 'Assigned', color: '#94a3b8', position: 0, is_default: true, created_at: '' },
  { id: 'in_progress', key: 'in_progress', label: 'In Progress', color: '#f59e0b', position: 1, is_default: true, created_at: '' },
  { id: 'done', key: 'done', label: 'Done', color: '#10b981', position: 2, is_default: true, created_at: '' },
];

function EmployeeTasksContent() {
  const params = useParams<{ id: string }>();
  const employeeId = params.id;

  const { profile, profiles } = useAuth();
  const { showToast } = useToast();

  const [employee, setEmployee] = useState<Profile | null>(null);
  const [columns, setColumns] = useState<BoardColumn[]>(FALLBACK_COLUMNS);
  const [tasks, setTasks] = useState<TaskWithAssignee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>('');

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [defaultTaskStatus, setDefaultTaskStatus] = useState<TaskStatus>('assigned');
  const [addColumnOpen, setAddColumnOpen] = useState(false);
  const [editingColumn, setEditingColumn] = useState<BoardColumn | null>(null);
  const [editingTask, setEditingTask] = useState<TaskWithAssignee | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskWithAssignee | null>(null);
  const [detailTask, setDetailTask] = useState<TaskWithAssignee | null>(null);
  const [showTimeline, setShowTimeline] = useState(false);

  const [activeDragTask, setActiveDragTask] = useState<TaskWithAssignee | null>(null);
  const [activeDragColumn, setActiveDragColumn] = useState<BoardColumn | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [empRes, tasksRes, colsRes] = await Promise.all([
        fetch(`/api/employees/${employeeId}`),
        fetch(`/api/tasks?assignee_id=${encodeURIComponent(employeeId)}`),
        fetch('/api/columns'),
      ]);
      const empJson = (await empRes.json()) as { employee?: Profile; error?: string };
      const tasksJson = (await tasksRes.json()) as {
        tasks?: TaskWithAssignee[];
        error?: string;
      };
      const colsJson = (await colsRes.json()) as { columns?: BoardColumn[] };

      if (!empRes.ok || !empJson.employee) {
        setError(empJson.error ?? 'Employee not found.');
        return;
      }
      if (!tasksRes.ok) {
        setError(tasksJson.error ?? 'Failed to load tasks.');
        return;
      }

      setEmployee(empJson.employee);
      setTasks(tasksJson.tasks ?? []);
      if (colsRes.ok && colsJson.columns && colsJson.columns.length > 0) {
        setColumns(colsJson.columns);
      }
    } catch {
      setError('Network error while loading employee tasks.');
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    queueMicrotask(() => {
      void loadData();
    });
  }, [loadData]);

  const filteredTasks = useMemo(() => {
    if (!selectedDate) return tasks;
    return tasks.filter((t) => t.task_date === selectedDate);
  }, [tasks, selectedDate]);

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
        showToast(json.error ?? 'Failed to save move. Rolled back.', 'error');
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
    const orderedIds = [...targetList.map((t) => t.id), task.id];
    const nowIso = new Date().toISOString();
    const nextTimestamps = computeTimestampsForStatus(task, toStatus, nowIso);

    setTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? { ...t, status: toStatus, position: targetList.length, ...nextTimestamps }
          : t
      )
    );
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

    // Column reordering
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

    // Task card drag & drop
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
    const sourceCol = tasksByStatus[draggedTask.status] ?? [];
    const targetCol = tasksByStatus[targetStatus] ?? [];

    if (draggedTask.status === targetStatus) {
      const oldIndex = sourceCol.findIndex((t) => t.id === activeId);
      const newIndex = sourceCol.findIndex((t) => t.id === overId);
      if (oldIndex === -1 || newIndex === -1) return;
      const reordered = arrayMove(sourceCol, oldIndex, newIndex);
      const orderedIds = reordered.map((t) => t.id);
      const posMap = new Map(orderedIds.map((id, idx) => [id, idx]));

      setTasks((prev) =>
        prev.map((t) => (posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t))
      );
      void persistMove(draggedTask, targetStatus, orderedIds, previousTasks);
    } else {
      const overIndex = targetCol.findIndex((t) => t.id === overId);
      const insertIndex = overIndex >= 0 ? overIndex : targetCol.length;
      const orderedIds = targetCol.map((t) => t.id);
      orderedIds.splice(insertIndex, 0, activeId);
      const posMap = new Map(orderedIds.map((id, idx) => [id, idx]));
      const nowIso = new Date().toISOString();

      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === activeId) {
            return {
              ...t,
              status: targetStatus,
              position: posMap.get(t.id) ?? 0,
              ...computeTimestampsForStatus(t, targetStatus, nowIso),
            };
          }
          return posMap.has(t.id) ? { ...t, position: posMap.get(t.id)! } : t;
        })
      );
      void persistMove(draggedTask, targetStatus, orderedIds, previousTasks);
    }
  };

  const handleDeleteColumn = async (col: BoardColumn) => {
    try {
      const res = await fetch(`/api/columns/${col.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok || !json.deleted) {
        showToast(json.error ?? 'Failed to delete column.', 'error');
        return;
      }
      setColumns((prev) => prev.filter((c) => c.id !== col.id));
      setTasks((prev) =>
        prev.map((t) => (t.status === col.key ? { ...t, status: 'assigned' } : t))
      );
      showToast(`Deleted "${col.label}" column.`);
    } catch {
      showToast('Network error while deleting column.', 'error');
    }
  };

  return (
    <AppShell>
      <div className="p-4 sm:p-6 lg:p-8 max-w-full mx-auto space-y-5">
        <div>
          <Link
            href="/employees"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Employees
          </Link>
        </div>

        {loading ? (
          <BoardSkeleton />
        ) : error || !employee ? (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-6 text-center">
            <AlertCircle className="h-6 w-6 text-rose-600 dark:text-rose-400 mx-auto" />
            <p className="mt-2 text-sm font-medium text-rose-800 dark:text-rose-300">
              {error ?? 'Employee not found.'}
            </p>
            <button
              type="button"
              onClick={loadData}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-300 dark:border-rose-800 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-zinc-800">
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
                    {employee.full_name}
                  </h1>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      employee.is_active
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {employee.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
                  {employee.job_title ? `${employee.job_title} • ` : ''}
                  {employee.email || 'No email'}
                </p>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  aria-label="Filter employee tasks by date"
                  className="col-span-2 sm:col-span-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100"
                />
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => setSelectedDate('')}
                    className="col-span-2 sm:col-span-1 rounded-lg border border-slate-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                  >
                    All Dates
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAddColumnOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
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
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  <span>Assign Task</span>
                </button>
              </div>
            </div>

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
                        selectedDate={selectedDate || '9999-12-31'}
                        isPrivileged={true}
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
                        onDeleteColumn={handleDeleteColumn}
                        onOpenDetail={(t) => setDetailTask(t)}
                        onEdit={(t) => {
                          setEditingTask(t);
                          setTaskModalOpen(true);
                        }}
                        onDelete={(t) => setDeletingTask(t)}
                        onMoveTo={handleMoveTo}
                        onOpenEmployeeDay={() => setShowTimeline(true)}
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
          </>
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

      {taskModalOpen && employee && (
        <TaskModal
          task={editingTask}
          activeEmployees={profiles.filter((p) => p.is_active)}
          actorId={profile.id}
          defaultAssigneeId={employee.id}
          defaultStatus={defaultTaskStatus}
          onClose={() => {
            setTaskModalOpen(false);
            setEditingTask(null);
          }}
          onCreated={(created) => {
            setTasks((prev) => [
              ...prev,
              ...created.filter((t) => t.assignee_id === employeeId),
            ]);
            setTaskModalOpen(false);
            showToast('Task assigned successfully.');
          }}
          onUpdated={(updated) => {
            setTasks((prev) =>
              updated.assignee_id === employeeId
                ? prev.map((t) => (t.id === updated.id ? updated : t))
                : prev.filter((t) => t.id !== updated.id)
            );
            setTaskModalOpen(false);
            setEditingTask(null);
            showToast('Task updated successfully.');
          }}
        />
      )}

      {deletingTask && (
        <DeleteTaskDialog
          task={deletingTask}
          onCancel={() => setDeletingTask(null)}
          onDeleted={(id) => {
            setTasks((prev) => prev.filter((t) => t.id !== id));
            setDeletingTask(null);
            if (detailTask?.id === id) setDetailTask(null);
            showToast('Task deleted.');
          }}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}

      {detailTask && (
        <TaskDetailDrawer
          task={detailTask}
          onClose={() => setDetailTask(null)}
        />
      )}

      {showTimeline && employee && (
        <EmployeeDayModal
          employeeId={employee.id}
          date={selectedDate || new Date().toISOString().slice(0, 10)}
          onClose={() => setShowTimeline(false)}
        />
      )}
    </AppShell>
  );
}

export default function EmployeeTasksPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-zinc-950 p-8 text-sm text-slate-500 dark:text-zinc-400">
          Loading employee tasks...
        </div>
      }
    >
      <EmployeeTasksContent />
    </Suspense>
  );
}
