-- GreenCampus: run this once in Supabase -> SQL Editor.

/* ---------- tables ---------- */
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text not null default '',
  email      text,
  role       text not null default 'Volunteer'
             check (role in ('Faculty Coordinator','Gardener','Volunteer')),
  created_at timestamptz not null default now()
);

create table if not exists public.trees (
  id         uuid primary key default gen_random_uuid(),
  tag        text not null,
  species    text not null,
  location   text,
  latitude   double precision,
  longitude  double precision,
  planted_on date,
  status     text not null default 'Healthy'
             check (status in ('Healthy','Needs attention','Dead')),
  notes      text,
  photo_path text,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists trees_tag_unique on public.trees (lower(tag));

create table if not exists public.care_visits (
  id           uuid primary key default gen_random_uuid(),
  tree_id      uuid not null references public.trees(id) on delete cascade,
  volunteer_id uuid references auth.users(id) default auth.uid(),
  person_name  text not null,
  visit_date   date not null default current_date,
  action       text not null,
  note         text,
  created_at   timestamptz not null default now()
);

create table if not exists public.care_schedules (
  id          uuid primary key default gen_random_uuid(),
  tree_id     uuid not null references public.trees(id) on delete cascade,
  assigned_to text not null,
  due_date    date not null,
  action      text not null,
  status      text not null default 'Pending' check (status in ('Pending','Completed')),
  note        text,
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

create index if not exists care_visits_tree_idx    on public.care_visits(tree_id);
create index if not exists care_schedules_tree_idx on public.care_schedules(tree_id);

/* ---------- auto-create a profile on sign-up (always as Volunteer) ---------- */
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data->>'full_name',''), split_part(new.email,'@',1)),
    new.email,
    'Volunteer'
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Role lookup that bypasses RLS (avoids recursive policies on profiles)
create or replace function public.app_role()
returns text language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid()
$$;

/* ---------- Row Level Security ---------- */
alter table public.profiles       enable row level security;
alter table public.trees          enable row level security;
alter table public.care_visits    enable row level security;
alter table public.care_schedules enable row level security;

-- profiles: everyone signed in can read; you can edit your own name but NOT your role
drop policy if exists "profiles read"       on public.profiles;
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles read" on public.profiles
  for select to authenticated using (true);
create policy "profiles update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()) and role = public.app_role());

-- trees: all signed-in users read + register; only Faculty Coordinators edit/delete
drop policy if exists "trees read"   on public.trees;
drop policy if exists "trees insert" on public.trees;
drop policy if exists "trees update" on public.trees;
drop policy if exists "trees delete" on public.trees;
create policy "trees read"   on public.trees for select to authenticated using (true);
create policy "trees insert" on public.trees for insert to authenticated with check (true);
create policy "trees update" on public.trees for update to authenticated
  using (public.app_role() = 'Faculty Coordinator')
  with check (public.app_role() = 'Faculty Coordinator');
create policy "trees delete" on public.trees for delete to authenticated
  using (public.app_role() = 'Faculty Coordinator');

-- care_visits: all signed-in users read; insert only as yourself; Faculty can delete
drop policy if exists "visits read"   on public.care_visits;
drop policy if exists "visits insert" on public.care_visits;
drop policy if exists "visits delete" on public.care_visits;
create policy "visits read"   on public.care_visits for select to authenticated using (true);
create policy "visits insert" on public.care_visits for insert to authenticated
  with check (volunteer_id = (select auth.uid()));
create policy "visits delete" on public.care_visits for delete to authenticated
  using (public.app_role() = 'Faculty Coordinator');

-- care_schedules: all signed-in users read/create/complete; Faculty can delete
drop policy if exists "schedules read"   on public.care_schedules;
drop policy if exists "schedules insert" on public.care_schedules;
drop policy if exists "schedules update" on public.care_schedules;
drop policy if exists "schedules delete" on public.care_schedules;
create policy "schedules read"   on public.care_schedules for select to authenticated using (true);
create policy "schedules insert" on public.care_schedules for insert to authenticated with check (true);
create policy "schedules update" on public.care_schedules for update to authenticated using (true) with check (true);
create policy "schedules delete" on public.care_schedules for delete to authenticated
  using (public.app_role() = 'Faculty Coordinator');

/* ---------- Storage: private bucket for tree photos ---------- */
insert into storage.buckets (id, name, public)
values ('tree-photos', 'tree-photos', false)
on conflict (id) do nothing;

drop policy if exists "tree photos read"   on storage.objects;
drop policy if exists "tree photos upload" on storage.objects;
drop policy if exists "tree photos delete" on storage.objects;
create policy "tree photos read"   on storage.objects for select to authenticated
  using (bucket_id = 'tree-photos');
create policy "tree photos upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'tree-photos');
create policy "tree photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'tree-photos' and public.app_role() = 'Faculty Coordinator');

/* ---------- Make yourself the Faculty Coordinator (run after you sign up) ----------
-- update public.profiles set role = 'Faculty Coordinator' where email = 'you@example.com';
*/
