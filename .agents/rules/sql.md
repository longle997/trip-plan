# Supabase / SQL conventions (OBSERVED)

- Schema `trip_plan` is backend-only. `anon` / `authenticated` have no table grants; RLS is on with no browser policies. Do not expose this schema through the Data API.
- Migrations live in `supabase/migrations/` and must stay ordered and additive. Do not reset a database that contains data.
- `view_links.token_sha256` stores a 32-byte hash, not the raw token. `assets` stores metadata and object keys, not image bytes. Use a private Storage bucket.
- `tests/schema_integrity.sql` is rollback-only for an isolated disposable database; it is not a migration.
- Production SQL, `db push`, and remote resets require a separate explicit grant. Observed MCP project named "Trip Plan" (`masnngrrwzauasthfflt`, ap-south-1, ACTIVE_HEALTHY) is an identity to confirm with the owner before any write.
