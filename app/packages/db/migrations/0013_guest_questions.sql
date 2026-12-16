CREATE TABLE "guest_asks" (
	"ip_hash" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "guest_asks_ip_hash_at_index" ON "guest_asks" USING btree ("ip_hash","at");--> statement-breakpoint
-- the shared Guest account every visitor's answer is metered to, on the Guest plan: 1 USD a month for all guests
-- together (guest-questions); its limit is edited like Free's, in plan_limits
INSERT INTO "users" ("clerk_id", "name") VALUES ('guest', 'Guests (public site)') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "workspaces" ("clerk_id", "name") VALUES ('guest', 'Guests (public site)') ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "workspace_users" ("workspace_id", "user_id", "role")
SELECT w.id, u.id, 'member' FROM "workspaces" w, "users" u WHERE w.clerk_id = 'guest' AND u.clerk_id = 'guest'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "plans" ("key", "name", "is_default") VALUES ('guest', 'Guest', false) ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "plan_limits" ("plan_id", "metric", "max") SELECT id, 'spend_month', 1 FROM "plans" WHERE key = 'guest'
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "user_plans" ("user_id", "plan_id", "note")
SELECT u.id, p.id, 'Every guest question (guest-questions)' FROM "users" u, "plans" p
WHERE u.clerk_id = 'guest' AND p.key = 'guest';
