import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDailySummary,
  computeTimestampsForStatus,
  filterTasksByDate,
  shiftDate,
} from '../src/lib/board-helpers.ts';

test('shiftDate steps forward and backward across month boundaries', () => {
  assert.equal(shiftDate('2026-12-01', -1), '2026-11-30');
  assert.equal(shiftDate('2026-12-31', 1), '2027-01-01');
});

test('date filter shows only matching task_date when carryOver is false', () => {
  const tasks = [
    { id: '1', task_date: '2026-12-13', status: 'assigned' as const },
    { id: '2', task_date: '2026-12-13', status: 'done' as const },
    { id: '3', task_date: '2026-12-14', status: 'in_progress' as const },
    { id: '4', task_date: '2026-12-15', status: 'assigned' as const },
  ];

  const dec14 = filterTasksByDate(tasks, '2026-12-14', false);
  assert.deepEqual(
    dec14.map((t) => t.id),
    ['3']
  );
});

test('date filter includes unfinished earlier tasks when carryOver is true', () => {
  const tasks = [
    { id: '1', task_date: '2026-12-13', status: 'assigned' as const },
    { id: '2', task_date: '2026-12-13', status: 'done' as const },
    { id: '3', task_date: '2026-12-14', status: 'in_progress' as const },
    { id: '4', task_date: '2026-12-15', status: 'assigned' as const },
  ];

  const dec14Carry = filterTasksByDate(tasks, '2026-12-14', true);
  assert.deepEqual(
    dec14Carry.map((t) => t.id),
    ['1', '3']
  );
});

test('computeDailySummary computes counts and completion percentage for selected date', () => {
  const tasks = [
    { task_date: '2026-12-14', status: 'assigned' as const },
    { task_date: '2026-12-14', status: 'in_progress' as const },
    { task_date: '2026-12-14', status: 'done' as const },
    { task_date: '2026-12-14', status: 'done' as const },
    { task_date: '2026-12-13', status: 'done' as const },
  ];

  const summary = computeDailySummary(tasks, '2026-12-14');
  assert.deepEqual(summary, {
    total: 4,
    assigned: 1,
    inProgress: 1,
    done: 2,
    completionPct: 50,
  });
});

test('moving a task sets and clears started_at and completed_at timestamps', () => {
  const t0 = '2026-12-14T09:00:00.000Z';
  const t1 = '2026-12-14T10:30:00.000Z';
  const t2 = '2026-12-14T12:00:00.000Z';

  // Created -> assigned
  let state = { started_at: null as string | null, completed_at: null as string | null };

  // Move to in_progress -> sets started_at
  state = computeTimestampsForStatus(state, 'in_progress', t0);
  assert.deepEqual(state, { started_at: t0, completed_at: null });

  // Move to done -> preserves started_at, sets completed_at
  state = computeTimestampsForStatus(state, 'done', t1);
  assert.deepEqual(state, { started_at: t0, completed_at: t1 });

  // Move back to in_progress -> clears completed_at, preserves started_at
  state = computeTimestampsForStatus(state, 'in_progress', t2);
  assert.deepEqual(state, { started_at: t0, completed_at: null });

  // Move back to assigned -> clears both timestamps
  state = computeTimestampsForStatus(state, 'assigned', t2);
  assert.deepEqual(state, { started_at: null, completed_at: null });
});
