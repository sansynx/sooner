-- India (INR) is the default market, so stores may use region IN and currency INR.
alter table public.stores drop constraint stores_region_check;
alter table public.stores add constraint stores_region_check check (region in ('IN', 'GB', 'US'));
alter table public.stores drop constraint stores_currency_check;
alter table public.stores add constraint stores_currency_check check (currency in ('INR', 'GBP', 'USD'));
