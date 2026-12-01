create table if not exists public.measurement_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  preferred_unit text not null default 'cm'
    check (preferred_unit in ('cm', 'in')),
  chest_cm numeric check (chest_cm is null or chest_cm between 40 and 200),
  shoulder_cm numeric check (shoulder_cm is null or shoulder_cm between 20 and 80),
  waist_cm numeric check (waist_cm is null or waist_cm between 40 and 200),
  hip_cm numeric check (hip_cm is null or hip_cm between 40 and 220),
  neck_cm numeric check (neck_cm is null or neck_cm between 20 and 80),
  arm_length_cm numeric check (arm_length_cm is null or arm_length_cm between 30 and 100),
  sleeve_length_cm numeric check (sleeve_length_cm is null or sleeve_length_cm between 20 and 100),
  inseam_cm numeric check (inseam_cm is null or inseam_cm between 30 and 120),
  height_cm numeric check (height_cm is null or height_cm between 80 and 250),
  updated_at timestamptz not null default now()
);

alter table public.measurement_profiles enable row level security;

revoke all on table public.measurement_profiles from anon, authenticated;
grant select, insert, update, delete on table public.measurement_profiles to authenticated;

drop policy if exists "Users manage their own measurement profile"
  on public.measurement_profiles;
create policy "Users manage their own measurement profile"
  on public.measurement_profiles
  for all
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
