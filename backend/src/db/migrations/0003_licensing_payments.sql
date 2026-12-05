CREATE TABLE IF NOT EXISTS "organizations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "service_id" varchar(64) REFERENCES "services"("id") ON DELETE SET NULL,
  "name" varchar(160) NOT NULL,
  "type" varchar(64) NOT NULL,
  "region" varchar(80) NOT NULL,
  "contact_name" varchar(120) NOT NULL,
  "email" varchar(160) NOT NULL,
  "phone" varchar(40) NOT NULL,
  "status" varchar(24) DEFAULT 'active' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "organizations_status_check" CHECK ("status" IN ('active', 'suspended'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "organizations_email_uidx" ON "organizations" ("email");
CREATE INDEX IF NOT EXISTS "organizations_status_idx" ON "organizations" ("status");

ALTER TABLE "staff_users" ADD COLUMN IF NOT EXISTS "organization_id" uuid REFERENCES "organizations"("id") ON DELETE SET NULL;
ALTER TABLE "staff_users" ADD COLUMN IF NOT EXISTS "must_change_password" boolean DEFAULT false NOT NULL;
CREATE INDEX IF NOT EXISTS "staff_users_org_idx" ON "staff_users" ("organization_id");
ALTER TABLE "staff_users" DROP CONSTRAINT IF EXISTS "staff_users_role_check";
ALTER TABLE "staff_users" ADD CONSTRAINT "staff_users_role_check" CHECK ("role" IN ('nurse', 'shelter_coordinator', 'legal_officer', 'counsellor', 'responder', 'admin', 'org_user'));

ALTER TABLE "audit_log" ADD COLUMN IF NOT EXISTS "details" jsonb;
ALTER TABLE "audit_log" ADD COLUMN IF NOT EXISTS "reason" text;

CREATE TABLE IF NOT EXISTS "plans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" varchar(64) NOT NULL UNIQUE,
  "name" varchar(120) NOT NULL,
  "yearly_price_etb" integer NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "features" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" varchar(64) NOT NULL UNIQUE,
  "name" varchar(120) NOT NULL,
  "description" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "plan_features" (
  "plan_id" uuid NOT NULL REFERENCES "plans"("id") ON DELETE CASCADE,
  "feature_id" uuid NOT NULL REFERENCES "features"("id") ON DELETE CASCADE,
  PRIMARY KEY ("plan_id", "feature_id")
);

CREATE TABLE IF NOT EXISTS "licences" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "plan_id" uuid NOT NULL REFERENCES "plans"("id") ON DELETE RESTRICT,
  "status" varchar(24) DEFAULT 'none' NOT NULL,
  "starts_at" timestamp with time zone,
  "ends_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "licences_status_check" CHECK ("status" IN ('none', 'pending_payment', 'active', 'expired', 'suspended'))
);
CREATE INDEX IF NOT EXISTS "licences_org_idx" ON "licences" ("organization_id");
CREATE INDEX IF NOT EXISTS "licences_status_idx" ON "licences" ("status");

CREATE TABLE IF NOT EXISTS "licence_features" (
  "licence_id" uuid NOT NULL REFERENCES "licences"("id") ON DELETE CASCADE,
  "feature_id" uuid NOT NULL REFERENCES "features"("id") ON DELETE CASCADE,
  "enabled" boolean DEFAULT true NOT NULL,
  "source" varchar(16) DEFAULT 'plan' NOT NULL,
  "reason" text,
  "changed_by" uuid REFERENCES "staff_users"("id") ON DELETE SET NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("licence_id", "feature_id"),
  CONSTRAINT "licence_features_source_check" CHECK ("source" IN ('plan', 'manual'))
);

CREATE TABLE IF NOT EXISTS "bank_accounts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "bank_name" varchar(120) NOT NULL,
  "account_name" varchar(160) NOT NULL,
  "account_number" varchar(64) NOT NULL,
  "branch" varchar(120) NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "payments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "licence_id" uuid REFERENCES "licences"("id") ON DELETE SET NULL,
  "plan_id" uuid NOT NULL REFERENCES "plans"("id") ON DELETE RESTRICT,
  "amount_etb" integer NOT NULL,
  "method" varchar(24) NOT NULL,
  "provider_reference" varchar(120) NOT NULL,
  "status" varchar(32) DEFAULT 'pending' NOT NULL,
  "receipt_path" text,
  "receipt_mime" varchar(64),
  "transaction_number" varchar(120),
  "transfer_date" varchar(32),
  "verified_by" uuid REFERENCES "staff_users"("id") ON DELETE SET NULL,
  "verified_at" timestamp with time zone,
  "rejection_reason" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "payments_method_check" CHECK ("method" IN ('telebirr', 'bank_transfer', 'gateway')),
  CONSTRAINT "payments_status_check" CHECK ("status" IN ('pending', 'pending_verification', 'paid', 'failed', 'rejected', 'refunded'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "payments_provider_ref_uidx" ON "payments" ("provider_reference");
CREATE INDEX IF NOT EXISTS "payments_org_idx" ON "payments" ("organization_id");
CREATE INDEX IF NOT EXISTS "payments_status_idx" ON "payments" ("status");
