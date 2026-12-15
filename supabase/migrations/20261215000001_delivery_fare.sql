-- Delivery fare estimate.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Running it again is harmless.
--
-- The customer shares their location; the server works out a rider-fare RANGE:
--   road km = straight-line km (haversine) x detour factor
--   low  = round(road km x low rate)  |  high = round(road km x high rate)
-- The kitchen location and all rates live in `settings` (admin only). The browser only ever receives the fare.

alter table public.settings
  add column if not exists kitchen_lat    double precision not null default 31.4350 check (kitchen_lat between -90 and 90),
  add column if not exists kitchen_lng    double precision not null default 74.2600 check (kitchen_lng between -180 and 180),
  add column if not exists fare_low_rate  integer          not null default 10   check (fare_low_rate between 0 and 1000),
  add column if not exists fare_high_rate integer          not null default 15   check (fare_high_rate between 0 and 1000),
  add column if not exists fare_detour    numeric(4,2)     not null default 1.30 check (fare_detour between 1 and 3),
  add column if not exists fare_round     integer          not null default 10   check (fare_round between 1 and 1000),
  add column if not exists fare_max_km    integer          not null default 30   check (fare_max_km between 1 and 500);

-- The fare quoted to the customer, kept on the order so admin sees what they were told.
alter table public.orders
  add column if not exists fare_low  integer,
  add column if not exists fare_high integer,
  add column if not exists fare_km   numeric(6,1);

-- Private helper: straight-line km between two points (haversine).
create or replace function public.km_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable as $$
  select 2 * 6371 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
$$;

-- Private helper: the fare for a point, using the current settings.
create or replace function public.fare_for(p_lat double precision, p_lng double precision)
returns table (low integer, high integer, km numeric, far boolean, max_km integer)
language plpgsql stable security definer set search_path = public as $$
declare s public.settings; v_road double precision;
begin
  select * into s from public.settings where id;
  v_road := public.km_between(s.kitchen_lat, s.kitchen_lng, p_lat, p_lng) * s.fare_detour;
  max_km := s.fare_max_km;
  km := round(v_road::numeric, 1);
  far := v_road > s.fare_max_km;
  if far then low := null; high := null;
  else
    low  := (round(v_road * s.fare_low_rate  / s.fare_round) * s.fare_round)::int;
    high := (round(v_road * s.fare_high_rate / s.fare_round) * s.fare_round)::int;
    if high < low then high := low; end if;
  end if;
  return next;
end $$;

-- Public: the details page calls this after the customer shares their location.
create or replace function public.estimate_fare(p_lat double precision, p_lng double precision)
returns json language plpgsql stable security definer set search_path = public as $$
declare f record;
begin
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'BAD_LOCATION';
  end if;
  select * into f from public.fare_for(p_lat, p_lng);
  return json_build_object('low', f.low, 'high', f.high, 'far', f.far, 'max_km', f.max_km);
end $$;

-- create_hold: delivery now needs a location and stores the quoted fare.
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
  v_fare   record;
  v_flow   int;
  v_fhigh  int;
  v_fkm    numeric;
begin
  select * into s from public.settings where id;

  if v_day is null or v_day <= public.today_pk() then raise exception 'BAD_DAY'; end if;
  if length(v_phone) not between 10 and 15 then raise exception 'BAD_PHONE'; end if;
  if v_alt <> '' and length(v_alt) not between 10 and 15 then raise exception 'BAD_PHONE'; end if;
  if btrim(coalesce(p->>'first', '')) = '' then raise exception 'BAD_NAME'; end if;
  if v_mode = 'delivery' and v_addr = '' then raise exception 'BAD_ADDRESS'; end if;
  if jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then raise exception 'BAD_ITEMS'; end if;

  if v_mode = 'delivery' then
    -- Location is required for delivery. The fare is worked out here, never trusted from the browser.
    if v_lat is null or v_lng is null or v_lat not between -90 and 90 or v_lng not between -180 and 180 then
      raise exception 'BAD_LOCATION';
    end if;
    select * into v_fare from public.fare_for(v_lat, v_lng);
    if v_fare.far then raise exception 'TOO_FAR'; end if;
    v_flow := v_fare.low; v_fhigh := v_fare.high; v_fkm := v_fare.km;
  else
    v_lat := null; v_lng := null;
  end if;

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

  loop
    v_ref := upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.orders where ref = v_ref);
  end loop;

  insert into public.orders (ref, day, status, expires_at, mode, first_name, last_name, phone, alt_phone, email,
                             address, city, lat, lng, accuracy_m, total, fare_low, fare_high, fare_km)
  values (v_ref, v_day, 'held', now() + make_interval(mins => s.hold_minutes), v_mode,
          left(btrim(p->>'first'), 60), left(btrim(coalesce(p->>'last', '')), 60), v_phone, v_alt,
          left(btrim(coalesce(p->>'email', '')), 120), left(v_addr, 400), left(coalesce(nullif(btrim(p->>'city'), ''), 'Lahore'), 60),
          v_lat, v_lng, case when v_lat is null then null else nullif(p->>'accuracy', '')::numeric::int end, v_total,
          v_flow, v_fhigh, v_fkm)
  returning * into v_order;

  insert into public.order_items (order_id, flavor_id, qty, unit_price)
  select v_order.id, i->>'flavor_id', (i->>'qty')::int, f.price
  from jsonb_array_elements(v_items) i join public.flavors f on f.id = i->>'flavor_id';

  return json_build_object('order_id', v_order.id, 'token', v_order.token, 'ref', v_order.ref,
                           'total', v_order.total, 'expires_at', v_order.expires_at);
end $$;

-- Permissions: helpers stay private, estimate_fare is public.
revoke execute on function public.km_between(double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function public.fare_for(double precision, double precision) from public, anon, authenticated;
revoke execute on function public.estimate_fare(double precision, double precision) from public;
grant execute on function public.estimate_fare(double precision, double precision) to anon, authenticated;
grant execute on function public.create_hold(jsonb) to anon, authenticated;
