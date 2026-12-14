'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, Download, RefreshCw } from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import { ReportsSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { downloadCsv } from '@/lib/csv';
import { getCached, setCached } from '@/lib/cache';
import type {
  ActivityLogRow,
  DailyCompletedRow,
  EmployeeReportRow,
} from '@/app/api/reports/route';

type RangePreset = 'today' | 'week' | 'month' | 'custom';

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getPresetDates(preset: Exclude<RangePreset, 'custom'>): {
  start: string;
  end: string;
} {
  const now = new Date();
  const end = formatDate(now);

  if (preset === 'today') {
    return { start: end, end };
  }
  if (preset === 'week') {
    const startDt = new Date(now);
    const dayOfWeek = startDt.getDay();
    const diff = dayOfWeek === 0 ? 6 : dayOfWeek - 1; // Monday start
    startDt.setDate(startDt.getDate() - diff);
    return { start: formatDate(startDt), end };
  }
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  return { start: formatDate(monthStart), end };
}

function formatDuration(minutes: number | null): string {
  if (minutes === null) return '—';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return `${hrs}h ${mins}m`;
}

export default function ReportsPage() {
  const { profile, loading: authLoading } = useAuth();
  const router = useRouter();

  const [preset, setPreset] = useState<RangePreset>('week');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const [employeeStats, setEmployeeStats] = useState<EmployeeReportRow[]>([]);
  const [dailyCompleted, setDailyCompleted] = useState<DailyCompletedRow[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityLogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [logEmployeeFilter, setLogEmployeeFilter] = useState<string>('all');

  useEffect(() => {
    if (!authLoading && profile.role === 'employee') {
      router.replace('/board');
    }
  }, [authLoading, profile.role, router]);

  useEffect(() => {
    queueMicrotask(() => {
      const initial = getPresetDates('week');
      setStartDate(initial.start);
      setEndDate(initial.end);
    });
  }, []);

  const fetchReport = useCallback(async (start: string, end: string) => {
    if (!start || !end) return;
    const cacheKey = `report:${start}:${end}`;
    const cached = getCached<{
      employeeStats: EmployeeReportRow[];
      dailyCompleted: DailyCompletedRow[];
      activityLog: ActivityLogRow[];
    }>(cacheKey);

    setError(null);
    if (cached) {
      setEmployeeStats(cached.employeeStats);
      setDailyCompleted(cached.dailyCompleted);
      setActivityLog(cached.activityLog);
      setLoading(false);
    } else {
      setLoading(true);
    }

    try {
      const res = await fetch(
        `/api/reports?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
      );
      const json = (await res.json()) as {
        employeeStats?: EmployeeReportRow[];
        dailyCompleted?: DailyCompletedRow[];
        activityLog?: ActivityLogRow[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? 'Failed to load report.');
        return;
      }
      const next = {
        employeeStats: json.employeeStats ?? [],
        dailyCompleted: json.dailyCompleted ?? [],
        activityLog: json.activityLog ?? [],
      };
      setEmployeeStats(next.employeeStats);
      setDailyCompleted(next.dailyCompleted);
      setActivityLog(next.activityLog);
      setCached(cacheKey, next);
    } catch {
      if (!cached) setError('Network error while loading report.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (profile.role !== 'employee' && startDate && endDate) {
      queueMicrotask(() => {
        void fetchReport(startDate, endDate);
      });
    }
  }, [profile.role, startDate, endDate, fetchReport]);

  const handlePresetChange = (nextPreset: RangePreset) => {
    setPreset(nextPreset);
    if (nextPreset !== 'custom') {
      const range = getPresetDates(nextPreset);
      setStartDate(range.start);
      setEndDate(range.end);
    }
  };

  const filteredLog = useMemo(() => {
    if (logEmployeeFilter === 'all') return activityLog;
    return activityLog.filter(
      (row) =>
        row.actor_id === logEmployeeFilter || row.assignee_id === logEmployeeFilter
    );
  }, [activityLog, logEmployeeFilter]);

  const handleExportEmployeesCsv = () => {
    downloadCsv(
      `teamboard-employee-report-${startDate}-to-${endDate}.csv`,
      [
        'Name',
        'Email',
        'Job Title',
        'Assigned',
        'Started',
        'Completed',
        'Overdue',
        'Completion Rate (%)',
        'Avg Time (min)',
      ],
      employeeStats.map((r) => [
        r.full_name,
        r.email,
        r.job_title,
        r.tasks_assigned,
        r.tasks_started,
        r.tasks_completed,
        r.tasks_overdue,
        r.completion_rate,
        r.avg_duration_minutes ?? '',
      ])
    );
  };

  const handleExportActivityCsv = () => {
    downloadCsv(
      `teamboard-activity-log-${startDate}-to-${endDate}.csv`,
      ['Timestamp', 'Task', 'Employee', 'From Status', 'To Status', 'Note'],
      filteredLog.map((r) => [
        r.created_at,
        r.task_title,
        r.actor_name,
        r.from_status ?? '',
        r.to_status,
        r.note ?? '',
      ])
    );
  };

  return (
    <AppShell>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Header + Range Selector */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
              Reports &amp; Analytics
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Team productivity, completion rates, and activity logs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['today', 'week', 'month', 'custom'] as RangePreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handlePresetChange(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  preset === p
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                {p === 'week' ? 'This Week' : p === 'month' ? 'This Month' : p}
              </button>
            ))}

            {preset === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  aria-label="Start date"
                  className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                />
                <span className="text-xs text-slate-400">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  aria-label="End date"
                  className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <ReportsSkeleton />
        ) : error ? (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-6 text-center">
            <AlertCircle className="h-6 w-6 text-rose-600 dark:text-rose-400 mx-auto" />
            <p className="mt-2 text-sm font-medium text-rose-800 dark:text-rose-300">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void fetchReport(startDate, endDate)}
              className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-300 dark:border-rose-800 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        ) : (
          <>
            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 mb-4">
                  Tasks Completed Per Day
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyCompleted}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar
                        dataKey="completed_count"
                        name="Completed"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-xs">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 mb-4">
                  Status Split Per Employee
                </h2>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={employeeStats}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="full_name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="assigned_count" name="Assigned" stackId="a" fill="#94a3b8" />
                      <Bar dataKey="in_progress_count" name="In Progress" stackId="a" fill="#f59e0b" />
                      <Bar dataKey="done_count" name="Done" stackId="a" fill="#10b981" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Per-Employee Table */}
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                  Per-Employee Performance
                </h2>
                <button
                  type="button"
                  onClick={handleExportEmployeesCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-zinc-800 text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-zinc-950/50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3 text-right">Assigned</th>
                      <th className="px-4 py-3 text-right">Started</th>
                      <th className="px-4 py-3 text-right">Completed</th>
                      <th className="px-4 py-3 text-right">Overdue</th>
                      <th className="px-4 py-3 text-right">Completion Rate</th>
                      <th className="px-4 py-3 text-right">Avg Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {employeeStats.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-8 text-center text-sm text-slate-500 dark:text-zinc-400"
                        >
                          No employee data for this date range.
                        </td>
                      </tr>
                    ) : (
                      employeeStats.map((row) => (
                        <tr key={row.employee_id}>
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-zinc-100 whitespace-nowrap">
                            {row.full_name}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums">{row.tasks_assigned}</td>
                          <td className="px-4 py-3 text-right tabular-nums">{row.tasks_started}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                            {row.tasks_completed}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                            {row.tasks_overdue}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums font-medium">
                            {row.completion_rate}%
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-600 dark:text-zinc-400">
                            {formatDuration(row.avg_duration_minutes)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Daily Activity Log */}
            <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-zinc-800">
                <h2 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                  Daily Activity Log
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={logEmployeeFilter}
                    onChange={(e) => setLogEmployeeFilter(e.target.value)}
                    aria-label="Filter activity log by employee"
                    className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-1.5 text-xs text-slate-900 dark:text-zinc-100"
                  >
                    <option value="all">All Employees</option>
                    {employeeStats.map((emp) => (
                      <option key={emp.employee_id} value={emp.employee_id}>
                        {emp.full_name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleExportActivityCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-zinc-800 text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-zinc-950/50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Task</th>
                      <th className="px-4 py-3">Employee</th>
                      <th className="px-4 py-3">Transition</th>
                      <th className="px-4 py-3">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {filteredLog.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-sm text-slate-500 dark:text-zinc-400"
                        >
                          No activity events in this range.
                        </td>
                      </tr>
                    ) : (
                      filteredLog.map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                            {new Date(ev.created_at).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-900 dark:text-zinc-100">
                            {ev.task_title}
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                            {ev.actor_name}
                          </td>
                          <td className="px-4 py-3 text-xs whitespace-nowrap">
                            {ev.from_status
                              ? `${ev.from_status.replace('_', ' ')} → ${ev.to_status.replace('_', ' ')}`
                              : `Created (${ev.to_status.replace('_', ' ')})`}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-zinc-400">
                            {ev.note || '—'}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
