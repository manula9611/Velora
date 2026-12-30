-- Run inside a REPEATABLE READ, READ ONLY transaction on the restored database.
-- Return aggregate values only. Leave expired holds in place until VELORA resumes.
WITH app_tables AS (
  SELECT oid, relname FROM pg_catalog.pg_class
  WHERE relnamespace = 'public'::regnamespace AND relkind = 'r'
    AND relname IN ('activity', 'artwork', 'attempts', 'bookings', 'halls', 'holds',
                    'inventory', 'movies', 'payments', 'plans', 'sessions', 'settings',
                    'shows', 'users', 'venues')
), keys AS (
  SELECT contype, convalidated FROM pg_catalog.pg_constraint
  WHERE conrelid IN (SELECT oid FROM app_tables) AND contype IN ('p', 'u', 'f')
), expected(screening, seat, claim, kind) AS (
  SELECT screening, jsonb_array_elements_text(body::jsonb->'seats'), id, 'sold'
  FROM public.bookings WHERE (body::jsonb->>'cancelled')::bigint = 0
  UNION ALL
  SELECT screening, jsonb_array_elements_text(body::jsonb->'seats'), id, 'held'
  FROM public.holds
), delta AS (
  (SELECT * FROM expected
   EXCEPT ALL SELECT screening, seat, claim, kind FROM public.inventory)
  UNION ALL
  (SELECT screening, seat, claim, kind FROM public.inventory
   EXCEPT ALL SELECT * FROM expected)
)
SELECT
  current_setting('transaction_read_only') = 'on' AS read_only,
  (SELECT count(*)::int FROM app_tables) AS tables,
  (SELECT count(*)::int FROM pg_catalog.pg_attribute
   WHERE attrelid IN (SELECT oid FROM app_tables) AND attnum > 0 AND NOT attisdropped) AS columns,
  (SELECT count(*)::int FROM pg_catalog.pg_index
   WHERE indrelid IN (SELECT oid FROM app_tables) AND indisvalid) AS valid_indexes,
  (SELECT count(*)::int FROM keys WHERE contype = 'p' AND convalidated) AS primary_keys,
  (SELECT count(*)::int FROM keys WHERE contype = 'u' AND convalidated) AS unique_keys,
  (SELECT count(*)::int FROM keys WHERE contype = 'f' AND convalidated) AS foreign_keys,
  (SELECT count(*)::int FROM delta) AS inventory_mismatches,
  (SELECT count(*)::int FROM public.bookings b
   WHERE NOT EXISTS (SELECT 1 FROM public.payments p WHERE p.source = b.source
                     AND p.outcome = 'Success')) AS missing_payments,
  (SELECT count(*)::int FROM (
    SELECT source FROM public.payments WHERE outcome = 'Success'
    GROUP BY source HAVING count(*) > 1
  ) duplicates) AS duplicate_payments,
  json_build_object(
    'activity', (SELECT count(*) FROM public.activity),
    'artwork', (SELECT count(*) FROM public.artwork),
    'attempts', (SELECT count(*) FROM public.attempts),
    'bookings', (SELECT count(*) FROM public.bookings),
    'halls', (SELECT count(*) FROM public.halls),
    'holds', (SELECT count(*) FROM public.holds),
    'inventory', (SELECT count(*) FROM public.inventory),
    'movies', (SELECT count(*) FROM public.movies),
    'payments', (SELECT count(*) FROM public.payments),
    'plans', (SELECT count(*) FROM public.plans),
    'sessions', (SELECT count(*) FROM public.sessions),
    'settings', (SELECT count(*) FROM public.settings),
    'shows', (SELECT count(*) FROM public.shows),
    'users', (SELECT count(*) FROM public.users),
    'venues', (SELECT count(*) FROM public.venues)
  ) AS counts;
