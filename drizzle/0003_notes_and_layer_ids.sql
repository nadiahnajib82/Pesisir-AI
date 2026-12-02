-- T-2 review follow-up.
-- 1. Saved assessments reject a `notes` key at any depth of `inputs`, not only the top level.
ALTER TABLE "assessments" DROP CONSTRAINT "assessments_no_notes";--> statement-breakpoint
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_no_notes" CHECK (NOT jsonb_path_exists("assessments"."inputs", 'strict $.**.notes'));--> statement-breakpoint

-- 2. A layer id belongs to exactly one dataset id (across all of that dataset's versions),
--    so a query by layer id + pins can never merge features from two different datasets.
CREATE FUNCTION pesisir_one_dataset_per_layer() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.layer_id IS NOT NULL THEN
    -- Serialise concurrent imports of the same layer id.
    PERFORM pg_advisory_xact_lock(hashtext('pesisir.layer_id:' || NEW.layer_id));
    IF EXISTS (SELECT 1 FROM datasets d WHERE d.layer_id = NEW.layer_id AND d.id <> NEW.id) THEN
      RAISE EXCEPTION 'layer id % already belongs to another dataset', NEW.layer_id
        USING ERRCODE = 'unique_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER datasets_one_dataset_per_layer BEFORE INSERT OR UPDATE OF layer_id, id ON datasets
  FOR EACH ROW EXECUTE FUNCTION pesisir_one_dataset_per_layer();
