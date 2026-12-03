-- T-2: a dataset version is immutable once imported.
--
-- The import pipeline (T-4) inserts a `datasets` row, loads its rows into one of the
-- spatial tables, then sets `sealed_at`. From then on:
--   * no rows can be added to, changed in or removed from that version;
--   * the dataset's identity, geometry-related metadata and seal cannot change.
-- Only `status` (draft -> verified) may still change, because verification is a review
-- outcome, not a change to the data. A new import is always a new version.

CREATE FUNCTION pesisir_reject_sealed_rows() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  ds_id text;
  ds_version text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    ds_id := OLD.dataset_id; ds_version := OLD.dataset_version;
  ELSE
    ds_id := NEW.dataset_id; ds_version := NEW.dataset_version;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Moving a row between versions would change both; check the old one too.
    IF EXISTS (SELECT 1 FROM datasets d WHERE d.id = OLD.dataset_id AND d.version = OLD.dataset_version AND d.sealed_at IS NOT NULL) THEN
      RAISE EXCEPTION 'dataset %@% is sealed and cannot change', OLD.dataset_id, OLD.dataset_version
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
  END IF;

  IF EXISTS (SELECT 1 FROM datasets d WHERE d.id = ds_id AND d.version = ds_version AND d.sealed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'dataset %@% is sealed and cannot change', ds_id, ds_version
      USING ERRCODE = 'integrity_constraint_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER layer_features_sealed BEFORE INSERT OR UPDATE OR DELETE ON layer_features
  FOR EACH ROW EXECUTE FUNCTION pesisir_reject_sealed_rows();--> statement-breakpoint
CREATE TRIGGER admin_areas_sealed BEFORE INSERT OR UPDATE OR DELETE ON admin_areas
  FOR EACH ROW EXECUTE FUNCTION pesisir_reject_sealed_rows();--> statement-breakpoint
CREATE TRIGGER places_sealed BEFORE INSERT OR UPDATE OR DELETE ON places
  FOR EACH ROW EXECUTE FUNCTION pesisir_reject_sealed_rows();--> statement-breakpoint
CREATE TRIGGER lots_sealed BEFORE INSERT OR UPDATE OR DELETE ON lots
  FOR EACH ROW EXECUTE FUNCTION pesisir_reject_sealed_rows();--> statement-breakpoint

CREATE FUNCTION pesisir_protect_sealed_dataset() RETURNS trigger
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
$$;--> statement-breakpoint

CREATE TRIGGER datasets_sealed BEFORE UPDATE OR DELETE ON datasets
  FOR EACH ROW EXECUTE FUNCTION pesisir_protect_sealed_dataset();
