ALTER TABLE `cash_movements`
    ADD COLUMN `counterpartyName` VARCHAR(191) NULL,
    ADD COLUMN `counterpartyDocument` VARCHAR(191) NULL,
    ADD COLUMN `counterpartyAddress` VARCHAR(191) NULL;

CREATE TABLE `cash_receipts` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `cashMovementId` INTEGER NOT NULL,
    `receiptNumber` VARCHAR(80) NOT NULL,
    `content` LONGBLOB NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `cash_receipts_cashMovementId_key`(`cashMovementId`),
    UNIQUE INDEX `cash_receipts_receiptNumber_key`(`receiptNumber`),
    PRIMARY KEY (`id`),
    CONSTRAINT `cash_receipts_cashMovementId_fkey` FOREIGN KEY (`cashMovementId`) REFERENCES `cash_movements`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
