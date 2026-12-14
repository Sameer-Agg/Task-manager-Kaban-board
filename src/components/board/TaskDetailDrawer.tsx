'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, Calendar, Clock, ExternalLink, History, Link2, User, X } from 'lucide-react';
import type { TaskWithAssignee } from '@/app/api/tasks/route';
import type { EnrichedTaskEvent } from '@/app/api/tasks/[id]/events/route';

interface TaskDetailDrawerProps {
  task: TaskWithAssignee;
  onClose: () => void;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function TaskDetailDrawer({ task, onClose }: TaskDetailDrawerProps) {
  const [events, setEvents] = useState<EnrichedTaskEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(`/api/tasks/${task.id}/events`);
        const json = (await res.json()) as {
          events?: EnrichedTaskEvent[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? 'Failed to load status history.');
        } else {
          setEvents(json.events ?? []);
        }
      } catch {
        if (active) setError('Network error while loading history.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [task.id]);

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-task-title"
      onClick={onClose}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="animate-drawer-in h-full w-full max-w-md bg-white dark:bg-zinc-900 border-l border-slate-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-zinc-800 px-6 py-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              {task.status.replace('_', ' ')}
            </p>
            <h2
              id="drawer-task-title"
              className="mt-0.5 text-lg font-bold text-slate-900 dark:text-zinc-100 break-words"
            >
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {task.description && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5">
                Description
              </h3>
              <p className="text-sm text-slate-700 dark:text-zinc-300 whitespace-pre-wrap">
                {task.description}
              </p>
            </div>
          )}

          {Array.isArray(task.links) && task.links.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 mb-2">
                <Link2 className="h-3.5 w-3.5" />
                Project Links
              </h3>
              <ul className="space-y-1.5">
                {task.links.map((url, idx) => (
                  <li key={`${url}-${idx}`}>
                    <a
                      href={url.startsWith('http') ? url : `https://${url}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm text-indigo-600 dark:text-indigo-400 hover:underline break-all"
                    >
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                      <span>{url}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/50 p-4 text-xs">
            <div>
              <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <User className="h-3.5 w-3.5" /> Assignee
              </span>
              <p className="mt-1 font-medium text-slate-900 dark:text-zinc-100">
                {task.assignee ? task.assignee.full_name : 'Unassigned'}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-zinc-400">Priority</span>
              <p className="mt-1 font-medium capitalize text-slate-900 dark:text-zinc-100">
                {task.priority}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" /> Task Date
              </span>
              <p className="mt-1 font-medium text-slate-900 dark:text-zinc-100">
                {task.task_date}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> Due Date
              </span>
              <p className="mt-1 font-medium text-slate-900 dark:text-zinc-100">
                {task.due_date || '—'}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-zinc-400">Started At</span>
              <p className="mt-1 font-medium text-slate-900 dark:text-zinc-100">
                {formatDateTime(task.started_at)}
              </p>
            </div>
            <div>
              <span className="text-slate-500 dark:text-zinc-400">Completed At</span>
              <p className="mt-1 font-medium text-slate-900 dark:text-zinc-100">
                {formatDateTime(task.completed_at)}
              </p>
            </div>
          </div>

          {/* Status History */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 mb-3">
              <History className="h-3.5 w-3.5" />
              Status History
            </h3>

            {loading ? (
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-12 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800"
                  />
                ))}
              </div>
            ) : error ? (
              <div className="flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : events.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                No history events recorded yet.
              </p>
            ) : (
              <ol className="space-y-3 border-l-2 border-slate-200 dark:border-zinc-800 pl-4 ml-1.5">
                {events.map((ev) => (
                  <li key={ev.id} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-indigo-500 ring-2 ring-white dark:ring-zinc-900" />
                    <p className="font-medium text-slate-900 dark:text-zinc-100">
                      {ev.from_status
                        ? `${ev.from_status.replace('_', ' ')} → ${ev.to_status.replace('_', ' ')}`
                        : `Created (${ev.to_status.replace('_', ' ')})`}
                    </p>
                    {ev.note && (
                      <p className="text-slate-600 dark:text-zinc-400 mt-0.5">{ev.note}</p>
                    )}
                    <p className="text-slate-400 dark:text-zinc-500 mt-0.5">
                      {ev.actor ? ev.actor.full_name : task.assignee?.full_name ?? 'Employee'} •{' '}
                      {formatDateTime(ev.created_at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
