-- Today's rescue deals are public by design (shoppers see them without an account).
-- Only items with an active markdown and units on the rescue shelf are exposed: name, prices, date.
create function public.published_deals(p_code text)
returns table (store_name text, currency text, region text, name text, price integer, was integer, expiry date, date_type text)
language sql stable security definer set search_path = '' as $$
  select s.name, s.currency, s.region, p.name, m.price, p.base_price, b.expiry_date, b.date_type
  from public.stores s
  join public.markdowns m on m.store_id = s.id and m.status = 'active'
  join public.batches b on b.id = m.batch_id and b.status = 'active'
  join public.products p on p.store_id = b.store_id and p.gtin = b.gtin
  where s.code = upper(p_code)
    and exists (select 1 from public.stock st where st.batch_id = b.id and st.location = 'rescue' and st.qty > 0)
  order by b.expiry_date, p.name
$$;
grant execute on function public.published_deals(text) to authenticated;
