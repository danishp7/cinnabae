-- Lets a signed-in admin delete an order's receipt file when the order is removed
-- from the admin page. (Orders and their items are already deletable by admins
-- through the admin_all policy; items go with the order via on delete cascade.)
-- Safe to run more than once.

drop policy if exists "receipts: admin delete" on storage.objects;
create policy "receipts: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'payment-proofs' and public.is_admin());
