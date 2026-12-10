-- Demo data, safe to run any number of times. Everything here is fictional and flagged is_demo.
insert into auth."user" (id) values ('demo-ravi'), ('demo-asha'), ('demo-zoe') on conflict do nothing;

insert into public.stores (id, name, code, region, timezone, currency, sale_cutoff, is_demo) values
  ('11111111-1111-4111-8111-111111111111', 'Marlow Road Market (demo)', 'MARLOW', 'GB', 'Europe/London', 'GBP', '20:00', true),
  ('22222222-2222-4222-8222-222222222222', 'Kingsway Foods (demo)', 'KINGS', 'GB', 'Europe/London', 'GBP', '20:00', true)
on conflict (id) do nothing;

insert into public.store_members (store_id, user_id, role) values
  ('11111111-1111-4111-8111-111111111111', 'demo-ravi', 'owner'),
  ('11111111-1111-4111-8111-111111111111', 'demo-asha', 'staff'),
  ('22222222-2222-4222-8222-222222222222', 'demo-zoe', 'owner')
on conflict do nothing;

-- Catalogue (prices and costs in pence) for both stores.
insert into public.products (store_id, gtin, name, category, default_date, min_shelf_days, base_price, unit_cost)
select s.id, v.gtin, v.name, v.category, v.dd, v.msl, v.price, v.cost
from public.stores s
cross join (values
  ('05000169005743', 'Whole milk 2 pint',        'dairy',   'use_by',      3, 155,  110),
  ('05000169005750', 'Greek yoghurt 500g',       'dairy',   'use_by',      4, 180,  120),
  ('05000169005767', 'Chicken breast fillets',   'meat',    'use_by',      3, 550,  400),
  ('05000169005774', 'Sourdough loaf',           'bakery',  'best_before', 1, 280,  160),
  ('05000169005781', 'Strawberries 400g',        'produce', 'best_before', 2, 300,  190),
  ('05000169005798', 'Mature cheddar 350g',      'dairy',   'best_before', 7, 410,  290),
  ('05000169005804', 'Tomato soup 400g',         'ambient', 'best_before', 60, 120,  70)
) as v(gtin, name, category, dd, msl, price, cost)
where s.is_demo
on conflict do nothing;

-- Markdown rules per category (same ladders as the app).
insert into public.markdown_rules (store_id, category, ladder, floor_pct, max_pct)
select s.id, v.category, v.ladder::jsonb, 40, 60
from public.stores s
cross join (values
  ('dairy',   '[{"daysLeft":2,"pct":25},{"daysLeft":1,"pct":50}]'),
  ('meat',    '[{"daysLeft":2,"pct":25},{"daysLeft":1,"pct":50}]'),
  ('bakery',  '[{"daysLeft":0,"pct":50}]'),
  ('produce', '[{"daysLeft":2,"pct":30}]'),
  ('ambient', '[{"daysLeft":14,"pct":15},{"daysLeft":7,"pct":30}]')
) as v(category, ladder)
where s.is_demo
on conflict do nothing;

-- Marlow Road Market stock: expiries relative to today so the demo always has something to rescue.
with b(gtin, lot, days, qty, loc) as (values
  ('05000169005743', 'M-A', 1, 6, 'shelf'),
  ('05000169005743', 'M-B', 5, 24, 'backroom'),
  ('05000169005750', 'Y-A', 2, 8, 'shelf'),
  ('05000169005767', 'C-A', 1, 5, 'shelf'),
  ('05000169005774', 'S-A', 0, 6, 'shelf'),
  ('05000169005781', 'T-A', 2, 7, 'shelf'),
  ('05000169005798', 'H-A', 20, 10, 'backroom'),
  ('05000169005804', 'N-A', 120, 30, 'shelf')
), ins as (
  insert into public.batches (id, store_id, gtin, lot, source_ref, expiry_date, date_type, received_at, received_qty)
  select md5('marlow:' || b.gtin || b.lot)::uuid, '11111111-1111-4111-8111-111111111111', b.gtin, b.lot,
         'SEED-1', current_date + b.days, p.default_date, current_date, b.qty
  from b join public.products p on p.store_id = '11111111-1111-4111-8111-111111111111' and p.gtin = b.gtin
  on conflict do nothing
  returning id, gtin, lot
)
insert into public.stock (batch_id, store_id, location, qty)
select i.id, '11111111-1111-4111-8111-111111111111', b.loc, b.qty
from ins i join b on b.gtin = i.gtin and b.lot = i.lot
on conflict do nothing;

insert into public.grns (store_id, source_ref, supplier, line_count, created_by)
values ('11111111-1111-4111-8111-111111111111', 'SEED-1', 'Seed supplier (demo)', 8, 'demo-ravi')
on conflict do nothing;

-- Second store: one batch, for isolation tests.
with b as (
  insert into public.batches (id, store_id, gtin, lot, source_ref, expiry_date, date_type, received_at, received_qty)
  values (md5('kings:K-A')::uuid, '22222222-2222-4222-8222-222222222222', '05000169005743', 'K-A', 'SEED-1',
          current_date + 2, 'use_by', current_date, 9)
  on conflict do nothing returning id
)
insert into public.stock (batch_id, store_id, location, qty)
select id, '22222222-2222-4222-8222-222222222222', 'shelf', 9 from b
on conflict do nothing;
