-- AU Grounds Organic Expo (200+ Stall Tracker) - Supabase Setup & Migration
-- Safe to run on a fresh project OR re-run to upgrade an existing table.

create table if not exists public.stalls (
  stall_number integer primary key,
  checked boolean not null default false,
  shop_name text not null default '',
  seller_name text not null default '',
  mobile text not null default '',
  email text not null default '',
  notes text not null default '',
  requirement text not null default '',
  status text not null default '',
  has_website boolean not null default false,
  platforms text not null default '',
  other_platform text not null default '',
  photo text not null default '',
  deleted boolean not null default false,
  attended_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Upgrade existing table cleanly if upgrading from an earlier schema
alter table public.stalls add column if not exists status text not null default '';
alter table public.stalls add column if not exists has_website boolean not null default false;
alter table public.stalls add column if not exists platforms text not null default '';
alter table public.stalls add column if not exists other_platform text not null default '';
alter table public.stalls add column if not exists photo text not null default '';
alter table public.stalls add column if not exists deleted boolean not null default false;
alter table public.stalls drop constraint if exists stalls_stall_number_check;
alter table public.stalls add constraint stalls_stall_number_check check (stall_number between 1 and 2000);

-- Pre-populate stalls 1 through 200
insert into public.stalls (stall_number)
select generate_series(1, 200)
on conflict (stall_number) do nothing;

-- Enable Row Level Security
alter table public.stalls enable row level security;

-- Allow teammates (anon/publishable key) to read stalls and subscribe to Realtime updates
drop policy if exists "Allow public read stalls" on public.stalls;
create policy "Allow public read stalls"
  on public.stalls
  for select
  to anon, authenticated
  using (true);

-- Replace previous overloads if present so only the current signature exists
drop function if exists public.upsert_stall(
  integer, boolean, text, text, text, text, text, text, text, boolean, boolean
);
drop function if exists public.upsert_stall(
  integer, boolean, text, text, text, text, text, text, text, text, boolean, boolean
);
drop function if exists public.upsert_stall(
  integer, boolean, text, text, text, text, text, text, text, text, text, boolean, boolean
);
drop function if exists public.upsert_stall(
  integer, boolean, text, text, text, text, text, text, text, boolean, text, text, text, text, boolean, boolean
);

-- Atomic RPC to check, update, or delete a stall
create or replace function public.upsert_stall(
  p_stall_number integer,
  p_checked boolean,
  p_shop_name text,
  p_seller_name text,
  p_mobile text,
  p_email text,
  p_notes text,
  p_requirement text,
  p_status text,
  p_has_website boolean,
  p_platforms text,
  p_other_platform text,
  p_photo text,
  p_deleted boolean,
  p_attended_by text,
  p_was_checked boolean default false,
  p_force_unlock boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_existing public.stalls;
  v_updated public.stalls;
begin
  if p_stall_number is null or p_stall_number < 1 or p_stall_number > 2000 then
    return jsonb_build_object('ok', false, 'error', 'Invalid stall number (1-2000)');
  end if;

  select * into v_existing
  from public.stalls
  where stall_number = p_stall_number
  for update;

  if not found then
    insert into public.stalls (stall_number)
    values (p_stall_number)
    returning * into v_existing;
  end if;

  -- Prevent duplicate check if another teammate already checked this stall
  if v_existing.checked and p_checked and not coalesce(p_deleted, false) and not p_was_checked and not p_force_unlock then
    return jsonb_build_object(
      'ok', false,
      'conflict', true,
      'stall', to_jsonb(v_existing)
    );
  end if;

  update public.stalls
  set
    checked = case when coalesce(p_deleted, false) then false else coalesce(p_checked, false) end,
    shop_name = coalesce(p_shop_name, ''),
    seller_name = coalesce(p_seller_name, ''),
    mobile = coalesce(p_mobile, ''),
    email = coalesce(p_email, ''),
    notes = coalesce(p_notes, ''),
    requirement = coalesce(p_requirement, ''),
    status = coalesce(p_status, ''),
    has_website = coalesce(p_has_website, false),
    platforms = coalesce(p_platforms, ''),
    other_platform = coalesce(p_other_platform, ''),
    photo = coalesce(p_photo, ''),
    deleted = coalesce(p_deleted, false),
    attended_by = coalesce(p_attended_by, ''),
    updated_at = now()
  where stall_number = p_stall_number
  returning * into v_updated;

  return jsonb_build_object(
    'ok', true,
    'conflict', false,
    'stall', to_jsonb(v_updated)
  );
end;
$$;

grant execute on function public.upsert_stall(
  integer, boolean, text, text, text, text, text, text, text, boolean, text, text, text, boolean, text, boolean, boolean
) to anon, authenticated;

-- Enable Supabase Realtime broadcasts for the stalls table
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'stalls'
  ) then
    alter publication supabase_realtime add table public.stalls;
  end if;
end $$;
