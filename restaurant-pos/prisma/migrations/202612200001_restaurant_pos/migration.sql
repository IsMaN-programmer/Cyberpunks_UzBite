-- CreateTable
CREATE TABLE "PosRegister" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "service" INTEGER NOT NULL DEFAULT 12,
    "options" JSONB NOT NULL DEFAULT '{}',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PosRegister_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosStaff" (
    "id" TEXT NOT NULL,
    "store" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "role" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PosStaff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosShift" (
    "id" SERIAL NOT NULL,
    "store" TEXT NOT NULL,
    "openedBy" TEXT NOT NULL,
    "closedBy" TEXT,
    "opened" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed" TIMESTAMP(3),
    "opening" INTEGER NOT NULL,
    "closing" INTEGER,

    CONSTRAINT "PosShift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosTable" (
    "id" TEXT NOT NULL,
    "store" TEXT NOT NULL,
    "floor" TEXT NOT NULL,
    "hall" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "seats" INTEGER NOT NULL,
    "booking" JSONB,

    CONSTRAINT "PosTable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosTicket" (
    "id" SERIAL NOT NULL,
    "store" TEXT NOT NULL,
    "tableId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "shiftId" INTEGER NOT NULL,
    "owner" TEXT NOT NULL,
    "guests" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "items" JSONB NOT NULL,
    "service" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "payments" JSONB,
    "refund" INTEGER NOT NULL DEFAULT 0,
    "reason" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "opened" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PosTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosProduct" (
    "id" TEXT NOT NULL,
    "store" TEXT NOT NULL,
    "mxik" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "vat" INTEGER NOT NULL,
    "stock" INTEGER,
    "barcode" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recipe" JSONB NOT NULL,
    "marked" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "PosProduct_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosContact" (
    "id" TEXT NOT NULL,
    "store" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "tags" TEXT NOT NULL,
    "notes" TEXT NOT NULL,
    "reminder" TIMESTAMP(3),

    CONSTRAINT "PosContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosCourier" (
    "id" TEXT NOT NULL,
    "store" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "transport" TEXT NOT NULL,
    "invite" TEXT,
    "expires" TIMESTAMP(3),
    "password" TEXT,
    "available" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PosCourier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosDispatch" (
    "id" TEXT NOT NULL,
    "store" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "courier" TEXT,
    "state" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PosDispatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosSale" (
    "id" TEXT NOT NULL,
    "store" TEXT NOT NULL,
    "shiftId" INTEGER NOT NULL,
    "cashier" TEXT NOT NULL,

    CONSTRAINT "PosSale_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PosStaff_store_active_idx" ON "PosStaff"("store", "active");

-- CreateIndex
CREATE INDEX "PosShift_store_opened_idx" ON "PosShift"("store", "opened");

-- CreateIndex
CREATE UNIQUE INDEX "PosTable_store_floor_hall_number_key" ON "PosTable"("store", "floor", "hall", "number");

-- CreateIndex
CREATE INDEX "PosTicket_store_closed_idx" ON "PosTicket"("store", "closed");

-- CreateIndex
CREATE INDEX "PosProduct_store_idx" ON "PosProduct"("store");

-- CreateIndex
CREATE UNIQUE INDEX "PosContact_store_phone_key" ON "PosContact"("store", "phone");

-- CreateIndex
CREATE UNIQUE INDEX "PosCourier_phone_key" ON "PosCourier"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "PosCourier_invite_key" ON "PosCourier"("invite");

-- CreateIndex
CREATE INDEX "PosCourier_store_idx" ON "PosCourier"("store");

-- CreateIndex
CREATE INDEX "PosDispatch_store_state_idx" ON "PosDispatch"("store", "state");

-- CreateIndex
CREATE INDEX "PosSale_store_shiftId_idx" ON "PosSale"("store", "shiftId");
CREATE UNIQUE INDEX "PosShift_active" ON "PosShift" ("store") WHERE "closed" IS NULL;
CREATE UNIQUE INDEX "PosTicket_active" ON "PosTicket" ("tableId") WHERE "closed" IS NULL;
CREATE UNIQUE INDEX "PosDispatch_active" ON "PosDispatch" ("courier") WHERE "state" IN ('ASSIGNED','IN_TRANSIT');
