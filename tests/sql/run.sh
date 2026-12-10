#!/usr/bin/env bash
# Runs the migrations on a scratch PostgreSQL cluster and proves RLS isolation and atomic stock.
# Needs PostgreSQL 15+ binaries (set PGBIN) and the ability to run them (root is handled).
set -euo pipefail
cd "$(dirname "$0")/../.."
PGBIN=${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}
DIR=$(mktemp -d); PORT=${PGPORT:-54329}
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
mkdir -p "$DIR/sql" && cp migrations/*.sql tests/sql/stub.sql tests/sql/seed.sql "$DIR/sql/"
[ "$(id -u)" = 0 ] && chown -R postgres "$DIR"
cleanup() { run "$PGBIN/pg_ctl -D $DIR/data stop -m immediate >/dev/null 2>&1 || true"; rm -rf "$DIR"; }
trap cleanup EXIT
run "$PGBIN/initdb -D $DIR/data -U postgres -A trust >/dev/null"
run "$PGBIN/pg_ctl -D $DIR/data -o '-p $PORT -k $DIR -c listen_addresses=' -l $DIR/log -w start >/dev/null"
P="psql -h $DIR -p $PORT -U postgres -v ON_ERROR_STOP=1 -q -X"
run "$P -d postgres -c 'create database t'"
Q() { run "$P -d t -At $*"; }
Q -f "$DIR/sql/stub.sql"
for f in "$DIR"/sql/2*.sql; do Q -f "$f"; done
Q -f "$DIR/sql/seed.sql"
echo "ok  migrations apply to an empty database"

A=00000000-0000-0000-0000-00000000000a; B=00000000-0000-0000-0000-00000000000b
fail() { echo "FAIL $1"; exit 1; }
as() { local who=$1; shift; Q -c "\"set role authenticated; set app.uid='$who'; $*\"" 2>&1 | tail -1; }
expect() { local name=$1 want=$2 got=$3; [ "$got" = "$want" ] || fail "$name (want '$want', got '$got')"; echo "ok  $name"; }

Q -c "\"insert into products values ('$A','111','Milk','dairy','use_by',0,5500,4000,false,false),('$B','111','Milk','dairy','use_by',0,100,50,false,false)\""
expect "alice sees only store A"  "1|Store A" "$(as alice "select count(*)||'|'||min(name) from stores")"
expect "bob sees only store B"    "1|Store B" "$(as bob "select count(*)||'|'||min(name) from stores")"
expect "alice cannot see store B products" "1" "$(as alice "select count(*) from products")"
expect "a stranger sees nothing"  "0" "$(as nobody "select count(*) from stores")"
expect "staff cannot write products" "0" "$(as carol "with u as (update products set base_price = 1 where store_id='$A' returning 1) select count(*) from u")"
expect "owner can write products" "1" "$(as alice "with u as (update products set base_price = 5600 where store_id='$A' returning 1) select count(*) from u")"
expect "owner cannot write another store's products" "0" "$(as alice "with u as (update products set base_price = 1 where store_id='$B' returning 1) select count(*) from u")"
refused() { Q -c "\"set role authenticated; set app.uid='$1'; $2\"" 2>&1 | grep -c "$3" || true; }
expect "cross-store receive is refused" "1" "$(refused alice "select public.receive_batch('$B','111','L1','S1',current_date + 5,'use_by',5)" "not a member")"
expect "staff can receive into own store" "1" "$(as carol "select count(*) from (select public.receive_batch('$A','111','L1','S1',current_date + 5,'use_by',10,'shelf')) x")"
expect "receive is idempotent" "1" "$(as carol "select count(*) from (select public.receive_batch('$A','111','L1','S1',current_date + 5,'use_by',10,'shelf')) x" >/dev/null; Q -c "\"select count(*) from batches where store_id='$A'\"")"
expect "audit rows cannot be forged for another user" "1" "$(refused carol "insert into audit_log (store_id, actor, action, detail) values ('$A','alice','x','y')" "row-level security")"

# Concurrency: 10 units on the shelf, 25 tills each sell 1 at once. Exactly 10 may succeed.
BID=$(Q -c "\"select id from batches where store_id='$A'\"")
for i in $(seq 1 25); do
  ( Q -c "\"set role authenticated; set app.uid='alice'; select public.sell('$A','sale-$i','[{\\\"gtin\\\":\\\"111\\\",\\\"qty\\\":1}]'::jsonb)\"" >/dev/null 2>&1 && echo ok || echo no ) &
done > "$DIR/res"; wait
OKS=$(grep -c ok "$DIR/res" || true)
expect "exactly 10 of 25 simultaneous sales succeed" "10" "$OKS"
expect "stock ends at 0, never negative" "0" "$(Q -c "\"select min(qty) from stock where batch_id='$BID'\"")"
expect "sold lines add up to the stock received" "10" "$(Q -c "\"select coalesce(sum(qty),0) from sale_lines where batch_id='$BID'\"")"
