CREATE TABLE "passport_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"passport_id" uuid NOT NULL,
	"sender" varchar(16) NOT NULL,
	"service_id" varchar(64) NOT NULL,
	"ciphertext" text NOT NULL,
	"iv" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "passport_messages_sender_check" CHECK ("passport_messages"."sender" IN ('survivor', 'organization'))
);
--> statement-breakpoint
ALTER TABLE "passport_messages" ADD CONSTRAINT "passport_messages_passport_id_passports_id_fk" FOREIGN KEY ("passport_id") REFERENCES "public"."passports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passport_messages" ADD CONSTRAINT "passport_messages_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "passport_messages_passport_idx" ON "passport_messages" USING btree ("passport_id");--> statement-breakpoint
CREATE INDEX "passport_messages_created_at_idx" ON "passport_messages" USING btree ("created_at");