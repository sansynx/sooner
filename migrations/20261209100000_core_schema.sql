-- Sooner core schema. Every table is scoped to a store; a signed-in user sees only
-- the stores they are a member of. Shoppers have no accounts and no rows here.

create table public.stores (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  code        text not null unique,
  region      text not null check (region in ('GB', 'US')),
  timezone    text not null,
  currency    text not null check (currency in ('GBP', 'USD')),
  sale_cutoff text not null default '23:59',
  created_at  timestamptz not null default now()
);

create table public.store_members (
  store_id uuid not null references public.stores (id) on delete cascade,
  user_id  text not null references auth."user" (id) on delete cascade,
  role     text not null check (role in ('owner', 'manager', 'staff')),
  primary key (store_id, user_id)
);
create index store_members_user_idx on public.store_members (user_id);

create table public.signing_keys (
  store_id   uuid not null references public.stores (id) on delete cascade,
  kid        text not null,
  public_jwk jsonb not null,
  not_before timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (store_id, kid)
);

create table public.products (
  store_id        uuid not null references public.stores (id) on delete cascade,
  gtin            text not null,
  name            text not null,
  category        text not null,
  default_date    text not null check (default_date in ('use_by', 'best_before', 'sell_by')),
  min_shelf_days  integer not null default 0 check (min_shelf_days >= 0),
  base_price      integer not null check (base_price >= 0),
  unit_cost       integer check (unit_cost >= 0),
  freezable       boolean not null default false,
  regulated       boolean not null default false,
  primary key (store_id, gtin)
);

create table public.batches (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references public.stores (id) on delete cascade,
  gtin         text not null,
  lot          text,
  sscc         text,
  source_ref   text not null,
  expiry_date  date not null,
  date_type    text not null check (date_type in ('use_by', 'best_before', 'sell_by')),
  received_at  date not null,
  received_qty integer not null check (received_qty > 0),
  status       text not null default 'active' check (status in ('active', 'quarantine', 'recalled', 'closed')),
  estimated    boolean not null default false,
  short_dated  boolean not null default false,
  foreign key (store_id, gtin) references public.products (store_id, gtin),
  unique (store_id, source_ref, gtin, lot)
);
create index batches_store_expiry_idx on public.batches (store_id, expiry_date);

create table public.stock (
  batch_id uuid not null references public.batches (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  location text not null check (location in ('backroom', 'shelf', 'rescue')),
  qty      integer not null check (qty >= 0),
  primary key (batch_id, location)
);
create index stock_store_idx on public.stock (store_id);

create table public.markdown_rules (
  store_id uuid not null references public.stores (id) on delete cascade,
  category text not null,
  ladder   jsonb not null,
  floor_pct integer not null default 0 check (floor_pct between 0 and 100),
  primary key (store_id, category)
);

create table public.markdowns (
  id           uuid primary key default gen_random_uuid(),
  store_id     uuid not null references public.stores (id) on delete cascade,
  batch_id     uuid not null references public.batches (id) on delete cascade,
  pct          integer not null check (pct between 1 and 100),
  price        integer not null check (price >= 0),
  status       text not null default 'suggested' check (status in ('suggested', 'approved', 'active', 'ended')),
  sticker_code text not null,
  approved_by  text references auth."user" (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index markdowns_store_idx on public.markdowns (store_id, status);

create table public.sales (
  id       text not null,
  store_id uuid not null references public.stores (id) on delete cascade,
  at       timestamptz not null default now(),
  total    integer not null check (total >= 0),
  primary key (store_id, id)
);

create table public.sale_lines (
  store_id    uuid not null,
  sale_id     text not null,
  line_no     integer not null,
  gtin        text not null,
  name        text not null,
  batch_id    uuid references public.batches (id) on delete set null,
  qty         integer not null check (qty > 0),
  unit_price  integer not null check (unit_price >= 0),
  markdown_id uuid references public.markdowns (id) on delete set null,
  primary key (store_id, sale_id, line_no),
  foreign key (store_id, sale_id) references public.sales (store_id, id) on delete cascade
);

create table public.waste_events (
  id            uuid primary key default gen_random_uuid(),
  store_id      uuid not null references public.stores (id) on delete cascade,
  batch_id      uuid not null references public.batches (id) on delete cascade,
  qty           integer not null check (qty > 0),
  reason        text not null check (reason in ('expired', 'damaged', 'returned', 'donated')),
  value_at_cost integer not null check (value_at_cost >= 0),
  at            timestamptz not null default now()
);
create index waste_store_idx on public.waste_events (store_id, at);

create table public.audit_log (
  id       bigint generated always as identity primary key,
  store_id uuid not null references public.stores (id) on delete cascade,
  at       timestamptz not null default now(),
  actor    text not null default auth.uid(),
  action   text not null,
  detail   text not null
);
create index audit_store_idx on public.audit_log (store_id, at);

-- Row level security -----------------------------------------------------------

alter table public.stores        enable row level security;
alter table public.store_members enable row level security;
alter table public.signing_keys  enable row level security;
alter table public.products      enable row level security;
alter table public.batches       enable row level security;
alter table public.stock         enable row level security;
alter table public.markdown_rules enable row level security;
alter table public.markdowns     enable row level security;
alter table public.sales         enable row level security;
alter table public.sale_lines    enable row level security;
alter table public.waste_events  enable row level security;
alter table public.audit_log     enable row level security;

-- A member sees their own membership rows; every other table is scoped through it.
create policy "members_select_own" on public.store_members for select
  to authenticated using ((select auth.uid()) = user_id);

create policy "stores_select_member" on public.stores for select
  to authenticated using (id in (select store_id from public.store_members where user_id = (select auth.uid())));

-- Members read every table of their store. Managers and owners change setup data;
-- all members record day-to-day events (receiving, moves, sales, waste), mostly through
-- the functions below, which check membership and keep stock non-negative.
do $$
declare
  t text;
begin
  foreach t in array array['signing_keys', 'products', 'batches', 'markdown_rules', 'markdowns', 'waste_events', 'audit_log'] loop
    execute format($f$create policy "%1$s_select_member" on public.%1$I for select to authenticated
      using (store_id in (select store_id from public.store_members where user_id = (select auth.uid())))$f$, t);
  end loop;
  foreach t in array array['stock', 'sales', 'sale_lines'] loop
    execute format($f$create policy "%1$s_select_member" on public.%1$I for select to authenticated
      using (store_id in (select store_id from public.store_members where user_id = (select auth.uid())))$f$, t);
  end loop;
end $$;

create policy "products_write_manager" on public.products for all to authenticated
  using (store_id in (select store_id from public.store_members
    where user_id = (select auth.uid()) and role in ('owner', 'manager')))
  with check (store_id in (select store_id from public.store_members
    where user_id = (select auth.uid()) and role in ('owner', 'manager')));

create policy "rules_write_manager" on public.markdown_rules for all to authenticated
  using (store_id in (select store_id from public.store_members
    where user_id = (select auth.uid()) and role in ('owner', 'manager')))
  with check (store_id in (select store_id from public.store_members
    where user_id = (select auth.uid()) and role in ('owner', 'manager')));

create policy "markdowns_update_manager" on public.markdowns for update to authenticated
  using (store_id in (select store_id from public.store_members
    where user_id = (select auth.uid()) and role in ('owner', 'manager')))
  with check (store_id in (select store_id from public.store_members
    where user_id = (select auth.uid()) and role in ('owner', 'manager')));

create policy "audit_insert_member" on public.audit_log for insert to authenticated
  with check (actor = (select auth.uid())
    and store_id in (select store_id from public.store_members where user_id = (select auth.uid())));

create policy "events_insert_member" on public.batches for insert to authenticated
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
create policy "events_insert_member" on public.stock for insert to authenticated
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
create policy "events_update_member" on public.stock for update to authenticated
  using (store_id in (select store_id from public.store_members where user_id = (select auth.uid())))
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
create policy "events_insert_member" on public.sales for insert to authenticated
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
create policy "events_update_member" on public.sales for update to authenticated
  using (store_id in (select store_id from public.store_members where user_id = (select auth.uid())))
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
create policy "events_insert_member" on public.sale_lines for insert to authenticated
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
create policy "events_insert_member" on public.waste_events for insert to authenticated
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));

grant select on public.stores, public.store_members, public.signing_keys,
  public.sale_lines, public.waste_events to authenticated;
grant select, insert on public.batches, public.sale_lines, public.waste_events to authenticated;
grant select, insert, update on public.stock, public.sales to authenticated;
grant select, insert, update, delete on public.products, public.markdown_rules to authenticated;
grant select, update on public.markdowns to authenticated;
grant select, insert on public.audit_log to authenticated;
grant usage, select on sequence public.audit_log_id_seq to authenticated;

-- Functions (security invoker: the caller's policies apply; each also checks membership
-- up front for a clear error) --------------------------------------------------------

create schema private;
grant usage on schema private to authenticated;

create function private.is_member(p_store uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.store_members
    where store_id = p_store and user_id = (select auth.uid())
  );
$$;
grant execute on function private.is_member(uuid) to authenticated;

-- Receive a batch: one row per delivery line, idempotent on (source_ref, gtin, lot).
create function public.receive_batch(
  p_store uuid, p_gtin text, p_lot text, p_source_ref text, p_expiry date,
  p_date_type text, p_qty integer, p_location text default 'backroom',
  p_estimated boolean default false, p_short_dated boolean default false
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  insert into public.batches (store_id, gtin, lot, source_ref, expiry_date, date_type,
      received_at, received_qty, estimated, short_dated)
    values (p_store, p_gtin, p_lot, p_source_ref, p_expiry, p_date_type,
      current_date, p_qty, p_estimated, p_short_dated)
    on conflict (store_id, source_ref, gtin, lot) do nothing
    returning id into v_id;
  if v_id is null then
    select id into v_id from public.batches
      where store_id = p_store and source_ref = p_source_ref and gtin = p_gtin
        and lot is not distinct from p_lot;
    return v_id;
  end if;
  insert into public.stock (batch_id, store_id, location, qty) values (v_id, p_store, p_location, p_qty);
  insert into public.audit_log (store_id, action, detail)
    values (p_store, 'receive', p_qty || ' x ' || p_gtin || ' from ' || p_source_ref);
  return v_id;
end $$;
grant execute on function public.receive_batch(uuid, text, text, text, date, text, integer, text, boolean, boolean) to authenticated;

-- Move units between locations; stock can never go negative.
create function public.move_stock(p_store uuid, p_batch uuid, p_from text, p_to text, p_qty integer)
returns void
language plpgsql set search_path = '' as $$
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  update public.stock set qty = qty - p_qty
    where batch_id = p_batch and store_id = p_store and location = p_from and qty >= p_qty;
  if not found then
    raise exception 'not enough stock to move' using errcode = '23514';
  end if;
  insert into public.stock (batch_id, store_id, location, qty) values (p_batch, p_store, p_to, p_qty)
    on conflict (batch_id, location) do update set qty = public.stock.qty + excluded.qty;
  insert into public.audit_log (store_id, action, detail)
    values (p_store, 'move', p_qty || ' of ' || p_batch || ' ' || p_from || ' to ' || p_to);
end $$;
grant execute on function public.move_stock(uuid, uuid, text, text, integer) to authenticated;

-- Record waste and take the units out of stock.
create function public.record_waste(p_store uuid, p_batch uuid, p_location text, p_qty integer, p_reason text)
returns void
language plpgsql set search_path = '' as $$
declare
  v_cost integer;
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  update public.stock set qty = qty - p_qty
    where batch_id = p_batch and store_id = p_store and location = p_location and qty >= p_qty;
  if not found then
    raise exception 'not enough stock to write off' using errcode = '23514';
  end if;
  select coalesce(p.unit_cost, 0) * p_qty into v_cost
    from public.batches b join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
    where b.id = p_batch;
  insert into public.waste_events (store_id, batch_id, qty, reason, value_at_cost)
    values (p_store, p_batch, p_qty, p_reason, coalesce(v_cost, 0));
  insert into public.audit_log (store_id, action, detail)
    values (p_store, 'waste', p_qty || ' of ' || p_batch || ' (' || p_reason || ')');
end $$;
grant execute on function public.record_waste(uuid, uuid, text, integer, text) to authenticated;

-- Pay for a basket of (gtin, qty) pairs. Idempotent on p_sale_id; allocates first-expiry-first-out
-- from shelf then rescue, skipping recalled and quarantined batches and anything past its date;
-- units are taken with a conditional update so two tills cannot sell the last unit twice.
create function public.sell(p_store uuid, p_sale_id text, p_items jsonb)
returns integer
language plpgsql set search_path = '' as $$
declare
  v_item   jsonb;
  v_need   integer;
  v_take   integer;
  v_line   integer := 0;
  v_total  integer := 0;
  v_price  integer;
  v_mdid   uuid;
  v_batch  record;
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  if exists (select 1 from public.sales where store_id = p_store and id = p_sale_id) then
    return (select total from public.sales where store_id = p_store and id = p_sale_id);
  end if;
  insert into public.sales (id, store_id, total) values (p_sale_id, p_store, 0);

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_need := (v_item ->> 'qty')::integer;
    for v_batch in
      select s.batch_id, s.location, s.qty, b.expiry_date, p.base_price, p.name
      from public.stock s
      join public.batches b on b.id = s.batch_id
      join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
      where s.store_id = p_store and b.gtin = v_item ->> 'gtin' and s.location in ('shelf', 'rescue')
        and s.qty > 0 and b.status = 'active' and b.expiry_date >= current_date
      order by b.expiry_date, b.id
      for update of s
    loop
      exit when v_need = 0;
      v_take := least(v_need, v_batch.qty);
      select m.price, m.id into v_price, v_mdid from public.markdowns m
        where m.batch_id = v_batch.batch_id and m.status in ('approved', 'active')
        order by m.pct desc limit 1;
      v_price := coalesce(v_price, v_batch.base_price);
      update public.stock set qty = qty - v_take
        where batch_id = v_batch.batch_id and location = v_batch.location;
      v_line := v_line + 1;
      insert into public.sale_lines (store_id, sale_id, line_no, gtin, name, batch_id, qty, unit_price, markdown_id)
        values (p_store, p_sale_id, v_line, v_item ->> 'gtin', v_batch.name, v_batch.batch_id, v_take, v_price, v_mdid);
      v_total := v_total + v_take * v_price;
      v_need := v_need - v_take;
    end loop;
    if v_need > 0 then
      raise exception 'not enough sellable stock for %', v_item ->> 'gtin' using errcode = '23514';
    end if;
  end loop;

  update public.sales set total = v_total where store_id = p_store and id = p_sale_id;
  return v_total;
end $$;
grant execute on function public.sell(uuid, text, jsonb) to authenticated;
