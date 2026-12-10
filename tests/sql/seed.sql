insert into auth."user" values ('alice'), ('bob'), ('carol');
insert into public.stores (id, name, code, region, timezone, currency) values
  ('00000000-0000-0000-0000-00000000000a', 'Store A', 'AAA', 'IN', 'Asia/Kolkata', 'INR'),
  ('00000000-0000-0000-0000-00000000000b', 'Store B', 'BBB', 'GB', 'Europe/London', 'GBP');
insert into public.store_members values
  ('00000000-0000-0000-0000-00000000000a', 'alice', 'owner'),
  ('00000000-0000-0000-0000-00000000000a', 'carol', 'staff'),
  ('00000000-0000-0000-0000-00000000000b', 'bob', 'owner');
