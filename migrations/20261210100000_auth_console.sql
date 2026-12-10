-- Better Auth tables (schema auth), wider currency/region checks, and the store-side functions the
-- console calls: receive_batch with status, sell with pinned batches, waste that closes empty batches,
-- markdown decisions, store settings. Auth tables are reachable only by the auth service role.

create schema if not exists auth;
create table if not exists auth."user" (id text primary key);
alter table auth."user"
  add column if not exists name text not null default '',
  add column if not exists email text,
  add column if not exists "emailVerified" boolean not null default false,
  add column if not exists image text,
  add column if not exists "createdAt" timestamptz not null default now(),
  add column if not exists "updatedAt" timestamptz not null default now();
create unique index if not exists user_email_key on auth."user" (lower(email));

create table if not exists auth.session (
  id text primary key,
  "expiresAt" timestamptz not null,
  token text not null unique,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now(),
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references auth."user" (id) on delete cascade
);
create index if not exists session_user_idx on auth.session ("userId");
create table if not exists auth.account (
  id text primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references auth."user" (id) on delete cascade,
  "accessToken" text, "refreshToken" text, "idToken" text,
  "accessTokenExpiresAt" timestamptz, "refreshTokenExpiresAt" timestamptz,
  scope text, password text,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
create index if not exists account_user_idx on auth.account ("userId");
create table if not exists auth.verification (
  id text primary key,
  identifier text not null, value text not null,
  "expiresAt" timestamptz not null,
  "createdAt" timestamptz not null default now(),
  "updatedAt" timestamptz not null default now()
);
-- Nothing in auth is readable by the runtime role; only sooner_auth (granted in scripts/db.mjs roles).
revoke all on all tables in schema auth from public, authenticated;

alter table public.stores drop constraint if exists stores_region_check;
alter table public.stores add constraint stores_region_check check (region in ('IN', 'GB', 'US'));
alter table public.stores drop constraint if exists stores_currency_check;
alter table public.stores add constraint stores_currency_check
  check (currency in ('INR', 'GBP', 'USD', 'EUR', 'AED', 'AUD', 'CAD', 'SGD'));

create function private.is_manager(p_store uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.store_members
    where store_id = p_store and user_id = (select auth.uid()) and role in ('owner', 'manager'));
$$;
grant execute on function private.is_manager(uuid) to authenticated;

-- receive_batch: status (quarantine when it arrives past its date), received date in the store's zone.
drop function public.receive_batch(uuid, text, text, text, date, text, integer, text, boolean, boolean);
create function public.receive_batch(
  p_store uuid, p_gtin text, p_lot text, p_source_ref text, p_expiry date,
  p_date_type text, p_qty integer, p_location text default 'backroom',
  p_estimated boolean default false, p_short_dated boolean default false,
  p_status text default 'active', p_sscc text default null
) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_id uuid;
  v_today date;
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  if p_qty < 1 then raise exception 'quantity must be at least 1' using errcode = '23514'; end if;
  select (now() at time zone timezone)::date into v_today from public.stores where id = p_store;
  insert into public.grns (store_id, source_ref, created_by, received_at)
    values (p_store, p_source_ref, (select auth.uid()), v_today)
    on conflict (store_id, source_ref) do nothing;
  insert into public.batches (store_id, gtin, lot, sscc, source_ref, expiry_date, date_type,
      received_at, received_qty, estimated, short_dated, status)
    values (p_store, p_gtin, p_lot, p_sscc, p_source_ref, p_expiry, p_date_type,
      v_today, p_qty, p_estimated, p_short_dated, p_status)
    on conflict (store_id, source_ref, gtin, lot) do nothing
    returning id into v_id;
  if v_id is null then
    select id into v_id from public.batches
      where store_id = p_store and source_ref = p_source_ref and gtin = p_gtin
        and lot is not distinct from p_lot;
    return v_id;
  end if;
  insert into public.stock (batch_id, store_id, location, qty) values (v_id, p_store, p_location, p_qty);
  update public.grns set line_count = line_count + 1 where store_id = p_store and source_ref = p_source_ref;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()),
      case when p_status = 'quarantine' then 'delivery_quarantined' else 'receive' end,
      p_qty || ' x ' || p_gtin || ' from ' || p_source_ref);
  return v_id;
end $$;
grant execute on function public.receive_batch(uuid, text, text, text, date, text, integer, text, boolean, boolean, text, text) to authenticated;

-- move_stock: moving approved markdowns to the rescue shelf activates them; only active batches go on sale.
create or replace function public.move_stock(p_store uuid, p_batch uuid, p_from text, p_to text, p_qty integer)
returns void
language plpgsql set search_path = '' as $$
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  if p_from = p_to or p_qty < 1 then raise exception 'invalid move' using errcode = '23514'; end if;
  if p_to <> 'backroom' and not exists
    (select 1 from public.batches where id = p_batch and store_id = p_store and status = 'active') then
    raise exception 'this batch cannot go on sale' using errcode = '23514';
  end if;
  update public.stock set qty = qty - p_qty
    where batch_id = p_batch and store_id = p_store and location = p_from and qty >= p_qty;
  if not found then
    raise exception 'not enough stock to move' using errcode = '23514';
  end if;
  insert into public.stock (batch_id, store_id, location, qty) values (p_batch, p_store, p_to, p_qty)
    on conflict (batch_id, location) do update set qty = public.stock.qty + excluded.qty;
  if p_to = 'rescue' then
    update public.markdowns set status = 'active'
      where batch_id = p_batch and store_id = p_store and status = 'approved';
  end if;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()), 'moved', p_qty || ' of ' || p_batch || ': ' || p_from || ' to ' || p_to);
end $$;

-- record_waste: cost falls back to 60% of the price; an emptied batch is closed and its markdowns end.
create or replace function public.record_waste(p_store uuid, p_batch uuid, p_location text, p_qty integer, p_reason text)
returns void
language plpgsql set search_path = '' as $$
declare
  v_cost integer;
  v_left integer;
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  if p_qty < 1 then raise exception 'quantity must be at least 1' using errcode = '23514'; end if;
  update public.stock set qty = qty - p_qty
    where batch_id = p_batch and store_id = p_store and location = p_location and qty >= p_qty;
  if not found then
    raise exception 'not enough stock to write off' using errcode = '23514';
  end if;
  select coalesce(p.unit_cost, round(p.base_price * 0.6)::int) * p_qty into v_cost
    from public.batches b join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
    where b.id = p_batch;
  insert into public.waste_events (store_id, batch_id, qty, reason, value_at_cost)
    values (p_store, p_batch, p_qty, p_reason, coalesce(v_cost, 0));
  select coalesce(sum(qty), 0) into v_left from public.stock where batch_id = p_batch;
  if v_left = 0 then
    update public.batches set status = 'closed' where id = p_batch and store_id = p_store;
    update public.markdowns set status = 'ended' where batch_id = p_batch and status <> 'ended';
  end if;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()), case when p_reason = 'donated' then 'donated' else 'waste' end,
      p_qty || ' of ' || p_batch || ' (' || p_reason || ')');
end $$;

-- Approve or reject a suggested markdown. Managers and owners only (the update policy enforces it too).
create function public.decide_markdown(p_store uuid, p_markdown uuid, p_approve boolean)
returns void
language plpgsql set search_path = '' as $$
begin
  if not private.is_manager(p_store) then
    raise exception 'only a manager or owner can decide markdowns' using errcode = '42501';
  end if;
  update public.markdowns
    set status = case when p_approve then 'approved' else 'ended' end,
        approved_by = case when p_approve then (select auth.uid()) else null end
    where id = p_markdown and store_id = p_store and status = 'suggested';
  if not found then return; end if;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()),
      case when p_approve then 'markdown_approved' else 'markdown_rejected' end, p_markdown::text);
end $$;
grant execute on function public.decide_markdown(uuid, uuid, boolean) to authenticated;

-- Store settings (managers and owners).
create function public.update_store(p_store uuid, p_name text, p_region text, p_currency text, p_cutoff text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_manager(p_store) then
    raise exception 'only a manager or owner can change settings' using errcode = '42501';
  end if;
  update public.stores set name = p_name, region = p_region, currency = p_currency, sale_cutoff = p_cutoff
    where id = p_store;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()), 'settings', 'store settings changed');
end $$;
grant execute on function public.update_store(uuid, text, text, text, text) to authenticated;

-- sell v2. Items: [{gtin, qty, batch?, location?, override?}].
--   With "batch": take from that batch and place (shelf or rescue) with a conditional update; the
--   price is the live markdown for rescue stock, else the shelf price.
--   Without: first-expiry-first-out across shelf and rescue.
-- A product that was never received is sold as an exception line and flagged in the audit log.
-- Idempotent on the sale id. Returns the total in minor units.
drop function public.sell(uuid, text, jsonb);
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
  v_over   boolean;
  v_today  date;
  v_prod   record;
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  if exists (select 1 from public.sales where store_id = p_store and id = p_sale_id) then
    return (select total from public.sales where store_id = p_store and id = p_sale_id);
  end if;
  select (now() at time zone timezone)::date into v_today from public.stores where id = p_store;
  insert into public.sales (id, store_id, total) values (p_sale_id, p_store, 0);

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_need := (v_item ->> 'qty')::integer;
    v_over := coalesce((v_item ->> 'override')::boolean, false);
    if v_need < 1 then raise exception 'quantity must be at least 1' using errcode = '23514'; end if;
    select name, base_price into v_prod from public.products
      where store_id = p_store and gtin = v_item ->> 'gtin';
    if not found then
      raise exception 'unknown product %', v_item ->> 'gtin' using errcode = '23503';
    end if;

    if not exists (select 1 from public.batches where store_id = p_store and gtin = v_item ->> 'gtin') then
      v_line := v_line + 1;
      insert into public.sale_lines (store_id, sale_id, line_no, gtin, name, batch_id, qty, unit_price)
        values (p_store, p_sale_id, v_line, v_item ->> 'gtin', v_prod.name, null, v_need, v_prod.base_price);
      v_total := v_total + v_need * v_prod.base_price;
      insert into public.audit_log (store_id, actor, action, detail)
        values (p_store, (select auth.uid()), 'inventory_exception', v_prod.name || ' sold but never received');
      continue;
    end if;

    for v_batch in
      select s.batch_id, s.location, s.qty, b.expiry_date, p.base_price, p.name
      from public.stock s
      join public.batches b on b.id = s.batch_id
      join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
      where s.store_id = p_store and b.gtin = v_item ->> 'gtin' and s.location in ('shelf', 'rescue')
        and s.qty > 0 and b.status = 'active'
        and (v_over or b.expiry_date >= v_today)
        and (v_item ->> 'batch' is null or b.id = (v_item ->> 'batch')::uuid)
        and (v_item ->> 'location' is null or s.location = v_item ->> 'location')
      order by b.expiry_date, b.id
      for update of s
    loop
      exit when v_need = 0;
      v_take := least(v_need, v_batch.qty);
      v_mdid := null; v_price := null;
      if v_batch.location = 'rescue' then
        select m.price, m.id into v_price, v_mdid from public.markdowns m
          where m.batch_id = v_batch.batch_id and m.status in ('approved', 'active')
          order by m.pct desc limit 1;
      end if;
      v_price := coalesce(v_price, v_batch.base_price);
      update public.stock set qty = qty - v_take
        where batch_id = v_batch.batch_id and location = v_batch.location and qty >= v_take;
      v_line := v_line + 1;
      insert into public.sale_lines (store_id, sale_id, line_no, gtin, name, batch_id, qty, unit_price, markdown_id)
        values (p_store, p_sale_id, v_line, v_item ->> 'gtin', v_batch.name, v_batch.batch_id, v_take, v_price, v_mdid);
      v_total := v_total + v_take * v_price;
      v_need := v_need - v_take;
    end loop;
    if v_need > 0 then
      raise exception 'not enough sellable stock for %', v_item ->> 'gtin' using errcode = '23514';
    end if;
    if v_over then
      insert into public.audit_log (store_id, actor, action, detail)
        values (p_store, (select auth.uid()), 'override', v_prod.name || ' sold past its date with manager approval');
    end if;
  end loop;

  update public.sales set total = v_total where store_id = p_store and id = p_sale_id;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()), 'sale', p_sale_id || ' total ' || v_total);
  return v_total;
end $$;
grant execute on function public.sell(uuid, text, jsonb) to authenticated;
