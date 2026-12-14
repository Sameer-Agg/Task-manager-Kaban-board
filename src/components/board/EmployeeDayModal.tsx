'use client';

import React, { useEffect, useState } from 'react';
import { AlertCircle, Clock, X } from 'lucide-react';
import type { TimelineEntry } from '@/app/api/employees/[id]/timeline/route';

interface EmployeeDayModalProps {
  employeeId: string;
  date: string;
  onClose: () => void;
}

function describeEvent(entry: TimelineEntry): string {
  if (!entry.from_status) {
    return `Assigned '${entry.task_title}'`;
  }
  if (entry.from_status !== 'in_progress' && entry.to_status === 'in_progress') {
    return `Started '${entry.task_title}'`;
  }
  if (entry.to_status === 'done') {
    return `Finished '${entry.task_title}'`;
  }
  if (entry.to_status === 'assigned') {
    return `Moved '${entry.task_title}' back to Assigned`;
  }
  return entry.note || `Updated '${entry.task_title}'`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function EmployeeDayModal({
  employeeId,
  date,
  onClose,
}: EmployeeDayModalProps) {
  const [employeeName, setEmployeeName] = useState<string>('Employee');
  const [jobTitle, setJobTitle] = useState<string>('');
  const [timeline, setTimeline] = useState<TimelineEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch(
          `/api/employees/${employeeId}/timeline?date=${encodeURIComponent(date)}`
        );
        const json = (await res.json()) as {
          employee?: { full_name: string; job_title: string };
          timeline?: TimelineEntry[];
          error?: string;
        };
        if (!active) return;
        if (!res.ok) {
          setError(json.error ?? 'Failed to load timeline.');
        } else {
          setEmployeeName(json.employee?.full_name ?? 'Employee');
          setJobTitle(json.employee?.job_title ?? '');
          setTimeline(json.timeline ?? []);
        }
      } catch {
        if (active) setError('Network error while loading timeline.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [employeeId, date]);

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="employee-day-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl overflow-hidden"
      >
        <div className="flex items-start justify-between border-b border-slate-200 dark:border-zinc-800 px-6 py-4">
          <div>
            <h2
              id="employee-day-title"
              className="text-lg font-semibold text-slate-900 dark:text-zinc-100"
            >
              {employeeName}&rsquo;s Day
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {jobTitle ? `${jobTitle} • ` : ''}
              {date}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close day timeline"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-6">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-zinc-800"
                />
              ))}
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-3 text-sm text-rose-700 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : timeline.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-zinc-400">
              <Clock className="h-7 w-7 mx-auto mb-2 text-slate-400" />
              No activity logged on {date}.
            </div>
          ) : (
            <ol className="space-y-4 border-l-2 border-indigo-200 dark:border-indigo-900/60 pl-4 ml-1.5">
              {timeline.map((entry) => (
                <li key={entry.id} className="relative text-sm">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-indigo-600 ring-2 ring-white dark:ring-zinc-900" />
                  <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {formatTime(entry.created_at)}
                  </span>
                  <p className="text-slate-800 dark:text-zinc-200 mt-0.5">
                    {describeEvent(entry)}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
