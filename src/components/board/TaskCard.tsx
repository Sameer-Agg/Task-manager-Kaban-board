'use client';

import React, { useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { BoardColumn, TaskPriority, TaskStatus } from '@/types/database';
import type { TaskWithAssignee } from '@/app/api/tasks/route';

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  low: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  high: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function isOverdue(dueDate: string | null, status: TaskStatus): boolean {
  if (!dueDate || status === 'done') return false;
  const today = new Date().toISOString().slice(0, 10);
  return dueDate < today;
}

interface TaskCardProps {
  task: TaskWithAssignee;
  columns: BoardColumn[];
  selectedDate: string;
  isPrivileged: boolean;
  canMove: boolean;
  onOpenDetail: (task: TaskWithAssignee) => void;
  onEdit: (task: TaskWithAssignee) => void;
  onDelete: (task: TaskWithAssignee) => void;
  onMoveTo: (task: TaskWithAssignee, toStatus: TaskStatus) => void;
  onOpenEmployeeDay: (employeeId: string) => void;
}

export function TaskCard({
  task,
  columns,
  selectedDate,
  isPrivileged,
  canMove,
  onOpenDetail,
  onEdit,
  onDelete,
  onMoveTo,
  onOpenEmployeeDay,
}: TaskCardProps) {
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);

  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: 'task', task },
    disabled: !canMove,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const overdue = isOverdue(task.due_date, task.status);
  const isCarriedOver = task.task_date < selectedDate && task.status !== 'done';
  const isDone = task.status === 'done';
  const otherColumns = columns.filter((c) => c.key !== task.status);

  return (
    <article
      ref={setNodeRef}
      style={style}
      {...(canMove ? attributes : {})}
      {...(canMove ? listeners : {})}
      onClick={() => onOpenDetail(task)}
      className={`animate-card-in group relative rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 shadow-xs space-y-2.5 select-none touch-none ${
        canMove ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
      } hover:border-indigo-300 dark:hover:border-indigo-700 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200 ${
        isDragging ? 'opacity-40 ring-2 ring-indigo-500 shadow-xl z-20' : ''
      }`}
    >
      {/* Top row: Quick-Done circle + Title + Actions */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          {canMove && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onMoveTo(task, isDone ? 'assigned' : 'done');
              }}
              title={isDone ? 'Reopen task' : 'Mark as Done'}
              aria-label={isDone ? `Mark ${task.title} as not done` : `Mark ${task.title} as done`}
              className={`mt-0.5 shrink-0 rounded-full transition-transform hover:scale-110 ${
                isDone
                  ? 'text-emerald-500 dark:text-emerald-400'
                  : 'text-slate-400 hover:text-emerald-500 dark:text-zinc-500 dark:hover:text-emerald-400'
              }`}
            >
              {isDone ? (
                <CheckCircle2 className="h-4.5 w-4.5" />
              ) : (
                <Circle className="h-4.5 w-4.5" />
              )}
            </button>
          )}

          <h3
            className={`text-sm font-semibold leading-snug break-words ${
              isDone
                ? 'line-through text-slate-400 dark:text-zinc-500'
                : 'text-slate-900 dark:text-zinc-100'
            }`}
          >
            {task.title}
          </h3>
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {canMove && otherColumns.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoveMenuOpen((prev) => !prev)}
                title="Move to column"
                aria-label={`Move ${task.title} to another column`}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
              </button>
              {moveMenuOpen && (
                <div
                  className="animate-fade-in absolute right-0 mt-1 w-36 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 py-1 shadow-lg z-30"
                  onMouseLeave={() => setMoveMenuOpen(false)}
                >
                  <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Move to
                  </p>
                  {otherColumns.map((col) => (
                    <button
                      key={col.key}
                      type="button"
                      onClick={() => {
                        setMoveMenuOpen(false);
                        onMoveTo(task, col.key);
                      }}
                      className="w-full px-2.5 py-1.5 text-left text-xs text-slate-700 dark:text-zinc-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/50"
                    >
                      {col.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {isPrivileged && (
            <>
              <button
                type="button"
                onClick={() => onEdit(task)}
                title="Edit task"
                aria-label={`Edit ${task.title}`}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDelete(task)}
                title="Delete task"
                aria-label={`Delete ${task.title}`}
                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Description preview */}
      {task.description && (
        <p className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-2 break-words">
          {task.description}
        </p>
      )}

      {/* Project Links */}
      {Array.isArray(task.links) && task.links.length > 0 && (
        <div
          className="flex flex-wrap gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
        >
          {task.links.map((url, idx) => {
            let label = url;
            try {
              label = new URL(url).hostname.replace(/^www\./, '');
            } catch {
              // Keep raw string if not a full URL
            }
            return (
              <a
                key={`${url}-${idx}`}
                href={url.startsWith('http') ? url : `https://${url}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/40 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 max-w-[160px]"
              >
                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">{label}</span>
              </a>
            );
          })}
        </div>
      )}

      {/* Badges & Dates */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium capitalize ${
            PRIORITY_STYLES[task.priority]
          }`}
        >
          {task.priority}
        </span>

        {isCarriedOver && (
          <span className="inline-flex items-center rounded-md bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300 px-2 py-0.5 text-[11px] font-medium">
            Carried over
          </span>
        )}

        <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400">
          <Calendar className="h-3 w-3" />
          {task.task_date}
        </span>

        {task.due_date && (
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${
              overdue
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-500 dark:text-zinc-400'
            }`}
          >
            <Clock className="h-3 w-3" />
            Due {task.due_date}
          </span>
        )}
      </div>

      {/* Assignee */}
      <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100 dark:border-zinc-800/80">
        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 text-[10px] font-semibold">
          {task.assignee ? getInitials(task.assignee.full_name) : '—'}
        </div>
        {task.assignee ? (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onOpenEmployeeDay(task.assignee!.id);
            }}
            className="truncate text-xs font-medium text-slate-700 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline text-left"
          >
            {task.assignee.full_name}
          </button>
        ) : (
          <span className="truncate text-xs text-slate-400 dark:text-zinc-500">
            Unassigned
          </span>
        )}
      </div>
    </article>
  );
}
