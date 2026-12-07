-- =====================================================================
-- Cinnabae · M3 checks. Safe to run in the Supabase SQL Editor:
-- everything happens inside one transaction that is ROLLED BACK at the end.
-- Every line of output should say PASS; any failure stops with an error.
-- (The two-buyers-at-once race is tested separately; see README.)
-- =====================================================================
begin;

create temp table _t (k text primary key, v text);
grant all on _t to anon, authenticated;

-- Test data: tomorrow (Pakistan time) has 3 Classic, 1 Biscoff, 0 Apple.
insert into public.capacity (day, flavor_id, qty) values
  (public.today_pk() + 1, 'classic', 3), (public.today_pk() + 1, 'biscoff', 1), (public.today_pk() + 1, 'apple', 0)
on conflict (day, flavor_id) do update set qty = excluded.qty;
insert into _t values ('day', (public.today_pk() + 1)::text), ('today', public.today_pk()::text);

-- ---------- As a customer (anon) ----------
set local role anon;

do $$ begin
  begin perform 1 from public.orders limit 1; raise exception 'FAIL anon read orders';
  exception when insufficient_privilege then raise notice 'PASS anon cannot read orders'; end;
  begin perform 1 from public.flavors limit 1; raise exception 'FAIL anon read flavors';
  exception when insufficient_privilege then raise notice 'PASS anon cannot read flavors'; end;
  begin update public.settings set hold_minutes = 999; raise exception 'FAIL anon wrote settings';
  exception when insufficient_privilege then raise notice 'PASS anon cannot change settings'; end;
  begin perform public.rolls_taken(current_date, 'classic'); raise exception 'FAIL anon called helper';
  exception when insufficient_privilege then raise notice 'PASS anon cannot call private helpers'; end;
end $$;

do $$ declare d record; begin
  assert (public.app_settings()->>'hold_minutes')::int = 10, 'FAIL hold_minutes default';
  select * into d from public.open_days() where day = (select v::date from _t where k = 'day');
  assert d.remaining = 4 and d.total = 4, format('FAIL open_days %s', row_to_json(d));
  raise notice 'PASS settings + open days visible to customers';
end $$;

do $$ declare h json; r record; begin
  h := public.create_hold(jsonb_build_object('day', (select v::date from _t where k = 'day'), 'mode', 'delivery', 'first', 'Sara',
        'phone', '0300-1234567', 'address', 'House 5, Model Town', 'lat', 31.48, 'lng', 74.32, 'accuracy', 25,
        'items', jsonb_build_array(jsonb_build_object('flavor_id', 'classic', 'qty', 2))));
  insert into _t values ('h1_id', h->>'order_id'), ('h1_token', h->>'token'), ('h1_ref', h->>'ref');
  assert (h->>'total')::int = 900, 'FAIL total';
  assert (h->>'expires_at')::timestamptz between now() + interval '9 min' and now() + interval '11 min', 'FAIL expiry not ~10 min';
  select * into r from public.availability((select v::date from _t where k = 'day')) where flavor_id = 'classic';
  assert r.remaining = 1 and r.taken = 2, 'FAIL availability after hold';
  raise notice 'PASS hold created: Rs 900, expires in 10 min, stock drops to 1';
end $$;

do $$ begin
  perform public.create_hold(jsonb_build_object('day', (select v::date from _t where k = 'day'), 'mode', 'pickup', 'first', 'Ali', 'phone', '03111234567',
          'items', jsonb_build_array(jsonb_build_object('flavor_id', 'classic', 'qty', 2))));
  raise exception 'FAIL oversold';
exception when others then
  if sqlerrm <> 'SOLD_OUT|classic|1' then raise; end if;
  raise notice 'PASS cannot hold more than is left (SOLD_OUT|classic|1)';
end $$;

do $$ begin
  begin perform public.create_hold(jsonb_build_object('day', (select v::date from _t where k = 'today'), 'mode', 'pickup', 'first', 'A', 'phone', '03001234567',
          'items', '[{"flavor_id":"classic","qty":1}]'::jsonb)); raise exception 'FAIL same-day';
  exception when others then if sqlerrm <> 'BAD_DAY' then raise; end if; end;
  begin perform public.create_hold(jsonb_build_object('day', (select v::date from _t where k = 'day'), 'mode', 'delivery', 'first', 'A', 'phone', '03001234567',
          'items', '[{"flavor_id":"classic","qty":1}]'::jsonb)); raise exception 'FAIL no address';
  exception when others then if sqlerrm <> 'BAD_ADDRESS' then raise; end if; end;
  begin perform public.create_hold(jsonb_build_object('day', (select v::date from _t where k = 'day'), 'mode', 'pickup', 'first', 'A', 'phone', '123',
          'items', '[{"flavor_id":"classic","qty":1}]'::jsonb)); raise exception 'FAIL bad phone';
  exception when others then if sqlerrm <> 'BAD_PHONE' then raise; end if; end;
  raise notice 'PASS rejects same-day orders, missing address, bad phone';
end $$;

do $$ declare id uuid := (select v::uuid from _t where k = 'h1_id'); tok uuid := (select v::uuid from _t where k = 'h1_token'); begin
  begin perform public.submit_order(id, gen_random_uuid(), 'x'); raise exception 'FAIL wrong token accepted';
  exception when others then if sqlerrm <> 'NOT_FOUND' then raise; end if; end;
  assert public.track_order((select v from _t where k = 'h1_ref'), gen_random_uuid()) is null, 'FAIL track with wrong token';
  raise notice 'PASS wrong token cannot submit or track';

  begin insert into storage.objects (bucket_id, name) values ('payment-proofs', id || '/' || gen_random_uuid() || '.jpg');
        raise exception 'FAIL upload with wrong token';
  exception when insufficient_privilege then null; end;
  insert into storage.objects (bucket_id, name) values ('payment-proofs', id || '/' || tok || '.jpg');
  raise notice 'PASS receipt upload allowed only at {order_id}/{token}.jpg';

  begin perform public.submit_order(id, tok, 'somewhere/else.jpg'); raise exception 'FAIL bad receipt path';
  exception when others then if sqlerrm <> 'BAD_RECEIPT' then raise; end if; end;
  assert public.submit_order(id, tok, id || '/' || tok || '.jpg')->>'status' = 'pending', 'FAIL submit';
  assert public.submit_order(id, tok, id || '/' || tok || '.jpg')->>'status' = 'pending', 'FAIL submit not idempotent';
  assert public.track_order(lower((select v from _t where k = 'h1_ref')), tok)->>'status' = 'pending', 'FAIL track';
  raise notice 'PASS submit turns the hold into a pending order; tracking works';

  begin insert into storage.objects (bucket_id, name) values ('payment-proofs', id || '/' || tok || '.jpg');
        raise exception 'FAIL upload after submit';
  exception when insufficient_privilege or unique_violation then null; end;
  raise notice 'PASS no more uploads once the order is submitted';
end $$;

-- Expired hold whose rolls were taken by someone else -> HOLD_EXPIRED
do $$ declare h json; begin
  h := public.create_hold(jsonb_build_object('day', (select v::date from _t where k = 'day'), 'mode', 'pickup', 'first', 'Hamza', 'phone', '03211234567',
        'items', '[{"flavor_id":"biscoff","qty":1}]'::jsonb));
  insert into _t values ('h2_id', h->>'order_id'), ('h2_token', h->>'token');
end $$;
reset role;
update public.orders set expires_at = now() - interval '1 min' where id = (select v::uuid from _t where k = 'h2_id');
set local role anon;
do $$ declare h json; id uuid := (select v::uuid from _t where k = 'h2_id'); tok uuid := (select v::uuid from _t where k = 'h2_token'); begin
  h := public.create_hold(jsonb_build_object('day', (select v::date from _t where k = 'day'), 'mode', 'pickup', 'first', 'Maryam', 'phone', '03331234567',
        'items', '[{"flavor_id":"biscoff","qty":1}]'::jsonb));
  raise notice 'PASS an expired hold releases its rolls to the next buyer';
  begin perform public.submit_order(id, tok, id || '/' || tok || '.jpg'); raise exception 'FAIL expired+taken accepted';
  exception when others then if sqlerrm <> 'HOLD_EXPIRED' then raise; end if; end;
  raise notice 'PASS late receipt rejected when the rolls are gone (HOLD_EXPIRED)';
  insert into _t values ('h3_id', h->>'order_id'), ('h3_token', h->>'token');
end $$;

-- Expired hold whose rolls are still free -> accepted
reset role;
update public.orders set expires_at = now() - interval '1 min' where id = (select v::uuid from _t where k = 'h3_id');
set local role anon;
do $$ declare id uuid := (select v::uuid from _t where k = 'h3_id'); tok uuid := (select v::uuid from _t where k = 'h3_token'); begin
  assert public.submit_order(id, tok, id || '/' || tok || '.jpg')->>'status' = 'pending', 'FAIL late but free';
  raise notice 'PASS late receipt accepted when the rolls are still free';
end $$;

do $$ declare h json; begin
  h := public.create_hold(jsonb_build_object('day', (select v::date from _t where k = 'day'), 'mode', 'pickup', 'first', 'X', 'phone', '03451234567',
        'items', '[{"flavor_id":"classic","qty":1}]'::jsonb));
  insert into _t values ('h4_id', h->>'order_id');
  perform public.release_hold((h->>'order_id')::uuid, gen_random_uuid());      -- right id, guessed token
end $$;
reset role;
do $$ begin
  assert (select status from public.orders where id = (select v::uuid from _t where k = 'h4_id')) = 'held', 'FAIL release with wrong token';
  raise notice 'PASS release with a guessed token does nothing';
end $$;

-- ---------- As admin vs a stranger with a login ----------
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000a0a0', 'admin@test'), ('00000000-0000-0000-0000-00000000b0b0', 'stranger@test');
insert into public.admins (user_id) values ('00000000-0000-0000-0000-00000000a0a0');

set local role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000b0b0', true); end $$;
do $$ declare n int; begin
  select count(*) into n from public.orders; assert n = 0, 'FAIL stranger sees orders';
  update public.settings set hold_minutes = 1; get diagnostics n = row_count; assert n = 0, 'FAIL stranger changed settings';
  assert not exists (select 1 from storage.objects where bucket_id = 'payment-proofs'), 'FAIL stranger sees receipts';
  raise notice 'PASS a logged-in non-admin sees and changes nothing';
end $$;

do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000a0a0', true); end $$;
do $$ declare n int; begin
  select count(*) into n from public.orders where status = 'pending'; assert n >= 2, 'FAIL admin cannot see orders';
  update public.settings set hold_minutes = 15; get diagnostics n = row_count; assert n = 1, 'FAIL admin cannot change settings';
  update public.orders set status = 'confirmed' where status = 'pending'; get diagnostics n = row_count; assert n >= 2, 'FAIL admin status change';
  assert exists (select 1 from storage.objects where bucket_id = 'payment-proofs'), 'FAIL admin cannot see receipts';
  raise notice 'PASS admin sees orders and receipts, changes status and settings';
end $$;
reset role;

do $$ begin raise notice 'ALL CHECKS PASSED (rolling back, nothing was saved)'; end $$;
rollback;
