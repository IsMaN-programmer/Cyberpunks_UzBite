-- CreateTable
CREATE TABLE "CourierProfile" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "city" TEXT,
    "transport" TEXT,
    "review" TEXT NOT NULL DEFAULT 'SETUP',
    "correction" TEXT,
    "photo" TEXT,
    "shiftAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "finishShift" BOOLEAN NOT NULL DEFAULT false,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "observedAt" TIMESTAMP(3),
    "accuracy" DOUBLE PRECISION,
    "available" INTEGER NOT NULL DEFAULT 0,
    "held" INTEGER NOT NULL DEFAULT 0,
    "pending" INTEGER NOT NULL DEFAULT 0,
    "destination" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CourierProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierEvidence" (
    "id" TEXT NOT NULL,
    "encrypted" BYTEA NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CourierEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourierChallenge" (
    "hash" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourierChallenge_pkey" PRIMARY KEY ("hash")
);

-- CreateTable
CREATE TABLE "CourierInvite" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "closed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CourierInvite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryTariff" (
    "branchId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "baseUzs" INTEGER NOT NULL,
    "perKmUzs" INTEGER NOT NULL,
    "city" TEXT NOT NULL DEFAULT 'tashkent',

    CONSTRAINT "DeliveryTariff_pkey" PRIMARY KEY ("branchId")
);

-- CreateTable
CREATE TABLE "Dispatch" (
    "orderId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "routeM" INTEGER NOT NULL,
    "tariffVersion" INTEGER NOT NULL,
    "baseUzs" INTEGER NOT NULL,
    "perKmUzs" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "stage" TEXT NOT NULL DEFAULT 'UNASSIGNED',
    "audience" TEXT,
    "targetCourierId" TEXT,
    "assignmentId" TEXT,
    "courierId" TEXT,
    "searchStartedAt" TIMESTAMP(3),
    "offerExpiresAt" TIMESTAMP(3),
    "holdStatus" TEXT NOT NULL DEFAULT 'NONE',
    "secretSalt" TEXT,
    "expiresAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "collectedAt" TIMESTAMP(3),
    "lastReason" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dispatch_pkey" PRIMARY KEY ("orderId")
);

-- CreateTable
CREATE TABLE "DeliveryOffer" (
    "orderId" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',

    CONSTRAINT "DeliveryOffer_pkey" PRIMARY KEY ("orderId","courierId","round")
);

-- CreateTable
CREATE TABLE "DeliveryIssue" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "assignmentId" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "outcome" TEXT,
    "decision" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryIssue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryEvent" (
    "id" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "branchId" TEXT,
    "courierId" TEXT,
    "orderId" TEXT,
    "assignmentId" TEXT,
    "version" INTEGER,
    "kind" TEXT NOT NULL,
    "reason" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DeliveryCommand" (
    "actor" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeliveryCommand_pkey" PRIMARY KEY ("actor","operation","key")
);

-- CreateTable
CREATE TABLE "CourierLedger" (
    "reference" TEXT NOT NULL,
    "courierId" TEXT NOT NULL,
    "orderId" TEXT,
    "assignmentId" TEXT,
    "kind" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CourierLedger_pkey" PRIMARY KEY ("reference")
);

-- CreateIndex
CREATE INDEX "CourierProfile_branchId_review_shiftAt_idx" ON "CourierProfile"("branchId", "review", "shiftAt");

-- CreateIndex
CREATE UNIQUE INDEX "CourierInvite_hash_key" ON "CourierInvite"("hash");

-- CreateIndex
CREATE UNIQUE INDEX "Dispatch_assignmentId_key" ON "Dispatch"("assignmentId");

-- CreateIndex
CREATE INDEX "Dispatch_branchId_stage_idx" ON "Dispatch"("branchId", "stage");

-- CreateIndex
CREATE INDEX "DeliveryOffer_courierId_status_idx" ON "DeliveryOffer"("courierId", "status");

-- CreateIndex
CREATE INDEX "DeliveryEvent_branchId_createdAt_idx" ON "DeliveryEvent"("branchId", "createdAt");

-- CreateIndex
CREATE INDEX "DeliveryEvent_courierId_createdAt_idx" ON "DeliveryEvent"("courierId", "createdAt");

-- CreateIndex
CREATE INDEX "CourierLedger_courierId_createdAt_idx" ON "CourierLedger"("courierId", "createdAt");

-- CreateIndex
CREATE INDEX "CourierLedger_orderId_idx" ON "CourierLedger"("orderId");

-- AddForeignKey
ALTER TABLE "Dispatch" ADD CONSTRAINT "Dispatch_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryOffer" ADD CONSTRAINT "DeliveryOffer_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Dispatch"("orderId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DeliveryIssue" ADD CONSTRAINT "DeliveryIssue_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Dispatch"("orderId") ON DELETE RESTRICT ON UPDATE CASCADE;


CREATE UNIQUE INDEX "one_active_trip" ON "Dispatch" ("courierId") WHERE "stage" IN ('TO_RESTAURANT','AT_RESTAURANT','TO_CUSTOMER','AT_CUSTOMER','RETURNING');
CREATE UNIQUE INDEX "one_open_issue" ON "DeliveryIssue" ("orderId") WHERE "outcome" IS NULL;
ALTER TABLE "CourierProfile" ADD CONSTRAINT "balances_nonnegative" CHECK (available >= 0 AND held >= 0 AND pending >= 0),
 ADD FOREIGN KEY ("id") REFERENCES "User"("id"),
 ADD FOREIGN KEY ("branchId") REFERENCES "Restaurant"("id");
ALTER TABLE "CourierLedger" ADD CONSTRAINT "positive_amount" CHECK ("amount" >= 0),
 ADD FOREIGN KEY ("courierId") REFERENCES "CourierProfile"("id");
ALTER TABLE "Dispatch" ADD FOREIGN KEY ("courierId") REFERENCES "CourierProfile"("id");

-- Independent of the existing kitchen trigger. No secrets or coordinates in NOTIFY.
CREATE FUNCTION delivery_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE buyer text;
BEGIN
 SELECT "userId" INTO buyer FROM "Order" WHERE id=NEW."orderId";
 PERFORM pg_notify('uzbite_order_changes', json_build_object(
 'orderId',NEW."orderId",'restaurantId',NEW."branchId",'userId',buyer,
 'kind','delivery','version',NEW.version,'demo',false)::text);
 RETURN NEW;
END $$;
CREATE TRIGGER delivery_change AFTER INSERT OR UPDATE OF version ON "Dispatch" FOR EACH ROW EXECUTE FUNCTION delivery_changed();
