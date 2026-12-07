#!/usr/bin/env bash
# Two customers try to hold the LAST Biscoff roll at the same moment. Exactly one must win.
# Usage: PSQL="psql <connection>" ./race.sh      (needs a database where the migration has run)
set -u
PSQL=${PSQL:-"psql -h /tmp -p 5499 -U postgres -d t -q -At"}
$PSQL -c "insert into public.capacity values (public.today_pk()+2,'biscoff',1),(public.today_pk()+2,'classic',0) on conflict (day,flavor_id) do update set qty=excluded.qty;
          delete from public.orders where day = public.today_pk()+2;" >/dev/null
buy() {  # hold, then keep the transaction open 2s so the other buyer overlaps
  $PSQL -c "begin; set local role anon;
    select 'buyer $1: ' || (public.create_hold(jsonb_build_object('day', (now() at time zone 'Asia/Karachi')::date + 2, 'mode','pickup',
      'first','Buyer$1','phone','030000000$1','items','[{\"flavor_id\":\"biscoff\",\"qty\":1}]'::jsonb))->>'ref');
    select pg_sleep(2); commit;" 2>&1 | grep -oE "buyer $1: [A-F0-9]{6}|SOLD_OUT[^ ]*" | sed "s/^SOLD_OUT/buyer $1: SOLD_OUT/"
}
buy 1 & sleep 0.3; buy 2 & wait
echo "held rows: $($PSQL -c "select count(*) from public.orders where day = public.today_pk()+2 and status='held'")"
