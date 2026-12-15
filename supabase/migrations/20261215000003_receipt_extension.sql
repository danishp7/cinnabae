-- Receipts: the saved file name must end in .jpg, checked in the database as well as in the app.
-- Already enforced elsewhere: the storage policy (can_upload_receipt) only allows {order_id}/{token}.jpg for a live hold,
-- submit_order only accepts that exact path, and the bucket accepts only JPEG, PNG and WebP files.
-- This adds the same rule as a constraint on the order itself, so no code path can save anything else.
-- Run once in Supabase: SQL Editor > New query > paste > Run. Running it again is harmless.

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'orders_receipt_path_jpg') then
    alter table public.orders add constraint orders_receipt_path_jpg
      check (receipt_path is null or receipt_path ~ '\.jpg$') not valid;   -- not valid: only new and changed rows are checked
  end if;
end $$;
