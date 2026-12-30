# Managed Cloud SQL recovery rehearsal

This procedure tests whether an isolated Cloud SQL backup can recover the VELORA schema and booking records. A successful [local PostgreSQL rehearsal](Verification.md#postgresql-recovery-rehearsal) only validates the logical restore and application checks on that computer.

## Check eligibility before creating resources

1. Identify the project, database engine, region, source instance and intended destination. Record the source state, settings version, automated backup and point-in-time recovery settings, and available recovery points. Keep the evidence in a private operations folder.
2. Check billing, the Cloud SQL Admin API and the permissions to create, restore and remove the test resources. A trial can restrict backups. If the provider rejects the operation, record the HTTP status, verify the resource list and mark the managed exercise **blocked**. Changing the billing plan or production configuration requires a separate decision.
3. For a synthetic exercise, use a dedicated billing-enabled test project and an explicitly approved temporary instance. Label it with a unique exercise identifier. Use the same PostgreSQL major version as the application. Keep network access restricted to approved connectors. Never change the application connection or route traffic to a rehearsal.

See [Firebase trial conditions](https://firebase.google.com/docs/sql-connect/pricing) and [Cloud SQL restore requirements](https://cloud.google.com/sql/docs/postgres/backup-recovery/restore).

## Exercise a synthetic backup

1. Load a synthetic VELORA programme into the disposable database. Include a completed payment, a separate seat hold, cancelled tickets, a group plan, test sessions and audit activity. Keep the application stopped during the comparison.
2. Verify the connection name against the approved temporary instance in the Cloud SQL console. Run the read-only check below and retain the aggregate result. Stop if the starting data is inconsistent.
3. Create a clearly labeled on-demand backup of the **temporary instance**. Wait for a successful backup and record its ID, location and completion time. Create a harmless marker table in the disposable database only after the backup succeeds.
4. Follow [Google's restore procedure](https://cloud.google.com/sql/docs/postgres/backup-recovery/restoring) and restore that backup to the same disposable instance. This replaces its contents. Verify the project, label and resource identifier again immediately before the restore. Never select the live VELORA instance. Record the operation times and any errors.
5. Once the operation succeeds, reconnect through the test connector. Confirm that the marker table is absent, then repeat the check below **before** starting VELORA. Startup can seed missing tables or remove expired sessions and holds.
6. Compare the two aggregate results. In an isolated app session, verify a payment retry, a sold-seat conflict, a single admission and rejection of a repeat scan. Record the time when users could resume booking separately from the restore operation's duration.
7. Delete only the approved test instance and its test backups. Check for retained backups and outstanding operations. Confirm the live source is still running with its original settings. Record the outcome, remaining risks and cleanup status. If cleanup fails, report the resource immediately so that charges can be stopped.

An exercise on synthetic data does not demonstrate recovery of production records, Firebase Authentication, point-in-time restore or regional failover.

## Read-only integrity check

Start `psql` from the project root, connected only to the isolated destination. Confirm the connector's target independently. The database name alone cannot identify a Cloud SQL instance.

```sql
\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT current_database(), current_setting('transaction_read_only');
\i tests/cloud-recovery.sql
ROLLBACK;
```

The [verification query](../tests/cloud-recovery.sql) returns counts only. It reconciles seat claims in both directions, includes held seats still present in the backup and checks payment outcomes. It exports no account data, ticket references, passwords or seat identifiers.

| Check | Expected for the current schema |
| --- | --- |
| Read-only transaction | True |
| VELORA tables and columns | 15 tables and 50 columns |
| Keys | 13 primary, 3 unique and 7 foreign keys |
| Valid indexes | 17 for the unmodified fixture schema |
| Inventory mismatches | 0 |
| Bookings without a successful payment | 0 |
| Payment sources with duplicate successes | 0 |
| Per-table row counts | Match the quiescent synthetic source |

Investigate unexpected counts or additional indexes against the deployed schema. Matching aggregate counts cannot establish byte-for-byte equality. The local `npm run test:recovery` command also compares complete row digests for its synthetic data.
