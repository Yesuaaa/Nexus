-- CreateEnum
CREATE TYPE "VendorBillState" AS ENUM ('DRAFT', 'OPEN', 'VOIDED');

-- CreateTable
CREATE TABLE "BillingVendor" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(300) NOT NULL,
    "normalizedKey" VARCHAR(300) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingVendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorBill" (
    "id" TEXT NOT NULL,
    "reference" VARCHAR(40) NOT NULL,
    "vendorId" TEXT NOT NULL,
    "vendorName" VARCHAR(300) NOT NULL,
    "invoiceReference" VARCHAR(300) NOT NULL,
    "invoiceKey" VARCHAR(300) NOT NULL,
    "description" VARCHAR(1000) NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
    "billDate" DATE NOT NULL,
    "dueDate" DATE,
    "projectId" TEXT,
    "state" "VendorBillState" NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VendorBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorBillDocument" (
    "billId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "data" BYTEA NOT NULL,

    CONSTRAINT "VendorBillDocument_pkey" PRIMARY KEY ("billId")
);

-- CreateTable
CREATE TABLE "VendorBillPayment" (
    "id" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "paidOn" DATE NOT NULL,
    "method" VARCHAR(100) NOT NULL,
    "reference" VARCHAR(300) NOT NULL,
    "actorId" TEXT NOT NULL,
    "key" UUID NOT NULL,
    "payloadHash" VARCHAR(64) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorBillPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorBillPaymentReversal" (
    "paymentId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VendorBillPaymentReversal_pkey" PRIMARY KEY ("paymentId")
);

-- CreateIndex
CREATE UNIQUE INDEX "BillingVendor_normalizedKey_key" ON "BillingVendor"("normalizedKey");

-- CreateIndex
CREATE UNIQUE INDEX "VendorBill_reference_key" ON "VendorBill"("reference");

-- CreateIndex
CREATE INDEX "VendorBill_state_dueDate_id_idx" ON "VendorBill"("state", "dueDate", "id");

-- CreateIndex
CREATE UNIQUE INDEX "VendorBill_vendorId_invoiceKey_key" ON "VendorBill"("vendorId", "invoiceKey");

-- CreateIndex
CREATE UNIQUE INDEX "VendorBillPayment_expenseId_key" ON "VendorBillPayment"("expenseId");

-- CreateIndex
CREATE INDEX "VendorBillPayment_billId_paidOn_idx" ON "VendorBillPayment"("billId", "paidOn");

-- CreateIndex
CREATE UNIQUE INDEX "VendorBillPayment_actorId_key_key" ON "VendorBillPayment"("actorId", "key");

-- AddForeignKey
ALTER TABLE "BillingVendor" ADD CONSTRAINT "BillingVendor_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBill" ADD CONSTRAINT "VendorBill_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "BillingVendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBill" ADD CONSTRAINT "VendorBill_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBill" ADD CONSTRAINT "VendorBill_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBillDocument" ADD CONSTRAINT "VendorBillDocument_billId_fkey" FOREIGN KEY ("billId") REFERENCES "VendorBill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBillPayment" ADD CONSTRAINT "VendorBillPayment_billId_fkey" FOREIGN KEY ("billId") REFERENCES "VendorBill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBillPayment" ADD CONSTRAINT "VendorBillPayment_expenseId_fkey" FOREIGN KEY ("expenseId") REFERENCES "Expense"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBillPayment" ADD CONSTRAINT "VendorBillPayment_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBillPaymentReversal" ADD CONSTRAINT "VendorBillPaymentReversal_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "VendorBillPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorBillPaymentReversal" ADD CONSTRAINT "VendorBillPaymentReversal_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BillingVendor" ADD CONSTRAINT "BillingVendor_normalized_name_check"
  CHECK ("normalizedKey" <> '' AND "normalizedKey" = lower(btrim(regexp_replace("name", '[[:space:]]+', ' ', 'g'))));
ALTER TABLE "VendorBill" ADD CONSTRAINT "VendorBill_invoice_key_check"
  CHECK ("invoiceKey" <> '' AND "invoiceKey" = lower(btrim(regexp_replace("invoiceReference", '[[:space:]]+', ' ', 'g'))));
ALTER TABLE "VendorBill" ADD CONSTRAINT "VendorBill_financial_values_check"
  CHECK ("amount" > 0 AND "currency" = 'PHP' AND "version" >= 0 AND ("dueDate" IS NULL OR "dueDate" >= "billDate"));
ALTER TABLE "VendorBillPayment" ADD CONSTRAINT "VendorBillPayment_amount_check" CHECK ("amount" > 0);
