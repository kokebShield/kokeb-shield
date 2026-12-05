CREATE TABLE "alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" varchar(24) NOT NULL,
	"region_coarse" varchar(64) NOT NULL,
	"status" varchar(24) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alerts_kind_check" CHECK ("alerts"."kind" IN ('duress', 'sos', 'checkin')),
	CONSTRAINT "alerts_status_check" CHECK ("alerts"."status" IN ('open', 'acknowledged', 'resolved'))
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_staff_id" uuid,
	"action" varchar(80) NOT NULL,
	"object_type" varchar(64) NOT NULL,
	"object_id" varchar(64) NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "passport_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"passport_id" uuid NOT NULL,
	"service_id" varchar(64),
	"event" varchar(32) NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "passport_events_event_check" CHECK ("passport_events"."event" IN ('issued', 'status_checked', 'redeemed', 'status_updated', 'referred', 'revoked', 'expired'))
);
--> statement-breakpoint
CREATE TABLE "passports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(6) NOT NULL,
	"ciphertext" text,
	"iv" varchar(32),
	"scopes" jsonb NOT NULL,
	"routing" varchar(64) NOT NULL,
	"status" varchar(24) NOT NULL,
	"code_word_hash" text,
	"revoke_token_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "passports_status_check" CHECK ("passports"."status" IN ('issued', 'redeemed', 'accepted', 'referred', 'closed', 'expired', 'revoked')),
	CONSTRAINT "passports_code_len_check" CHECK (char_length("passports"."code") = 6),
	CONSTRAINT "passports_expiry_after_create_check" CHECK ("passports"."expires_at" > "passports"."created_at")
);
--> statement-breakpoint
CREATE TABLE "referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"passport_id" uuid NOT NULL,
	"from_service_id" varchar(64) NOT NULL,
	"to_service_id" varchar(64) NOT NULL,
	"status" varchar(24) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "referrals_status_check" CHECK ("referrals"."status" IN ('pending', 'accepted', 'declined', 'completed')),
	CONSTRAINT "referrals_diff_service_check" CHECK ("referrals"."from_service_id" <> "referrals"."to_service_id")
);
--> statement-breakpoint
CREATE TABLE "services" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"type" varchar(40) NOT NULL,
	"names" jsonb NOT NULL,
	"region" varchar(80) NOT NULL,
	"zone" varchar(80) NOT NULL,
	"woreda" varchar(80) NOT NULL,
	"landmark" varchar(160) NOT NULL,
	"phone_public" varchar(40) NOT NULL,
	"hours" varchar(120) NOT NULL,
	"languages" jsonb NOT NULL,
	"female_staff" boolean DEFAULT false NOT NULL,
	"accessibility" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"capacity_status" varchar(24) NOT NULL,
	"source" varchar(120) NOT NULL,
	"verified_by" varchar(120),
	"verified_at" timestamp with time zone,
	"synthetic" boolean DEFAULT true NOT NULL,
	"content_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "services_type_check" CHECK ("services"."type" IN ('one_stop_centre', 'health_facility', 'shelter', 'specialised_police_unit', 'free_legal_aid', 'psychosocial', 'hotline', 'livelihood')),
	CONSTRAINT "services_capacity_check" CHECK ("services"."capacity_status" IN ('available', 'limited', 'full', 'paused'))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"staff_id" uuid NOT NULL,
	"mfa_verified" boolean DEFAULT false NOT NULL,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "staff_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"service_id" varchar(64) NOT NULL,
	"role" varchar(32) NOT NULL,
	"email" varchar(160) NOT NULL,
	"password_hash" text NOT NULL,
	"totp_secret_enc" text NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "staff_users_role_check" CHECK ("staff_users"."role" IN ('nurse', 'shelter_coordinator', 'legal_officer', 'counsellor', 'responder', 'admin')),
	CONSTRAINT "staff_users_failed_attempts_check" CHECK ("staff_users"."failed_attempts" >= 0)
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_actor_staff_id_staff_users_id_fk" FOREIGN KEY ("actor_staff_id") REFERENCES "public"."staff_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passport_events" ADD CONSTRAINT "passport_events_passport_id_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."passports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passport_events" ADD CONSTRAINT "passport_events_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passports" ADD CONSTRAINT "passports_routing_services_id_fk" FOREIGN KEY ("routing") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_passport_id_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."passports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_from_service_id_services_id_fk" FOREIGN KEY ("from_service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "referrals" ADD CONSTRAINT "referrals_to_service_id_services_id_fk" FOREIGN KEY ("to_service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_staff_id_staff_users_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "staff_users" ADD CONSTRAINT "staff_users_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alerts_created_at_idx" ON "alerts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "audit_log_at_idx" ON "audit_log" USING btree ("at");--> statement-breakpoint
CREATE INDEX "audit_log_actor_idx" ON "audit_log" USING btree ("actor_staff_id");--> statement-breakpoint
CREATE INDEX "passport_events_passport_idx" ON "passport_events" USING btree ("passport_id");--> statement-breakpoint
CREATE INDEX "passport_events_at_idx" ON "passport_events" USING btree ("at");--> statement-breakpoint
CREATE UNIQUE INDEX "passports_code_uidx" ON "passports" USING btree ("code");--> statement-breakpoint
CREATE INDEX "passports_expires_at_idx" ON "passports" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "passports_status_idx" ON "passports" USING btree ("status");--> statement-breakpoint
CREATE INDEX "passports_routing_idx" ON "passports" USING btree ("routing");--> statement-breakpoint
CREATE INDEX "referrals_passport_idx" ON "referrals" USING btree ("passport_id");--> statement-breakpoint
CREATE INDEX "referrals_to_service_idx" ON "referrals" USING btree ("to_service_id");--> statement-breakpoint
CREATE INDEX "services_type_idx" ON "services" USING btree ("type");--> statement-breakpoint
CREATE INDEX "services_region_idx" ON "services" USING btree ("region");--> statement-breakpoint
CREATE INDEX "services_capacity_idx" ON "services" USING btree ("capacity_status");--> statement-breakpoint
CREATE INDEX "sessions_staff_id_idx" ON "sessions" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_idx" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "staff_users_email_uidx" ON "staff_users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "staff_users_service_idx" ON "staff_users" USING btree ("service_id");