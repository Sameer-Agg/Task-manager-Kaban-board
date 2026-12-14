-- Allow task_events rows to be cascade-deleted when their parent task is deleted,
-- while still blocking direct updates or direct deletes on task_events.
create or replace function public.prevent_task_events_mutation()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'task_events is immutable and cannot be updated';
  end if;

  if tg_op = 'DELETE' and exists (select 1 from public.tasks where id = old.task_id) then
    raise exception 'task_events is immutable and cannot be deleted directly';
  end if;

  return old;
end;
$$;
