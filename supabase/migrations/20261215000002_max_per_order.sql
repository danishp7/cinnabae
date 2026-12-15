-- "Most rolls per order": one limit for the whole order (it used to be per flavor), default 5.
-- Orders above it are handled on WhatsApp; the site and this function both refuse them.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Running it again is harmless.

do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'settings' and column_name = 'max_per_flavor') then
    alter table public.settings rename column max_per_flavor to max_per_order;
    update public.settings set max_per_order = 5 where id;
  end if;
end $$;
alter table public.settings alter column max_per_order set default 5;

create or replace function public.app_settings()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('hold_minutes', hold_minutes, 'max_per_order', max_per_order)
  from public.settings where id;
$$;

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
  v_count  int := 0;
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
    if v_price is null or v_qty < 1 then raise exception 'BAD_ITEMS'; end if;
    v_count := v_count + v_qty;
    select qty into v_cap from public.capacity where day = v_day and flavor_id = v_fid;
    v_left := greatest(coalesce(v_cap, 0) - public.rolls_taken(v_day, v_fid), 0);
    if v_left < v_qty then raise exception 'SOLD_OUT|%|%', v_fid, v_left; end if;
    v_total := v_total + v_price * v_qty;
  end loop;
  -- Bigger orders go through WhatsApp, not the site.
  if v_count > s.max_per_order then raise exception 'BAD_ITEMS'; end if;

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

grant execute on function public.app_settings() to anon, authenticated;
grant execute on function public.create_hold(jsonb) to anon, authenticated;
