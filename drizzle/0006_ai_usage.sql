-- T-20: daily AI explanation usage, so AI spend cannot pass the configured daily cap.
-- One `global` row per day plus one row per hashed caller IP (never the raw address).
CREATE TABLE "ai_usage" (
	"day" date NOT NULL,
	"scope" text NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_usage_pk" PRIMARY KEY("day","scope"),
	CONSTRAINT "ai_usage_count_non_negative" CHECK ("ai_usage"."count" >= 0),
	CONSTRAINT "ai_usage_scope_format" CHECK ("ai_usage"."scope" ~ '^(global|ip:[0-9a-f]{64})$')
);
