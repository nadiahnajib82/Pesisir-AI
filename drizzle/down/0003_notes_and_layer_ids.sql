DROP TRIGGER IF EXISTS datasets_one_dataset_per_layer ON datasets;
DROP FUNCTION IF EXISTS pesisir_one_dataset_per_layer();
ALTER TABLE "assessments" DROP CONSTRAINT "assessments_no_notes";
ALTER TABLE "assessments" ADD CONSTRAINT "assessments_no_notes" CHECK (NOT ("assessments"."inputs" ? 'notes'));
