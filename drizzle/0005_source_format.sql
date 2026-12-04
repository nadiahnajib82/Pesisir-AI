-- T-15: record the file format a dataset version was imported from, for /data.
-- Versions imported before this migration keep NULL (shown as "not recorded", never guessed).
-- The sealed-dataset trigger now also protects the new column.
CREATE TYPE "public"."source_format" AS ENUM('shapefile', 'geojson', 'csv');--> statement-breakpoint
ALTER TABLE "datasets" ADD COLUMN "source_format" "source_format";--> statement-breakpoint

CREATE OR REPLACE FUNCTION pesisir_protect_sealed_dataset() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.sealed_at IS NOT NULL THEN
      RAISE EXCEPTION 'dataset %@% is sealed and cannot be deleted', OLD.id, OLD.version
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.sealed_at IS NOT NULL AND (
       NEW.id IS DISTINCT FROM OLD.id
    OR NEW.version IS DISTINCT FROM OLD.version
    OR NEW.title IS DISTINCT FROM OLD.title
    OR NEW.custodian IS DISTINCT FROM OLD.custodian
    OR NEW.published IS DISTINCT FROM OLD.published
    OR NEW.coverage IS DISTINCT FROM OLD.coverage
    OR NEW.source_crs IS DISTINCT FROM OLD.source_crs
    OR NEW.source_format IS DISTINCT FROM OLD.source_format
    OR NEW.scale IS DISTINCT FROM OLD.scale
    OR NEW.licence IS DISTINCT FROM OLD.licence
    OR NEW.limitations IS DISTINCT FROM OLD.limitations
    OR NEW.is_demo IS DISTINCT FROM OLD.is_demo
    OR NEW.layer_id IS DISTINCT FROM OLD.layer_id
    OR NEW.overlay_op IS DISTINCT FROM OLD.overlay_op
    OR NEW.used_by IS DISTINCT FROM OLD.used_by
    OR NEW.attribute_map IS DISTINCT FROM OLD.attribute_map
    OR NEW.imported_at IS DISTINCT FROM OLD.imported_at
    OR NEW.sealed_at IS DISTINCT FROM OLD.sealed_at
  ) THEN
    RAISE EXCEPTION 'dataset %@% is sealed; import a new version instead', OLD.id, OLD.version
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  RETURN NEW;
END;
$$;
