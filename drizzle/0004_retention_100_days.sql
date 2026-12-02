-- T-2: saved-assessment retention is 100 days (agreed in T-19, replacing the 90-day proposal).
ALTER TABLE "assessments" ALTER COLUMN "expires_at" SET DEFAULT now() + interval '100 days';
