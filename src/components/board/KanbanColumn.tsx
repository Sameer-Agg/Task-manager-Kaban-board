'use client';

import React from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import type { BoardColumn, TaskStatus } from '@/types/database';
import type { TaskWithAssignee } from '@/app/api/tasks/route';
import { TaskCard } from './TaskCard';

interface KanbanColumnProps {
  column: BoardColumn;
  allColumns: BoardColumn[];
  tasks: TaskWithAssignee[];
  selectedDate: string;
  isPrivileged: boolean;
  currentProfileId: string;
  onAddClick: () => void;
  onEditColumn?: (column: BoardColumn) => void;
  onDeleteColumn?: (column: BoardColumn) => void;
  onOpenDetail: (task: TaskWithAssignee) => void;
  onEdit: (task: TaskWithAssignee) => void;
  onDelete: (task: TaskWithAssignee) => void;
  onMoveTo: (task: TaskWithAssignee, toStatus: TaskStatus) => void;
  onOpenEmployeeDay: (employeeId: string) => void;
}

export function KanbanColumn({
  column,
  allColumns,
  tasks,
  selectedDate,
  isPrivileged,
  currentProfileId,
  onAddClick,
  onEditColumn,
  onDeleteColumn,
  onOpenDetail,
  onEdit,
  onDelete,
  onMoveTo,
  onOpenEmployeeDay,
}: KanbanColumnProps) {
  const {
    attributes,
    listeners,
    setNodeRef: setSortableRef,
    transform,
    transition,
    isDragging: isColumnDragging,
  } = useSortable({
    id: `col:${column.key}`,
    data: { type: 'column-sort', column },
  });

  const { setNodeRef: setDroppableRef, isOver } = useDroppable({
    id: column.key,
    data: { type: 'column', status: column.key },
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    borderColor: isOver ? undefined : column.color,
  };

  return (
    <section
      ref={(node) => {
        setSortableRef(node);
        setDroppableRef(node);
      }}
      style={style}
      aria-label={column.label}
      className={`rounded-xl border-2 p-3.5 transition-colors min-h-[260px] flex flex-col ${
        isColumnDragging ? 'opacity-50 ring-2 ring-indigo-500 z-20' : ''
      } ${
        isOver
          ? 'border-indigo-400 bg-indigo-50/40 dark:border-indigo-600 dark:bg-indigo-950/20'
          : 'bg-slate-100/70 dark:bg-zinc-900/60'
      }`}
    >
      <div className="flex items-center justify-between px-1 pb-3 gap-2">
        <div
          {...attributes}
          {...listeners}
          title="Drag to reorder column"
          className="flex items-center gap-2 min-w-0 cursor-grab active:cursor-grabbing touch-none flex-1"
        >
          <GripHorizontal className="h-4 w-4 text-slate-400 shrink-0" />
          <span
            className="h-2.5 w-2.5 rounded-full shrink-0"
            style={{ backgroundColor: column.color }}
          />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
            {column.label}
          </h2>
          <span className="rounded-full bg-slate-200 dark:bg-zinc-800 px-2 py-0.5 text-xs font-medium text-slate-700 dark:text-zinc-300 tabular-nums shrink-0">
            {tasks.length}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isPrivileged && onEditColumn && (
            <button
              type="button"
              onClick={() => onEditColumn(column)}
              title={`Edit ${column.label} column`}
              aria-label={`Edit ${column.label} column`}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 transition-colors"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
          )}
          {!column.is_default && onDeleteColumn && (
            <button
              type="button"
              onClick={() => onDeleteColumn(column)}
              title={`Delete ${column.label} column`}
              aria-label={`Delete ${column.label} column`}
              className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          {isPrivileged && (
            <button
              type="button"
              onClick={onAddClick}
              title={`Add task (${column.label})`}
              aria-label={`New task from ${column.label} column`}
              className="rounded-lg p-1 text-slate-500 hover:bg-slate-200/80 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 transition-colors"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <SortableContext
        items={tasks.map((t) => t.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-3 flex-1">
          {tasks.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-zinc-700 p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
              No tasks in {column.label.toLowerCase()}.
            </div>
          ) : (
            tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                columns={allColumns}
                selectedDate={selectedDate}
                isPrivileged={isPrivileged}
                canMove={isPrivileged || task.assignee_id === currentProfileId}
                onOpenDetail={onOpenDetail}
                onEdit={onEdit}
                onDelete={onDelete}
                onMoveTo={onMoveTo}
                onOpenEmployeeDay={onOpenEmployeeDay}
              />
            ))
          )}
        </div>
      </SortableContext>
    </section>
  );
}
