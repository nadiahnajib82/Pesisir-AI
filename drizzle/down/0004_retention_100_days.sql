ALTER TABLE "assessments" ALTER COLUMN "expires_at" SET DEFAULT now() + interval '90 days';
