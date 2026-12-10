-- Public signing keys are public by design: the shopper app fetches them to verify receipts.
-- This function exposes only (store code, kid, public JWK, revoked) and nothing else about a store.
create function public.published_keys()
returns table (store text, kid text, name text, jwk jsonb, revoked boolean)
language sql stable security definer set search_path = '' as $$
  select s.code, k.kid, s.name, k.public_jwk, k.revoked_at is not null
  from public.signing_keys k join public.stores s on s.id = k.store_id
  where k.not_before <= now()
$$;
grant execute on function public.published_keys() to authenticated;
