'use client';

import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { TaskWithAssignee } from '@/app/api/tasks/route';

interface DeleteTaskDialogProps {
  task: TaskWithAssignee;
  onCancel: () => void;
  onDeleted: (taskId: string) => void;
  onError: (message: string) => void;
}

export function DeleteTaskDialog({
  task,
  onCancel,
  onDeleted,
  onError,
}: DeleteTaskDialogProps) {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { deleted?: boolean; error?: string };
      if (!res.ok || !json.deleted) {
        onError(json.error ?? 'Failed to delete task.');
        return;
      }
      onDeleted(task.id);
    } catch {
      onError('Network error while deleting task.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-task-title"
    >
      <div className="animate-modal-in w-full max-w-sm rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2
              id="delete-task-title"
              className="text-base font-semibold text-slate-900 dark:text-zinc-100"
            >
              Delete Task
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Are you sure you want to delete{' '}
              <span className="font-medium text-slate-900 dark:text-zinc-100">
                &ldquo;{task.title}&rdquo;
              </span>
              ? This action cannot be undone.
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="rounded-lg border border-slate-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={deleting}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60"
          >
            {deleting ? 'Deleting...' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
