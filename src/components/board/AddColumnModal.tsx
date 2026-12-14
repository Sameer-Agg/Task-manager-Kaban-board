'use client';

import React, { useState } from 'react';
import { AlertCircle, X } from 'lucide-react';
import type { BoardColumn } from '@/types/database';

const COLOR_PRESETS = [
  '#6366f1', // Indigo
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#f59e0b', // Amber
  '#10b981', // Emerald
  '#06b6d4', // Cyan
  '#64748b', // Slate
];

interface AddColumnModalProps {
  column?: BoardColumn | null;
  onClose: () => void;
  onCreated: (column: BoardColumn) => void;
  onUpdated?: (column: BoardColumn) => void;
}

export function AddColumnModal({
  column = null,
  onClose,
  onCreated,
  onUpdated,
}: AddColumnModalProps) {
  const isEdit = Boolean(column);
  const [label, setLabel] = useState(column?.label ?? '');
  const [color, setColor] = useState(column?.color ?? COLOR_PRESETS[0]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!label.trim()) {
      setError('Column name is required.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isEdit ? `/api/columns/${column!.id}` : '/api/columns';
      const method = isEdit ? 'PATCH' : 'POST';
      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: label.trim(), color }),
      });
      const json = (await res.json()) as { column?: BoardColumn; error?: string };
      if (!res.ok || !json.column) {
        setError(json.error ?? 'Failed to save column.');
        return;
      }
      if (isEdit && onUpdated) {
        onUpdated(json.column);
      } else {
        onCreated(json.column);
      }
    } catch {
      setError('Network error while saving column.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-column-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in w-full max-w-sm rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-5 py-4">
          <h2
            id="add-column-title"
            className="text-base font-semibold text-slate-900 dark:text-zinc-100"
          >
            {isEdit ? 'Edit Column' : 'Add Column'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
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
              htmlFor="column-label"
              className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1"
            >
              Column Name <span className="text-rose-500">*</span>
            </label>
            <input
              id="column-label"
              type="text"
              required
              autoFocus
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Review, Blocked, QA..."
              className="w-full rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <span className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-2">
              Accent Color
            </span>
            <div className="flex items-center gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  aria-label={`Select color ${preset}`}
                  className={`h-7 w-7 rounded-full transition-transform ${
                    color === preset ? 'scale-110 ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-zinc-900' : ''
                  }`}
                  style={{ backgroundColor: preset }}
                />
              ))}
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
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Add Column'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
