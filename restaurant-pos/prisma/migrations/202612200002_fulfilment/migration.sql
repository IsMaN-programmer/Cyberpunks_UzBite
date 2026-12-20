ALTER TABLE "Restaurant"
  ADD COLUMN "allowsPickup" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "allowsDelivery" BOOLEAN NOT NULL DEFAULT true;
