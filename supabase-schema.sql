-- AU Grounds Organic Expo (200-Stall Tracker) - Supabase Setup
-- Paste and run this entire script in: Supabase Dashboard -> SQL Editor -> New Query

create table if not exists public.stalls (
  stall_number integer primary key check (stall_number between 1 and 200),
  checked boolean not null default false,
  shop_name text not null default '',
  seller_name text not null default '',
  mobile text not null default '',
  email text not null default '',
  notes text not null default '',
  requirement text not null default '',
  attended_by text not null default '',
  updated_at timestamptz not null default now()
);

-- Pre-populate stalls 1 through 200
insert into public.stalls (stall_number)
select generate_series(1, 200)
on conflict (stall_number) do nothing;

-- Enable Row Level Security
alter table public.stalls enable row level security;

-- Allow teammates (anon key) to read stalls and subscribe to Realtime updates
drop policy if exists "Allow public read stalls" on public.stalls;
create policy "Allow public read stalls"
  on public.stalls
  for select
  to anon, authenticated
  using (true);

-- Atomic RPC to check & save a stall while preventing duplicate visits
create or replace function public.upsert_stall(
  p_stall_number integer,
  p_checked boolean,
  p_shop_name text,
  p_seller_name text,
  p_mobile text,
  p_email text,
  p_notes text,
  p_requirement text,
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
  if p_stall_number is null or p_stall_number < 1 or p_stall_number > 200 then
    return jsonb_build_object('ok', false, 'error', 'Invalid stall number (1-200)');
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
  if v_existing.checked and p_checked and not p_was_checked and not p_force_unlock then
    return jsonb_build_object(
      'ok', false,
      'conflict', true,
      'stall', to_jsonb(v_existing)
    );
  end if;

  update public.stalls
  set
    checked = coalesce(p_checked, false),
    shop_name = coalesce(p_shop_name, ''),
    seller_name = coalesce(p_seller_name, ''),
    mobile = coalesce(p_mobile, ''),
    email = coalesce(p_email, ''),
    notes = coalesce(p_notes, ''),
    requirement = coalesce(p_requirement, ''),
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
  integer, boolean, text, text, text, text, text, text, text, boolean, boolean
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
