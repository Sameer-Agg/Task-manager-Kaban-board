'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ChevronDown,
  ChevronRight,
  Menu,
  Moon,
  MoreVertical,
  Pencil,
  Plus,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import {
  EmployeeModal,
  type EmployeeWithCount,
} from '@/components/employees/EmployeeModal';
import { DeleteEmployeeDialog } from '@/components/employees/DeleteEmployeeDialog';
import type { Profile } from '@/types/database';

const NAV_ITEMS = [
  { label: 'Employees', href: '/employees', icon: Users, hasDropdown: true },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, profiles, configError, refreshProfiles } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const pathname = usePathname();
  const router = useRouter();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [employeesExpanded, setEmployeesExpanded] = useState(true);
  const [openMenuEmployeeId, setOpenMenuEmployeeId] = useState<string | null>(null);
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<EmployeeWithCount | null>(null);
  const [deletingEmployee, setDeletingEmployee] = useState<Profile | null>(null);

  if (configError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-zinc-950">
        <div className="max-w-md w-full rounded-xl border border-amber-200 dark:border-amber-900/50 bg-white dark:bg-zinc-900 p-6 shadow-sm">
          <h1 className="text-lg font-semibold text-amber-700 dark:text-amber-400">
            Supabase Configuration Required
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400">
            {configError}
          </p>
          <p className="mt-3 text-xs text-slate-500 dark:text-zinc-500">
            Add <code className="font-mono">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> to{' '}
            <code className="font-mono">.env</code> and restart the dev server.
          </p>
        </div>
      </div>
    );
  }

  const notifyEmployeesChanged = () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('teamboard-employees-changed'));
    }
  };

  const handleEmployeeSaved = async (_saved: EmployeeWithCount, isNew: boolean) => {
    setEmployeeModalOpen(false);
    setEditingEmployee(null);
    setEmployeesExpanded(true);
    showToast(isNew ? 'Employee added successfully.' : 'Employee updated successfully.');
    await refreshProfiles();
    notifyEmployeesChanged();
  };

  const handleEmployeeDeleted = async (deletedId: string) => {
    setDeletingEmployee(null);
    setOpenMenuEmployeeId(null);
    showToast('Employee deleted.');
    await refreshProfiles();
    notifyEmployeesChanged();
    if (pathname === `/employees/${deletedId}`) {
      router.replace('/employees');
    }
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="overflow-y-auto">
        <div className="flex items-center gap-2.5 px-4 py-5 border-b border-slate-200 dark:border-zinc-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold text-sm">
            TB
          </div>
          <div>
            <span className="text-base font-bold tracking-tight text-slate-900 dark:text-zinc-100">
              TeamBoard
            </span>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-none mt-0.5">
              Daily Work Kanban
            </p>
          </div>
        </div>

        <nav className="mt-4 space-y-1 px-3" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/employees'
                ? pathname === '/employees'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            if (item.hasDropdown) {
              return (
                <div key={item.href} className="space-y-1">
                  <div
                    className={`flex items-center justify-between rounded-lg transition-colors ${
                      active || pathname.startsWith('/employees/')
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                    }`}
                  >
                    <Link
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex flex-1 items-center gap-3 px-3 py-2.5 text-sm font-medium min-w-0"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>

                    <div className="flex items-center gap-0.5 pr-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingEmployee(null);
                          setEmployeeModalOpen(true);
                          setMobileMenuOpen(false);
                        }}
                        title="Add employee"
                        aria-label="Add employee directly"
                        className="rounded-md p-1.5 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEmployeesExpanded((prev) => !prev);
                          setOpenMenuEmployeeId(null);
                        }}
                        aria-expanded={employeesExpanded}
                        aria-label="Toggle employee quick access list"
                        className="rounded-md p-1.5 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/50 transition-colors"
                      >
                        {employeesExpanded ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {employeesExpanded && (
                    <div className="animate-fade-in ml-4 pl-3 border-l border-slate-200 dark:border-zinc-800 space-y-0.5 py-1">
                      {profiles.length === 0 ? (
                        <p className="px-2 py-1.5 text-xs text-slate-400 dark:text-zinc-500">
                          No employees yet
                        </p>
                      ) : (
                        profiles.map((emp) => {
                          const empHref = `/employees/${emp.id}`;
                          const empActive = pathname === empHref;
                          const menuOpen = openMenuEmployeeId === emp.id;

                          return (
                            <div key={emp.id} className="relative group">
                              <div
                                className={`flex items-center justify-between rounded-md transition-colors ${
                                  empActive
                                    ? 'bg-indigo-100/80 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-200'
                                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                                }`}
                              >
                                <Link
                                  href={empHref}
                                  onClick={() => {
                                    setMobileMenuOpen(false);
                                    setOpenMenuEmployeeId(null);
                                  }}
                                  className="flex flex-1 items-center gap-2 px-2 py-1.5 text-xs font-medium min-w-0"
                                >
                                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 text-[9px] font-semibold">
                                    {getInitials(emp.full_name)}
                                  </span>
                                  <span className="truncate">{emp.full_name}</span>
                                </Link>

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setOpenMenuEmployeeId((prev) =>
                                      prev === emp.id ? null : emp.id
                                    );
                                  }}
                                  aria-label={`Options for ${emp.full_name}`}
                                  className="mr-1 rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                                >
                                  <MoreVertical className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              {menuOpen && (
                                <div className="animate-fade-in mx-1 my-1 flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-1 shadow-xs">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuEmployeeId(null);
                                      setEditingEmployee({ ...emp, open_tasks_count: 0 });
                                      setEmployeeModalOpen(true);
                                      setMobileMenuOpen(false);
                                    }}
                                    className="flex-1 flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
                                  >
                                    <Pencil className="h-3 w-3" />
                                    <span>Edit</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMenuEmployeeId(null);
                                      setDeletingEmployee(emp);
                                      setMobileMenuOpen(false);
                                    }}
                                    className="flex-1 flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-200 dark:border-zinc-800 p-3 space-y-2">
        <div className="flex items-center gap-3 rounded-lg px-2 py-2">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300 text-xs font-semibold">
            AD
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-900 dark:text-zinc-100">
              {profile.full_name}
            </p>
            <p className="truncate text-xs text-slate-500 dark:text-zinc-400 capitalize">
              {profile.role}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-zinc-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 dark:bg-zinc-950">
      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-indigo-600 text-white font-bold text-xs">
            TB
          </div>
          <span className="font-bold text-slate-900 dark:text-zinc-100">TeamBoard</span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label="Toggle navigation menu"
          className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-white dark:bg-zinc-900 border-r border-slate-200 dark:border-zinc-800 z-10">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col border-r border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        {SidebarContent}
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-x-hidden">{children}</main>

      {employeeModalOpen && (
        <EmployeeModal
          employee={editingEmployee}
          onClose={() => {
            setEmployeeModalOpen(false);
            setEditingEmployee(null);
          }}
          onSaved={handleEmployeeSaved}
        />
      )}

      {deletingEmployee && (
        <DeleteEmployeeDialog
          employee={deletingEmployee}
          onCancel={() => setDeletingEmployee(null)}
          onDeleted={handleEmployeeDeleted}
          onError={(msg) => showToast(msg, 'error')}
        />
      )}
    </div>
  );
}
