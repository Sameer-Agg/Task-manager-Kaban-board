-- Allow adding employees with only Full Name (email optional)
alter table public.profiles
  alter column email drop not null;
