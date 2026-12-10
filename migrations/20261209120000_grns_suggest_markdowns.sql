-- Goods received notes, a demo flag, a per-rule maximum discount and the markdown suggester in SQL.

alter table public.stores add column is_demo boolean not null default false;
alter table public.markdown_rules add column max_pct integer not null default 60 check (max_pct between 0 and 100);

create table public.grns (
  id          uuid primary key default gen_random_uuid(),
  store_id    uuid not null references public.stores (id) on delete cascade,
  source_ref  text not null,
  supplier    text,
  received_at date not null default current_date,
  line_count  integer not null default 0 check (line_count >= 0),
  created_by  text references auth."user" (id) on delete set null,
  unique (store_id, source_ref)
);
create index grns_store_idx on public.grns (store_id, received_at);
alter table public.grns enable row level security;
create policy "grns_select_member" on public.grns for select to authenticated
  using (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
create policy "grns_insert_member" on public.grns for insert to authenticated
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
create policy "grns_update_member" on public.grns for update to authenticated
  using (store_id in (select store_id from public.store_members where user_id = (select auth.uid())))
  with check (store_id in (select store_id from public.store_members where user_id = (select auth.uid())));
grant select, insert, update on public.grns to authenticated;

-- Hot paths: stock lookups by product, FEFO scans of active batches, sales by day.
create index batches_store_gtin_expiry_idx on public.batches (store_id, gtin, expiry_date) where status = 'active';
create index sales_store_at_idx on public.sales (store_id, at);

-- receive_batch now also records the delivery note (one per source_ref) and counts its lines.
create or replace function public.receive_batch(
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
  insert into public.grns (store_id, source_ref, created_by)
    values (p_store, p_source_ref, (select auth.uid()))
    on conflict (store_id, source_ref) do nothing;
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
  update public.grns set line_count = line_count + 1 where store_id = p_store and source_ref = p_source_ref;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()), 'receive', p_qty || ' x ' || p_gtin || ' from ' || p_source_ref);
  return v_id;
end $$;

-- What should be marked down right now: best ladder step for the days left, held to the rule's
-- maximum discount and a price floor (the larger of floor_pct of the base price and unit cost).
create function private.markdown_candidates(p_store uuid)
returns table (batch_id uuid, gtin text, name text, days_left integer, pct integer, price integer)
language sql stable security definer set search_path = '' as $$
  with calc as (
    select b.id as batch_id, b.gtin, p.name,
           (b.expiry_date - (now() at time zone s.timezone)::date) as dl,
           p.base_price, p.unit_cost, r.ladder, r.floor_pct, r.max_pct
    from public.batches b
    join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
    join public.stores s on s.id = b.store_id
    join public.markdown_rules r on r.store_id = b.store_id and r.category = p.category
    where b.store_id = p_store and b.status = 'active'
      and exists (select 1 from public.stock st where st.batch_id = b.id and st.qty > 0)
  ), wanted as (
    select c.*, coalesce((select max((e ->> 'pct')::int) from jsonb_array_elements(c.ladder) e
                           where c.dl <= (e ->> 'daysLeft')::int), 0) as w
    from calc c where c.dl >= 0
  ), priced as (
    select w.*, least(w.w, w.max_pct) as p0,
           greatest(round(w.base_price * (100 - least(w.w, w.max_pct)) / 100.0)::int,
                    greatest(round(w.base_price * w.floor_pct / 100.0)::int, coalesce(w.unit_cost, 0))) as price0
    from wanted w where w.w > 0
  )
  select pr.batch_id, pr.gtin, pr.name, pr.dl, round((pr.base_price - pr.price0) * 100.0 / pr.base_price)::int, pr.price0
  from priced pr where pr.price0 < pr.base_price
$$;

-- Refreshes suggestions for a store: updates or creates 'suggested' rows, drops ones that no longer
-- apply, leaves approved and active markdowns alone. Returns the current candidates.
create function public.suggest_markdowns(p_store uuid)
returns table (batch_id uuid, gtin text, name text, days_left integer, pct integer, price integer)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(p_store) then
    raise exception 'not a member of this store' using errcode = '42501';
  end if;
  delete from public.markdowns m
    where m.store_id = p_store and m.status = 'suggested'
      and m.batch_id not in (select c.batch_id from private.markdown_candidates(p_store) c);
  update public.markdowns m set pct = c.pct, price = c.price
    from private.markdown_candidates(p_store) c
    where m.store_id = p_store and m.batch_id = c.batch_id and m.status = 'suggested';
  insert into public.markdowns (store_id, batch_id, pct, price, status, sticker_code)
    select p_store, c.batch_id, c.pct, c.price, 'suggested',
           'RS' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))
    from private.markdown_candidates(p_store) c
    where not exists (select 1 from public.markdowns m
                      where m.batch_id = c.batch_id and m.status <> 'ended');
  return query select * from private.markdown_candidates(p_store);
end $$;
grant execute on function public.suggest_markdowns(uuid) to authenticated;
