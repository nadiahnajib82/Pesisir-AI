// Sample for the import pipeline (T-4): two made-up "erosion" zones off the Terengganu coast,
// given here in EPSG:4326. `make.ts` projects them into GDM2000 / Peninsula RSO (EPSG:3375)
// with proj4js and writes `erosion-rso.shp`; the database test imports that shapefile and
// checks PostGIS brings the features back to these coordinates. NOT real data.

/** EPSG:3375 GDM2000 / Peninsula RSO, as published in the EPSG registry. */
export const RSO_3375 =
  '+proj=omerc +lat_0=4 +lonc=102.25 +alpha=323.0257964666666 +k=0.99984 +x_0=804671 +y_0=0 +no_uoff +gamma=323.1301023611111 +ellps=GRS80 +units=m +no_defs';

/** ESRI-style .prj for EPSG:3375 (what custodians' GIS software writes next to the .shp). */
export const RSO_3375_PRJ =
  'PROJCS["GDM_2000_Peninsula_RSO",GEOGCS["GCS_GDM_2000",DATUM["D_GDM_2000",SPHEROID["GRS_1980",6378137.0,298.257222101]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]],PROJECTION["Hotine_Oblique_Mercator_Azimuth_Natural_Origin"],PARAMETER["False_Easting",804671.0],PARAMETER["False_Northing",0.0],PARAMETER["Scale_Factor",0.99984],PARAMETER["Azimuth",-36.97420353333333],PARAMETER["Longitude_Of_Center",102.25],PARAMETER["Latitude_Of_Center",4.0],UNIT["Meter",1.0]]';

export const SAMPLE_FEATURES: { lonLat: [number, number][]; attributes: Record<string, string | number> }[] = [
  {
    lonLat: [[103.12, 5.34], [103.12, 5.36], [103.14, 5.36], [103.14, 5.34], [103.12, 5.34]],
    attributes: { KELAS: 4, NAMA: 'Zon A', CATATAN: 'not mapped, must not be stored' },
  },
  {
    lonLat: [[103.15, 5.3], [103.15, 5.32], [103.17, 5.32], [103.17, 5.3], [103.15, 5.3]],
    attributes: { KELAS: 2, NAMA: 'Zon B', CATATAN: 'not mapped, must not be stored' },
  },
];
