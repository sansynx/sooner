-- Hardening: the date override is enforced in SQL (not only in the app), and owners manage their team.

create or replace function public.sell(p_store uuid, p_sale_id text, p_items jsonb)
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
    if v_over and not private.is_manager(p_store) then
      raise exception 'only a manager or owner can sell past the date' using errcode = '42501';
    end if;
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

-- Team management. Only an owner changes membership; every change is audited.
-- Names and emails live in the auth schema, which the runtime role cannot read, so the
-- list is served by a security-definer function that checks the caller first.
create or replace function private.is_owner(p_store uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.store_members
    where store_id = p_store and user_id = (select auth.uid()) and role = 'owner');
$$;
grant execute on function private.is_owner(uuid) to authenticated;

create or replace function public.team_list(p_store uuid)
returns table (user_id text, name text, email text, role text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_manager(p_store) then
    raise exception 'only a manager or owner can see the team' using errcode = '42501';
  end if;
  return query
    select m.user_id, u.name, u.email, m.role
    from public.store_members m join auth."user" u on u.id = m.user_id
    where m.store_id = p_store
    order by (m.role = 'owner') desc, (m.role = 'manager') desc, u.name;
end $$;

create or replace function public.team_add(p_store uuid, p_user text, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(p_store) then
    raise exception 'only an owner can add people' using errcode = '42501';
  end if;
  if p_role not in ('manager', 'staff') then
    raise exception 'role must be manager or staff' using errcode = '23514';
  end if;
  if not exists (select 1 from auth."user" where id = p_user) then
    raise exception 'unknown user' using errcode = '23503';
  end if;
  insert into public.store_members (store_id, user_id, role) values (p_store, p_user, p_role);
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()), 'team_added', p_user || ' as ' || p_role);
end $$;

create or replace function public.team_set_role(p_store uuid, p_user text, p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(p_store) then
    raise exception 'only an owner can change roles' using errcode = '42501';
  end if;
  if p_role not in ('manager', 'staff') then
    raise exception 'role must be manager or staff' using errcode = '23514';
  end if;
  update public.store_members set role = p_role
    where store_id = p_store and user_id = p_user and role <> 'owner';
  if not found then
    raise exception 'that person is not on this team, or is an owner' using errcode = '23503';
  end if;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()), 'team_role_changed', p_user || ' to ' || p_role);
end $$;

create or replace function public.team_remove(p_store uuid, p_user text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(p_store) then
    raise exception 'only an owner can remove people' using errcode = '42501';
  end if;
  delete from public.store_members
    where store_id = p_store and user_id = p_user and role <> 'owner';
  if not found then
    raise exception 'that person is not on this team, or is an owner' using errcode = '23503';
  end if;
  insert into public.audit_log (store_id, actor, action, detail)
    values (p_store, (select auth.uid()), 'team_removed', p_user);
end $$;

revoke all on function public.team_list(uuid), public.team_add(uuid, text, text),
  public.team_set_role(uuid, text, text), public.team_remove(uuid, text) from public;
grant execute on function public.team_list(uuid), public.team_add(uuid, text, text),
  public.team_set_role(uuid, text, text), public.team_remove(uuid, text) to authenticated;
