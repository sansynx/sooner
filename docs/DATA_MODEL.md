# Data model

Source of truth: [`migrations/`](../migrations). Every table carries `store_id` and has row level security on. Shoppers have no rows here.

| Table                 | Purpose                                                                                                     | Key                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `stores`              | One row per store: code, region (`IN`, `GB`, `US`), time zone, currency (`INR`, `GBP`, `USD`), sale cut-off | `id`                                             |
| `store_members`       | Which signed-in user belongs to which store, and as `owner`, `manager` or `staff`                           | `(store_id, user_id)`                            |
| `signing_keys`        | Public keys a store has published, with validity window and revocation                                      | `(store_id, kid)`                                |
| `products`            | Catalogue by GTIN: category, default date type, base price and unit cost in minor units                     | `(store_id, gtin)`                               |
| `batches`             | One delivery line: lot, expiry, date type, quantity, flags for estimated and short-dated, status            | `id`, unique `(store_id, source_ref, gtin, lot)` |
| `stock`               | Units per batch and location (`backroom`, `shelf`, `rescue`), `qty >= 0` enforced by a check                | `(batch_id, location)`                           |
| `markdown_rules`      | Ladder per category: percentage steps, floor, maximum                                                       | `(store_id, category)`                           |
| `markdowns`           | Suggested and approved price cuts per batch                                                                 | `id`                                             |
| `sales`, `sale_lines` | A paid basket and its lines, with the batch each unit came from                                             | `(store_id, id)`                                 |
| `waste_events`        | Written-off units with reason and value at cost                                                             | `id`                                             |
| `audit_log`           | Who did what; inserts must name the caller                                                                  | `id`                                             |

Functions (all check membership first and run with the caller's policies):
`receive_batch` (idempotent), `move_stock` and `record_waste` (conditional update, never below zero), `sell` (idempotent on sale id, first-expiry-first-out, row locks so two tills cannot sell the last unit twice).

Indexes cover the hot paths: batches by `(store_id, expiry_date)`, stock, markdowns and audit by store.

Money is integer minor units. Dates are `date` columns, handled as store-local calendar days.

`pnpm test:sql` applies every migration to an empty scratch PostgreSQL, then checks store isolation, role limits, idempotent receiving and that 25 simultaneous sales of 10 units succeed exactly 10 times.
