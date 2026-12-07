-- =====================================================================
-- Cinnabae · M3 database setup
-- Run ONCE in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- Creates tables, order logic (RPCs), security (RLS), the private
-- receipt bucket, realtime for admin, and seed data.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Types ---------------------------------------------------
do $$ begin
  create type public.order_status as enum ('held','pending','confirmed','packed','out','delivered','rejected','cancelled');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.order_mode as enum ('delivery','pickup');
exception when duplicate_object then null; end $$;

-- ---------- Tables --------------------------------------------------
create table if not exists public.flavors (
  id          text primary key check (id ~ '^[a-z0-9-]{2,30}$'),
  name        text not null check (length(name) between 1 and 60),
  description text not null default '' check (length(description) <= 200),
  price       integer not null check (price between 0 and 100000),   -- Rs
  active      boolean not null default true,
  sort        integer not null default 0
);

create table if not exists public.capacity (
  day        date not null,
  flavor_id  text not null references public.flavors(id) on update cascade,
  qty        integer not null default 0 check (qty between 0 and 1000),
  primary key (day, flavor_id)
);

-- One-row settings table, edited from the admin Settings tab.
create table if not exists public.settings (
  id              boolean primary key default true check (id),
  hold_minutes    integer not null default 10 check (hold_minutes between 1 and 120),
  max_per_flavor  integer not null default 12 check (max_per_flavor between 1 and 100),
  updated_at      timestamptz not null default now()
);

create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  ref           text not null unique,
  token         uuid not null default gen_random_uuid(),       -- customer's secret for this order
  day           date not null,
  status        public.order_status not null default 'held',
  expires_at    timestamptz,                                   -- only while status = 'held'
  mode          public.order_mode not null,
  first_name    text not null check (length(first_name) between 1 and 60),
  last_name     text not null default '' check (length(last_name) <= 60),
  phone         text not null check (phone ~ '^[0-9]{10,15}$'),
  alt_phone     text not null default '' check (alt_phone ~ '^([0-9]{10,15})?$'),
  email         text not null default '' check (length(email) <= 120),
  address       text not null default '' check (length(address) <= 400),
  city          text not null default 'Lahore' check (length(city) <= 60),
  lat           double precision,
  lng           double precision,
  accuracy_m    integer,
  receipt_path  text,
  total         integer not null check (total >= 0),
  admin_note    text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists orders_day_status_idx on public.orders (day, status);
create index if not exists orders_phone_held_idx on public.orders (phone) where status = 'held';
create index if not exists orders_created_idx on public.orders (created_at desc);

create table if not exists public.order_items (
  order_id    uuid not null references public.orders(id) on delete cascade,
  flavor_id   text not null references public.flavors(id) on update cascade,
  qty         integer not null check (qty > 0),
  unit_price  integer not null check (unit_price >= 0),          -- price at order time
  primary key (order_id, flavor_id)
);

-- Who may use /admin. Add yourself after creating your login (see README).
create table if not exists public.admins (
  user_id  uuid primary key references auth.users(id) on delete cascade
);

-- updated_at bookkeeping
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();
drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

-- ---------- Helpers (not callable by the public) -------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.today_pk() returns date
language sql stable as $$ select (now() at time zone 'Asia/Karachi')::date $$;

-- Rolls of a flavor already spoken for on a day: paid/active orders + unexpired holds.
create or replace function public.rolls_taken(p_day date, p_flavor text, p_exclude uuid default null)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(i.qty), 0)::int
  from public.order_items i
  join public.orders o on o.id = i.order_id
  where o.day = p_day and i.flavor_id = p_flavor
    and (p_exclude is null or o.id <> p_exclude)
    and (o.status in ('pending','confirmed','packed','out','delivered')
         or (o.status = 'held' and o.expires_at > now()));
$$;

-- ---------- Public RPCs (what the customer site calls) -------------
create or replace function public.app_settings()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('hold_minutes', hold_minutes, 'max_per_flavor', max_per_flavor)
  from public.settings where id;
$$;

create or replace function public.open_days()
returns table (day date, remaining integer, total integer)
language sql stable security definer set search_path = public as $$
  select c.day,
         sum(greatest(c.qty - public.rolls_taken(c.day, c.flavor_id), 0))::int as remaining,
         sum(c.qty)::int as total
  from public.capacity c
  join public.flavors f on f.id = c.flavor_id and f.active
  where c.day > public.today_pk()
  group by c.day
  having sum(c.qty) > 0
  order by c.day;
$$;

create or replace function public.availability(p_day date)
returns table (flavor_id text, name text, description text, price integer, capacity integer, taken integer, remaining integer)
language sql stable security definer set search_path = public as $$
  select f.id, f.name, f.description, f.price,
         coalesce(c.qty, 0),
         public.rolls_taken(p_day, f.id),
         greatest(coalesce(c.qty, 0) - public.rolls_taken(p_day, f.id), 0)
  from public.flavors f
  left join public.capacity c on c.flavor_id = f.id and c.day = p_day
  where f.active
  order by f.sort, f.name;
$$;

-- Creates a timed hold. Payload:
-- {day, mode, first, last?, phone, alt?, email?, address?, city?, lat?, lng?, accuracy?, items:[{flavor_id, qty}]}
create or replace function public.create_hold(p jsonb)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  s        public.settings;
  v_day    date := (p->>'day')::date;
  v_mode   public.order_mode := (p->>'mode')::public.order_mode;
  v_phone  text := regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g');
  v_alt    text := regexp_replace(coalesce(p->>'alt', ''), '\D', '', 'g');
  v_addr   text := btrim(coalesce(p->>'address', ''));
  v_lat    double precision := nullif(p->>'lat', '')::double precision;
  v_lng    double precision := nullif(p->>'lng', '')::double precision;
  v_items  jsonb := coalesce(p->'items', '[]'::jsonb);
  v_item   jsonb;
  v_fid    text;
  v_qty    int;
  v_price  int;
  v_cap    int;
  v_left   int;
  v_total  int := 0;
  v_ref    text;
  v_order  public.orders;
begin
  select * into s from public.settings where id;

  if v_day is null or v_day <= public.today_pk() then raise exception 'BAD_DAY'; end if;
  if length(v_phone) not between 10 and 15 then raise exception 'BAD_PHONE'; end if;
  if v_alt <> '' and length(v_alt) not between 10 and 15 then raise exception 'BAD_PHONE'; end if;
  if btrim(coalesce(p->>'first', '')) = '' then raise exception 'BAD_NAME'; end if;
  if v_mode = 'delivery' and v_addr = '' then raise exception 'BAD_ADDRESS'; end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then raise exception 'BAD_ITEMS'; end if;

  -- Serialize every hold for this day: concurrent buyers of the last roll queue here.
  perform 1 from public.capacity where day = v_day order by flavor_id for update;

  if (select count(*) from public.orders
      where phone = v_phone and status = 'held' and expires_at > now()) >= 2 then
    raise exception 'TOO_MANY_HOLDS';
  end if;

  -- Validate items and stock
  for v_item in select * from jsonb_array_elements(v_items) loop
    v_fid := v_item->>'flavor_id';
    v_qty := coalesce((v_item->>'qty')::int, 0);
    select price into v_price from public.flavors where id = v_fid and active;
    if v_price is null or v_qty < 1 or v_qty > s.max_per_flavor then raise exception 'BAD_ITEMS'; end if;
    select qty into v_cap from public.capacity where day = v_day and flavor_id = v_fid;
    v_left := greatest(coalesce(v_cap, 0) - public.rolls_taken(v_day, v_fid), 0);
    if v_left < v_qty then raise exception 'SOLD_OUT|%|%', v_fid, v_left; end if;
    v_total := v_total + v_price * v_qty;
  end loop;

  -- Rough Lahore box; anything else is dropped rather than stored.
  if v_lat is null or v_lng is null or v_lat not between 31.2 and 31.8 or v_lng not between 74.0 and 74.7 then
    v_lat := null; v_lng := null;
  end if;

  loop
    v_ref := upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.orders where ref = v_ref);
  end loop;

  insert into public.orders (ref, day, status, expires_at, mode, first_name, last_name, phone, alt_phone, email,
                             address, city, lat, lng, accuracy_m, total)
  values (v_ref, v_day, 'held', now() + make_interval(mins => s.hold_minutes), v_mode,
          left(btrim(p->>'first'), 60), left(btrim(coalesce(p->>'last', '')), 60), v_phone, v_alt,
          left(btrim(coalesce(p->>'email', '')), 120), left(v_addr, 400), left(coalesce(nullif(btrim(p->>'city'), ''), 'Lahore'), 60),
          v_lat, v_lng, case when v_lat is null then null else nullif(p->>'accuracy', '')::numeric::int end, v_total)
  returning * into v_order;

  insert into public.order_items (order_id, flavor_id, qty, unit_price)
  select v_order.id, i->>'flavor_id', (i->>'qty')::int, f.price
  from jsonb_array_elements(v_items) i join public.flavors f on f.id = i->>'flavor_id';

  return json_build_object('order_id', v_order.id, 'token', v_order.token, 'ref', v_order.ref,
                           'total', v_order.total, 'expires_at', v_order.expires_at);
end $$;

create or replace function public.release_hold(p_id uuid, p_token uuid)
returns void language sql volatile security definer set search_path = public as $$
  update public.orders set status = 'cancelled', expires_at = null
  where id = p_id and token = p_token and status = 'held';
$$;

-- Turns a hold into a real order once the receipt is uploaded.
-- An expired hold still goes through if its rolls haven't been taken meanwhile (same rule as the artifact).
create or replace function public.submit_order(p_id uuid, p_token uuid, p_receipt_path text)
returns json language plpgsql volatile security definer set search_path = public as $$
declare
  o public.orders;
  it record;
  v_cap int;
begin
  select * into o from public.orders where id = p_id and token = p_token for update;
  if not found then raise exception 'NOT_FOUND'; end if;

  if o.status in ('pending','confirmed','packed','out','delivered') then
    return json_build_object('ref', o.ref, 'status', o.status);     -- already submitted: idempotent
  end if;
  if o.status <> 'held' then raise exception 'HOLD_EXPIRED'; end if;
  if p_receipt_path is null or p_receipt_path <> o.id::text || '/' || o.token::text || '.jpg' then
    raise exception 'BAD_RECEIPT';
  end if;

  if o.expires_at <= now() then
    perform 1 from public.capacity where day = o.day order by flavor_id for update;
    for it in select flavor_id, qty from public.order_items where order_id = o.id loop
      select qty into v_cap from public.capacity where day = o.day and flavor_id = it.flavor_id;
      if coalesce(v_cap, 0) - public.rolls_taken(o.day, it.flavor_id, o.id) < it.qty then
        update public.orders set status = 'cancelled', expires_at = null where id = o.id;
        raise exception 'HOLD_EXPIRED';
      end if;
    end loop;
  end if;

  update public.orders set status = 'pending', expires_at = null, receipt_path = p_receipt_path
  where id = o.id returning * into o;
  return json_build_object('ref', o.ref, 'status', o.status);
end $$;

create or replace function public.track_order(p_ref text, p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'ref', o.ref, 'status', o.status, 'mode', o.mode, 'day', o.day, 'total', o.total,
    'expires_at', o.expires_at,
    'items', coalesce((select json_agg(json_build_object('flavor_id', i.flavor_id, 'name', f.name, 'qty', i.qty, 'unit_price', i.unit_price) order by f.sort)
                       from public.order_items i join public.flavors f on f.id = i.flavor_id where i.order_id = o.id), '[]'::json))
  from public.orders o
  where o.ref = upper(p_ref) and o.token = p_token;
$$;

-- Used by the storage policy: a receipt may be uploaded only for a live hold, at {order_id}/{token}.jpg
create or replace function public.can_upload_receipt(p_name text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare v_id uuid; v_file text;
begin
  if p_name !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$' then return false; end if;
  v_id := split_part(p_name, '/', 1)::uuid;
  v_file := split_part(p_name, '/', 2);
  return exists (select 1 from public.orders
                 where id = v_id and token::text || '.jpg' = v_file
                   and status = 'held' and created_at > now() - interval '1 day');
end $$;

-- ---------- Security: RLS + grants ---------------------------------
alter table public.flavors     enable row level security;
alter table public.capacity    enable row level security;
alter table public.settings    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
alter table public.admins      enable row level security;

-- Customers (anon) never touch tables directly: RPCs only.
revoke all on public.flavors, public.capacity, public.settings, public.orders, public.order_items, public.admins from anon;
revoke all on public.flavors, public.capacity, public.settings, public.orders, public.order_items, public.admins from authenticated;
grant select, insert, update, delete on public.flavors, public.capacity, public.orders, public.order_items to authenticated;
grant select, update on public.settings to authenticated;
grant select on public.admins to authenticated;

do $$
declare t text;
begin
  foreach t in array array['flavors','capacity','settings','orders','order_items'] loop
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;
drop policy if exists admin_self on public.admins;
create policy admin_self on public.admins for select to authenticated using (user_id = auth.uid());

-- Functions: helpers are private; the customer RPCs are open to anon.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.app_settings(), public.open_days(), public.availability(date),
  public.create_hold(jsonb), public.release_hold(uuid, uuid), public.submit_order(uuid, uuid, text),
  public.track_order(text, uuid)
  to anon, authenticated;
grant execute on function public.is_admin(), public.can_upload_receipt(text)
  to anon, authenticated;   -- called from RLS / storage policies; return only true/false

-- ---------- Storage: private receipt bucket ------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "receipts: upload for live hold" on storage.objects;
create policy "receipts: upload for live hold" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'payment-proofs' and public.can_upload_receipt(name));

drop policy if exists "receipts: admin read" on storage.objects;
create policy "receipts: admin read" on storage.objects
  for select to authenticated
  using (bucket_id = 'payment-proofs' and public.is_admin());

-- ---------- Realtime for the admin orders list ---------------------
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'orders') then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;

-- ---------- Seed data ----------------------------------------------
insert into public.settings (id, hold_minutes, max_per_flavor) values (true, 10, 12)
on conflict (id) do nothing;

insert into public.flavors (id, name, description, price, sort) values
  ('classic', 'Classic Cinnamon', 'Brown sugar, cinnamon and a cream cheese glaze', 450, 1),
  ('biscoff', 'Biscoff Crunch',   'Cookie butter swirl with biscuit crumble',        550, 2),
  ('apple',   'Apple Crumble',    'Spiced apples with a crunchy streusel top',       500, 3)
on conflict (id) do nothing;
