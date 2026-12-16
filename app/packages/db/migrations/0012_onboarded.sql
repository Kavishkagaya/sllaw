ALTER TABLE "users" ADD COLUMN "onboarded_at" timestamp with time zone;--> statement-breakpoint
-- a lawyer who already has a case has seen what Hulft does: no welcome tour for them (proper-website)
UPDATE "users" SET "onboarded_at" = now() WHERE EXISTS (SELECT 1 FROM "cases" WHERE "cases"."created_by" = "users"."id");
