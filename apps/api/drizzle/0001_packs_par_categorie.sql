CREATE TYPE "public"."pack_category" AS ENUM('chambre', 'studio', 'appartement');--> statement-breakpoint
ALTER TYPE "public"."payment_purpose" ADD VALUE 'pack_gift';--> statement-breakpoint
CREATE TABLE "pack_gifts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"buyer_id" uuid NOT NULL,
	"category" "pack_category" NOT NULL,
	"tier" "pack_tier" NOT NULL,
	"country_code" char(2) NOT NULL,
	"price" integer NOT NULL,
	"payment_id" uuid NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"redeemed_by_id" uuid,
	"redeemed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pack_gifts_code_unique" UNIQUE("code"),
	CONSTRAINT "pack_gifts_paymentId_unique" UNIQUE("payment_id")
);
--> statement-breakpoint
ALTER TABLE "countries" ALTER COLUMN "success_fee_bps" SET DEFAULT 0;--> statement-breakpoint
-- Les packs achetés avant les catégories sont rangés avec les appartements.
ALTER TABLE "packs" ADD COLUMN "category" "pack_category" DEFAULT 'appartement' NOT NULL;--> statement-breakpoint
ALTER TABLE "packs" ALTER COLUMN "category" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "packs" ADD COLUMN "gift_id" uuid;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "pack_category" "pack_category";--> statement-breakpoint
ALTER TABLE "pack_gifts" ADD CONSTRAINT "pack_gifts_buyer_id_users_id_fk" FOREIGN KEY ("buyer_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_gifts" ADD CONSTRAINT "pack_gifts_payment_id_payments_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."payments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pack_gifts" ADD CONSTRAINT "pack_gifts_redeemed_by_id_users_id_fk" FOREIGN KEY ("redeemed_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pack_gifts_buyer_id_created_at_index" ON "pack_gifts" USING btree ("buyer_id","created_at");--> statement-breakpoint
ALTER TABLE "packs" ADD CONSTRAINT "packs_gift_id_pack_gifts_id_fk" FOREIGN KEY ("gift_id") REFERENCES "public"."pack_gifts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Prix par catégorie et suppression des frais de réussite : le chercheur paie seulement son pack.
UPDATE "countries" SET "pack_prices" = '{"chambre":{"essentiel":2000,"confort":3500,"premium":6000},"studio":{"essentiel":4000,"confort":7500,"premium":12500},"appartement":{"essentiel":7500,"confort":15000,"premium":30000}}'::jsonb WHERE NOT ("pack_prices" ? 'chambre');--> statement-breakpoint
UPDATE "countries" SET "success_fee_bps" = 0;
