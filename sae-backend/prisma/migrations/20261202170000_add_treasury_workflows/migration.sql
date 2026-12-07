-- AlterTable
ALTER TABLE `cash_boxes` ADD COLUMN `custodianEmployeeId` INTEGER NULL;

-- AlterTable
ALTER TABLE `cash_movements` ADD COLUMN `cashTransferId` INTEGER NULL,
    ADD COLUMN `expenseCategoryCode` VARCHAR(50) NULL,
    ADD COLUMN `purpose` ENUM('EXPENSE', 'EMPLOYEE_ADVANCE', 'SALARY', 'OTHER') NULL,
    ADD COLUMN `receiptNumber` VARCHAR(80) NULL;

-- AlterTable
ALTER TABLE `cash_rendition_items` ADD COLUMN `expenseCategoryCode` VARCHAR(50) NULL;

-- AlterTable
ALTER TABLE `cash_renditions` ADD COLUMN `employeeId` INTEGER NULL;

-- AlterTable
ALTER TABLE `payment_orders` ADD COLUMN `payeeCompanyId` INTEGER NULL,
    ADD COLUMN `payeeEmployeeId` INTEGER NULL,
    ADD COLUMN `purpose` ENUM('EXPENSE', 'EMPLOYEE_ADVANCE', 'SALARY', 'OTHER') NULL;

-- CreateTable
CREATE TABLE `cash_expense_categories` (
    `code` VARCHAR(50) NOT NULL,
    `name` VARCHAR(100) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `requiresReceipt` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`code`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_transfers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `number` VARCHAR(50) NOT NULL,
    `sourceCashBoxId` INTEGER NOT NULL,
    `destinationCashBoxId` INTEGER NOT NULL,
    `amount` DECIMAL(15, 2) NOT NULL,
    `description` VARCHAR(191) NULL,
    `createdById` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `cash_transfers_number_key`(`number`),
    INDEX `cash_transfers_sourceCashBoxId_idx`(`sourceCashBoxId`),
    INDEX `cash_transfers_destinationCashBoxId_idx`(`destinationCashBoxId`),
    INDEX `cash_transfers_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cash_documents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `kind` ENUM('CASH_RECEIPT', 'PAYMENT_RECEIPT', 'INVOICE', 'OTHER') NOT NULL,
    `originalName` VARCHAR(255) NOT NULL,
    `storagePath` VARCHAR(500) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `sha256` CHAR(64) NULL,
    `cashMovementId` INTEGER NULL,
    `cashRenditionItemId` INTEGER NULL,
    `uploadedById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `deletedAt` DATETIME(3) NULL,

    INDEX `cash_documents_cashMovementId_idx`(`cashMovementId`),
    INDEX `cash_documents_cashRenditionItemId_idx`(`cashRenditionItemId`),
    INDEX `cash_documents_uploadedById_idx`(`uploadedById`),
    INDEX `cash_documents_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `cash_boxes_custodianEmployeeId_idx` ON `cash_boxes`(`custodianEmployeeId`);

-- CreateIndex
CREATE UNIQUE INDEX `cash_movements_receiptNumber_key` ON `cash_movements`(`receiptNumber`);

-- CreateIndex
CREATE INDEX `cash_movements_expenseCategoryCode_idx` ON `cash_movements`(`expenseCategoryCode`);

-- CreateIndex
CREATE INDEX `cash_movements_cashTransferId_idx` ON `cash_movements`(`cashTransferId`);

-- CreateIndex
CREATE INDEX `cash_rendition_items_expenseCategoryCode_idx` ON `cash_rendition_items`(`expenseCategoryCode`);

-- CreateIndex
CREATE INDEX `cash_renditions_employeeId_idx` ON `cash_renditions`(`employeeId`);

-- CreateIndex
CREATE INDEX `payment_orders_payeeCompanyId_idx` ON `payment_orders`(`payeeCompanyId`);

-- CreateIndex
CREATE INDEX `payment_orders_payeeEmployeeId_idx` ON `payment_orders`(`payeeEmployeeId`);

-- AddForeignKey
ALTER TABLE `cash_boxes` ADD CONSTRAINT `cash_boxes_custodianEmployeeId_fkey` FOREIGN KEY (`custodianEmployeeId`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_movements` ADD CONSTRAINT `cash_movements_expenseCategoryCode_fkey` FOREIGN KEY (`expenseCategoryCode`) REFERENCES `cash_expense_categories`(`code`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_movements` ADD CONSTRAINT `cash_movements_cashTransferId_fkey` FOREIGN KEY (`cashTransferId`) REFERENCES `cash_transfers`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_renditions` ADD CONSTRAINT `cash_renditions_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_rendition_items` ADD CONSTRAINT `cash_rendition_items_expenseCategoryCode_fkey` FOREIGN KEY (`expenseCategoryCode`) REFERENCES `cash_expense_categories`(`code`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_payeeCompanyId_fkey` FOREIGN KEY (`payeeCompanyId`) REFERENCES `companies`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_payeeEmployeeId_fkey` FOREIGN KEY (`payeeEmployeeId`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_transfers` ADD CONSTRAINT `cash_transfers_sourceCashBoxId_fkey` FOREIGN KEY (`sourceCashBoxId`) REFERENCES `cash_boxes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_transfers` ADD CONSTRAINT `cash_transfers_destinationCashBoxId_fkey` FOREIGN KEY (`destinationCashBoxId`) REFERENCES `cash_boxes`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_transfers` ADD CONSTRAINT `cash_transfers_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_documents` ADD CONSTRAINT `cash_documents_cashMovementId_fkey` FOREIGN KEY (`cashMovementId`) REFERENCES `cash_movements`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_documents` ADD CONSTRAINT `cash_documents_cashRenditionItemId_fkey` FOREIGN KEY (`cashRenditionItemId`) REFERENCES `cash_rendition_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_documents` ADD CONSTRAINT `cash_documents_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Validate document ownership and distinct transfer boxes in the service layer:
-- MySQL cannot use columns with foreign-key referential actions in CHECK clauses.
ALTER TABLE `cash_documents`
    ADD CONSTRAINT `cash_documents_positive_size_chk`
    CHECK (`sizeBytes` > 0);

ALTER TABLE `cash_transfers`
    ADD CONSTRAINT `cash_transfers_positive_amount_chk`
    CHECK (`amount` > 0);

INSERT IGNORE INTO `cash_expense_categories`
    (`code`, `name`, `isActive`, `requiresReceipt`)
VALUES
    ('FUEL', 'Combustible', true, true),
    ('TRAVEL', 'Viáticos', true, true),
    ('MAINTENANCE', 'Mantenimiento', true, true),
    ('SUPPLIES', 'Insumos', true, true),
    ('OTHER', 'Otros', true, true);
