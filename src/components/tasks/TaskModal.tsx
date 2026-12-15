'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Check, Link2, Plus, Trash2, X } from 'lucide-react';
import type { Profile, TaskPriority, TaskStatus } from '@/types/database';
import type { TaskWithAssignee } from '@/app/api/tasks/route';

interface TaskModalProps {
  task: TaskWithAssignee | null;
  activeEmployees: Profile[];
  actorId: string;
  defaultAssigneeId?: string;
  defaultStatus?: TaskStatus;
  onClose: () => void;
  onCreated: (tasks: TaskWithAssignee[]) => void;
  onUpdated: (task: TaskWithAssignee) => void;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function TaskModal({
  task,
  activeEmployees,
  actorId,
  defaultAssigneeId,
  defaultStatus = 'assigned',
  onClose,
  onCreated,
  onUpdated,
}: TaskModalProps) {
  const isEdit = Boolean(task);

  const [title, setTitle] = useState(task?.title ?? '');
  const [description, setDescription] = useState(task?.description ?? '');
  const [links, setLinks] = useState<string[]>(
    task?.links && task.links.length > 0 ? task.links : ['']
  );
  const [selectedAssignees, setSelectedAssignees] = useState<string[]>(
    task?.assignee_id
      ? [task.assignee_id]
      : defaultAssigneeId
      ? [defaultAssigneeId]
      : []
  );
  const [singleAssignee, setSingleAssignee] = useState<string>(task?.assignee_id ?? '');
  const [priority, setPriority] = useState<TaskPriority>(task?.priority ?? 'medium');
  const [taskDate, setTaskDate] = useState(task?.task_date ?? getTodayDateString());
  const [dueDate, setDueDate] = useState(task?.due_date ?? '');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAssignee = (id: string) => {
    setSelectedAssignees((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }
    if (!taskDate) {
      setError('Task date is required.');
      return;
    }

    const cleanedLinks = links.map((l) => l.trim()).filter(Boolean);

    setSubmitting(true);
    try {
      if (isEdit && task) {
        const res = await fetch(`/api/tasks/${task.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim() || null,
            links: cleanedLinks,
            assignee_id: singleAssignee || null,
            priority,
            task_date: taskDate,
            due_date: dueDate || null,
            actor_id: actorId,
          }),
        });
        const json = (await res.json()) as { task?: TaskWithAssignee; error?: string };
        if (!res.ok || !json.task) {
          setError(json.error ?? 'Failed to update task.');
          return;
        }
        onUpdated(json.task);
      } else {
        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim() || null,
            links: cleanedLinks,
            assignee_ids: selectedAssignees,
            priority,
            status: defaultStatus,
            task_date: taskDate,
            due_date: dueDate || null,
            actor_id: actorId,
          }),
        });
        const json = (await res.json()) as { tasks?: TaskWithAssignee[]; error?: string };
        if (!res.ok || !json.tasks) {
          setError(json.error ?? 'Failed to create task.');
          return;
        }
        onCreated(json.tasks);
      }
    } catch {
      setError('Network error while saving task.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-modal-title"
    >
      <div className="animate-modal-in w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl my-auto">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-6 py-4">
          <h2
            id="task-modal-title"
            className="text-lg font-semibold text-slate-900 dark:text-zinc-100"
          >
            {isEdit ? 'Edit Task' : 'New Task'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-sm text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="task-title"
              className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Title <span className="text-rose-500">*</span>
            </label>
            <input
              id="task-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Prepare daily standup report"
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="task-description"
              className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Description
            </label>
            <textarea
              id="task-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add details, links, or acceptance criteria..."
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {/* Project Links */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-zinc-300">
                <Link2 className="h-3.5 w-3.5 text-slate-400" />
                Project Links
              </span>
              <button
                type="button"
                onClick={() => setLinks((prev) => [...prev, ''])}
                title="Add another link"
                aria-label="Add another link"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-zinc-700 px-2 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add link</span>
              </button>
            </div>
            <div className="space-y-2 max-h-36 overflow-y-auto pr-0.5">
              {links.map((linkVal, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="url"
                    value={linkVal}
                    onChange={(e) =>
                      setLinks((prev) =>
                        prev.map((item, i) => (i === idx ? e.target.value : item))
                      )
                    }
                    placeholder="https://github.com/org/repo or project URL"
                    aria-label={`Project link ${idx + 1}`}
                    className="flex-1 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                  {links.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setLinks((prev) => prev.filter((_, i) => i !== idx))
                      }
                      title="Remove link"
                      aria-label={`Remove link ${idx + 1}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Assignee */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor={isEdit ? 'task-assignee-single' : undefined}
                className="block text-sm font-medium text-slate-700 dark:text-zinc-300"
              >
                {isEdit ? 'Assignee' : 'Assign To (select one or more)'}
              </label>
              {!isEdit && activeEmployees.length > 1 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedAssignees(
                      selectedAssignees.length === activeEmployees.length
                        ? []
                        : activeEmployees.map((e) => e.id)
                    )
                  }
                  className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  {selectedAssignees.length === activeEmployees.length
                    ? 'Clear all'
                    : 'Select all'}
                </button>
              )}
            </div>

            {activeEmployees.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 dark:border-zinc-700 p-3 text-xs text-slate-500 dark:text-zinc-400">
                No active employees found.{' '}
                <Link href="/employees" className="text-indigo-600 dark:text-indigo-400 underline">
                  Add employees
                </Link>{' '}
                or save as unassigned.
              </p>
            ) : isEdit ? (
              <select
                id="task-assignee-single"
                value={singleAssignee}
                onChange={(e) => setSingleAssignee(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">Unassigned</option>
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name} ({emp.role})
                  </option>
                ))}
              </select>
            ) : (
              <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-300 dark:border-zinc-700 divide-y divide-slate-100 dark:divide-zinc-800">
                {activeEmployees.map((emp) => {
                  const checked = selectedAssignees.includes(emp.id);
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => toggleAssignee(emp.id)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left text-sm transition-colors ${
                        checked
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-900 dark:text-indigo-200'
                          : 'hover:bg-slate-50 dark:hover:bg-zinc-800/60 text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      <span className="truncate">
                        {emp.full_name}{' '}
                        <span className="text-xs text-slate-400 dark:text-zinc-500">
                          ({emp.job_title || emp.role})
                        </span>
                      </span>
                      <span
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                          checked
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-300 dark:border-zinc-600'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            {!isEdit && selectedAssignees.length > 1 && (
              <p className="mt-1 text-xs text-indigo-600 dark:text-indigo-400">
                Creates {selectedAssignees.length} separate tasks (one per selected employee).
              </p>
            )}
          </div>

          {/* Priority + Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="task-priority"
                className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
              >
                Priority
              </label>
              <select
                id="task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="task-date"
                className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
              >
                Task Date <span className="text-rose-500">*</span>
              </label>
              <input
                id="task-date"
                type="date"
                required
                value={taskDate}
                onChange={(e) => setTaskDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="task-due-date"
                className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
              >
                Due Date
              </label>
              <input
                id="task-due-date"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
