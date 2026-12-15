'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  KanbanSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { AppShell } from '@/components/AppShell';
import {
  EmployeeModal,
  type EmployeeWithCount,
} from '@/components/employees/EmployeeModal';
import { EmployeesTableSkeleton } from '@/components/ui/Skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { getCached, setCached } from '@/lib/cache';
import type { UserRole } from '@/types/database';

const ROLE_BADGE_STYLES: Record<UserRole, string> = {
  admin: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
  manager: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
  employee: 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300',
};

export default function EmployeesPage() {
  const { refreshProfiles } = useAuth();
  const { showToast } = useToast();

  const [employees, setEmployees] = useState<EmployeeWithCount[]>(
    () => getCached<EmployeeWithCount[]>('employees') ?? []
  );
  const [loading, setLoading] = useState(
    () => getCached<EmployeeWithCount[]>('employees') === null
  );
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeWithCount | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchEmployees = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch('/api/employees');
      const json = (await res.json()) as {
        employees?: EmployeeWithCount[];
        error?: string;
      };
      if (!res.ok) {
        setError(json.error ?? 'Failed to load employees.');
        return;
      }
      const list = json.employees ?? [];
      setEmployees(list);
      setCached('employees', list);
    } catch {
      setError('Network error while loading employees.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      void fetchEmployees();
    });

    const handleRefresh = () => {
      void fetchEmployees();
    };
    window.addEventListener('teamboard-employees-changed', handleRefresh);
    return () => {
      window.removeEventListener('teamboard-employees-changed', handleRefresh);
    };
  }, [fetchEmployees]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      if (roleFilter !== 'all' && emp.role !== roleFilter) return false;
      if (!q) return true;
      return (
        emp.full_name.toLowerCase().includes(q) ||
        (emp.email ?? '').toLowerCase().includes(q) ||
        emp.job_title.toLowerCase().includes(q)
      );
    });
  }, [employees, searchQuery, roleFilter]);

  const handleSaved = async (saved: EmployeeWithCount, isNew: boolean) => {
    setEmployees((prev) =>
      isNew ? [...prev, saved] : prev.map((e) => (e.id === saved.id ? saved : e))
    );
    setModalOpen(false);
    setEditingEmployee(null);
    showToast(isNew ? 'Employee added successfully.' : 'Employee updated successfully.');
    await refreshProfiles();
  };

  const handleToggleActive = async (emp: EmployeeWithCount) => {
    setTogglingId(emp.id);
    try {
      const res = await fetch(`/api/employees/${emp.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !emp.is_active }),
      });
      const json = (await res.json()) as { employee?: EmployeeWithCount; error?: string };
      if (!res.ok || !json.employee) {
        showToast(json.error ?? 'Failed to update employee status.', 'error');
        return;
      }
      setEmployees((prev) =>
        prev.map((e) =>
          e.id === emp.id ? { ...e, is_active: json.employee!.is_active } : e
        )
      );
      showToast(
        json.employee.is_active
          ? `${emp.full_name} reactivated.`
          : `${emp.full_name} deactivated.`
      );
      await refreshProfiles();
    } catch {
      showToast('Network error while updating status.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  return (
    <AppShell>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200 dark:border-zinc-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-zinc-100">
              Employees
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
              Manage team members, roles, and active status.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingEmployee(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Add Employee</span>
          </button>
        </div>

        {/* Search & Role Filter */}
        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, or job title..."
              aria-label="Search employees"
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
            aria-label="Filter by role"
            className="rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          >
            <option value="all">All Roles</option>
            <option value="admin">Admin</option>
            <option value="manager">Manager</option>
            <option value="employee">Employee</option>
          </select>
        </div>

        {/* Content */}
        <div className="mt-6">
          {loading ? (
            <EmployeesTableSkeleton />
          ) : error ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-6 text-center">
              <AlertCircle className="h-6 w-6 text-rose-600 dark:text-rose-400 mx-auto" />
              <p className="mt-2 text-sm font-medium text-rose-800 dark:text-rose-300">
                {error}
              </p>
              <button
                type="button"
                onClick={fetchEmployees}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-rose-300 dark:border-rose-800 px-3 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : filteredEmployees.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-10 text-center">
              <Users className="h-8 w-8 text-slate-400 mx-auto" />
              <h2 className="mt-3 text-base font-semibold text-slate-900 dark:text-zinc-100">
                {employees.length === 0 ? 'No employees yet' : 'No matching employees'}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-zinc-400">
                {employees.length === 0
                  ? 'Add your first employee to start assigning tasks on the board.'
                  : 'Try adjusting your search or role filter.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card View */}
              <div className="space-y-3 md:hidden">
                {filteredEmployees.map((emp) => (
                  <div
                    key={emp.id}
                    className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 shadow-xs space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/employees/${emp.id}`}
                          className="text-base font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-words"
                        >
                          {emp.full_name}
                        </Link>
                        <p className="text-xs text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {emp.job_title ? `${emp.job_title} • ` : ''}
                          {emp.email || 'No email'}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          emp.is_active
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        {emp.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-zinc-800">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                            ROLE_BADGE_STYLES[emp.role]
                          }`}
                        >
                          {emp.role}
                        </span>
                        <span className="text-xs text-slate-600 dark:text-zinc-400">
                          <strong className="text-slate-900 dark:text-zinc-100">
                            {emp.open_tasks_count}
                          </strong>{' '}
                          open
                        </span>
                      </div>

                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/employees/${emp.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300"
                        >
                          <KanbanSquare className="h-3.5 w-3.5" />
                          <span>Tasks</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingEmployee(emp);
                            setModalOpen(true);
                          }}
                          aria-label={`Edit ${emp.full_name}`}
                          className="rounded-lg border border-slate-200 dark:border-zinc-700 p-1.5 text-slate-600 dark:text-zinc-300"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={togglingId === emp.id}
                          onClick={() => handleToggleActive(emp)}
                          aria-label={
                            emp.is_active
                              ? `Deactivate ${emp.full_name}`
                              : `Reactivate ${emp.full_name}`
                          }
                          className={`rounded-lg border p-1.5 disabled:opacity-50 ${
                            emp.is_active
                              ? 'border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400'
                              : 'border-emerald-200 dark:border-emerald-900/60 text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {emp.is_active ? (
                            <UserX className="h-3.5 w-3.5" />
                          ) : (
                            <UserCheck className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs">
                <table className="min-w-full divide-y divide-slate-200 dark:divide-zinc-800 text-left text-sm">
                  <thead className="bg-slate-50 dark:bg-zinc-950/50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Job Title</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Open Tasks</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                    {filteredEmployees.map((emp) => (
                      <tr
                        key={emp.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <td className="px-4 py-3 font-medium whitespace-nowrap">
                          <Link
                            href={`/employees/${emp.id}`}
                            className="text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {emp.full_name}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                          {emp.email || '—'}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-zinc-400 whitespace-nowrap">
                          {emp.job_title || '—'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                              ROLE_BADGE_STYLES[emp.role]
                            }`}
                          >
                            {emp.role}
                          </span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              emp.is_active
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                            }`}
                          >
                            {emp.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-slate-900 dark:text-zinc-100 tabular-nums">
                          {emp.open_tasks_count}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/employees/${emp.id}`}
                              title="Open & manage tasks"
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/70"
                            >
                              <KanbanSquare className="h-3.5 w-3.5" />
                              <span>Tasks</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEmployee(emp);
                                setModalOpen(true);
                              }}
                              title="Edit employee"
                              aria-label={`Edit ${emp.full_name}`}
                              className="rounded-lg border border-slate-200 dark:border-zinc-700 p-1.5 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={togglingId === emp.id}
                              onClick={() => handleToggleActive(emp)}
                              title={emp.is_active ? 'Deactivate employee' : 'Reactivate employee'}
                              aria-label={
                                emp.is_active
                                  ? `Deactivate ${emp.full_name}`
                                  : `Reactivate ${emp.full_name}`
                              }
                              className={`rounded-lg border p-1.5 transition-colors disabled:opacity-50 ${
                                emp.is_active
                                  ? 'border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                                  : 'border-emerald-200 dark:border-emerald-900/60 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                              }`}
                            >
                              {emp.is_active ? (
                                <UserX className="h-3.5 w-3.5" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {modalOpen && (
        <EmployeeModal
          employee={editingEmployee}
          onClose={() => {
            setModalOpen(false);
            setEditingEmployee(null);
          }}
          onSaved={handleSaved}
        />
      )}
    </AppShell>
  );
}
