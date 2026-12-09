-- CreateTable
CREATE TABLE "InvoiceCollectionSchedule" (
    "invoiceId" TEXT NOT NULL,
    "expectedCollectionDate" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "InvoiceCollectionSchedule_version_check" CHECK ("version" > 0),
    CONSTRAINT "InvoiceCollectionSchedule_pkey" PRIMARY KEY ("invoiceId")
);

-- AddForeignKey
ALTER TABLE "InvoiceCollectionSchedule" ADD CONSTRAINT "InvoiceCollectionSchedule_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InvoiceCollectionSchedule" ADD CONSTRAINT "InvoiceCollectionSchedule_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
