DROP TRIGGER IF EXISTS datasets_sealed ON datasets;
DROP FUNCTION IF EXISTS pesisir_protect_sealed_dataset();
DROP TRIGGER IF EXISTS lots_sealed ON lots;
DROP TRIGGER IF EXISTS places_sealed ON places;
DROP TRIGGER IF EXISTS admin_areas_sealed ON admin_areas;
DROP TRIGGER IF EXISTS layer_features_sealed ON layer_features;
DROP FUNCTION IF EXISTS pesisir_reject_sealed_rows();
