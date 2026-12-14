'use client';

import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { Profile, UserRole } from '@/types/database';

export interface EmployeeWithCount extends Profile {
  open_tasks_count: number;
}

interface EmployeeModalProps {
  employee: EmployeeWithCount | null;
  onClose: () => void;
  onSaved: (employee: EmployeeWithCount, isNew: boolean) => void;
}

export function EmployeeModal({ employee, onClose, onSaved }: EmployeeModalProps) {
  const isEdit = Boolean(employee);
  const [fullName, setFullName] = useState(employee?.full_name ?? '');
  const [email, setEmail] = useState(employee?.email ?? '');
  const [jobTitle, setJobTitle] = useState(employee?.job_title ?? '');
  const [role, setRole] = useState<UserRole>(employee?.role ?? 'employee');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Full name is required.');
      return;
    }
    if (!isEdit && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isEdit ? `/api/employees/${employee!.id}` : '/api/employees';
      const method = isEdit ? 'PATCH' : 'POST';
      const payload = isEdit
        ? { full_name: fullName.trim(), job_title: jobTitle.trim(), role }
        : {
            full_name: fullName.trim(),
            email: email.trim() ? email.trim().toLowerCase() : null,
            job_title: jobTitle.trim(),
            role,
          };

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const json = (await res.json()) as { employee?: EmployeeWithCount; error?: string };
      if (!res.ok || !json.employee) {
        setError(json.error ?? 'Failed to save employee.');
        return;
      }

      const saved: EmployeeWithCount = {
        ...json.employee,
        open_tasks_count: employee?.open_tasks_count ?? json.employee.open_tasks_count ?? 0,
      };
      onSaved(saved, !isEdit);
    } catch {
      setError('Network error while saving employee.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="employee-modal-title"
    >
      <div className="animate-modal-in w-full max-w-md rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-6 py-4">
          <h2
            id="employee-modal-title"
            className="text-lg font-semibold text-slate-900 dark:text-zinc-100"
          >
            {isEdit ? 'Edit Employee' : 'Add Employee'}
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
              htmlFor="emp-full-name"
              className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Full Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="emp-full-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Alex Rivera"
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="emp-email"
              className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Email
            </label>
            <input
              id="emp-email"
              type="email"
              disabled={isEdit}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@company.com (optional)"
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 disabled:opacity-60 disabled:cursor-not-allowed focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="emp-job-title"
              className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Job Title
            </label>
            <input
              id="emp-job-title"
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="Product Designer"
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="emp-role"
              className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Role
            </label>
            <select
              id="emp-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="employee">Employee</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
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
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Employee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
