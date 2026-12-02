# Rollback scripts

drizzle-kit only applies migrations forwards. Each file here undoes the migration with
the same number, so every migration is reversible (docs/REVIEW.md §3).

To roll back, run the files in **reverse order** against the target database, then delete
the matching rows from `drizzle.__drizzle_migrations`. On Neon, the safer first option is
to restore the branch to a point in time before the migration (Neon console → Branches →
Restore) — preview branches can simply be deleted and recreated.

`tests/config/migrations.test.ts` fails if a migration has no rollback file here.
