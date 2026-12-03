CREATE TYPE "public"."admin_level" AS ENUM('state', 'district', 'upzp', 'pilot_mask');--> statement-breakpoint
CREATE TYPE "public"."overlay_op" AS ENUM('intersects', 'within', 'distance', 'contains');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('draft', 'verified');--> statement-breakpoint
CREATE TABLE "admin_areas" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"dataset_version" text NOT NULL,
	"level" "admin_level" NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"parent_code" text,
	"ncvi_value" numeric,
	"ncvi_reference" text,
	"geom" geometry(MultiPolygon, 4326) NOT NULL,
	CONSTRAINT "admin_areas_code_uq" UNIQUE("dataset_id","dataset_version","level","code"),
	CONSTRAINT "admin_areas_ncvi_upzp_only" CHECK ("admin_areas"."level" = 'upzp' OR ("admin_areas"."ncvi_value" IS NULL AND "admin_areas"."ncvi_reference" IS NULL)),
	CONSTRAINT "admin_areas_ncvi_has_reference" CHECK ("admin_areas"."ncvi_value" IS NULL OR "admin_areas"."ncvi_reference" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inputs" jsonb NOT NULL,
	"config_versions" jsonb NOT NULL,
	"dataset_versions" jsonb NOT NULL,
	"result" jsonb NOT NULL,
	"is_demo" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '90 days' NOT NULL,
	CONSTRAINT "assessments_no_notes" CHECK (NOT ("assessments"."inputs" ? 'notes')),
	CONSTRAINT "assessments_expiry_after_creation" CHECK ("assessments"."expires_at" > "assessments"."created_at")
);
--> statement-breakpoint
CREATE TABLE "datasets" (
	"id" text NOT NULL,
	"version" text NOT NULL,
	"title" text NOT NULL,
	"custodian" text NOT NULL,
	"published" date,
	"coverage" text NOT NULL,
	"source_crs" text NOT NULL,
	"scale" text NOT NULL,
	"licence" text NOT NULL,
	"limitations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "verification_status" DEFAULT 'draft' NOT NULL,
	"is_demo" boolean NOT NULL,
	"layer_id" text,
	"overlay_op" "overlay_op",
	"used_by" jsonb DEFAULT '{"cviParameters":[],"dsiCriteria":[],"ruleTriggers":[]}'::jsonb NOT NULL,
	"attribute_map" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sealed_at" timestamp with time zone,
	CONSTRAINT "datasets_pk" PRIMARY KEY("id","version"),
	CONSTRAINT "datasets_layer_has_op" CHECK (("datasets"."layer_id" IS NULL) = ("datasets"."overlay_op" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "layer_features" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"dataset_version" text NOT NULL,
	"geom" geometry(Geometry, 4326) NOT NULL,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lots" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"dataset_version" text NOT NULL,
	"lot_no" text NOT NULL,
	"mukim" text,
	"state" text NOT NULL,
	"district" text NOT NULL,
	"geom" geometry(MultiPolygon, 4326) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "places" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"dataset_version" text NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"state" text NOT NULL,
	"district" text NOT NULL,
	"geom" geometry(Geometry, 4326) NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_areas" ADD CONSTRAINT "admin_areas_dataset_fk" FOREIGN KEY ("dataset_id","dataset_version") REFERENCES "public"."datasets"("id","version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "layer_features" ADD CONSTRAINT "layer_features_dataset_fk" FOREIGN KEY ("dataset_id","dataset_version") REFERENCES "public"."datasets"("id","version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lots" ADD CONSTRAINT "lots_dataset_fk" FOREIGN KEY ("dataset_id","dataset_version") REFERENCES "public"."datasets"("id","version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_dataset_fk" FOREIGN KEY ("dataset_id","dataset_version") REFERENCES "public"."datasets"("id","version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_areas_dataset_idx" ON "admin_areas" USING btree ("dataset_id","dataset_version","level");--> statement-breakpoint
CREATE INDEX "admin_areas_geom_gist" ON "admin_areas" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "assessments_expires_at_idx" ON "assessments" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "datasets_layer_id_idx" ON "datasets" USING btree ("layer_id");--> statement-breakpoint
CREATE INDEX "layer_features_dataset_idx" ON "layer_features" USING btree ("dataset_id","dataset_version");--> statement-breakpoint
CREATE INDEX "layer_features_geom_gist" ON "layer_features" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "lots_dataset_idx" ON "lots" USING btree ("dataset_id","dataset_version");--> statement-breakpoint
CREATE INDEX "lots_lot_no_trgm" ON "lots" USING gin ("lot_no" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "lots_geom_gist" ON "lots" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "places_dataset_idx" ON "places" USING btree ("dataset_id","dataset_version");--> statement-breakpoint
CREATE INDEX "places_name_trgm" ON "places" USING gin ("name" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "places_geom_gist" ON "places" USING gist ("geom");