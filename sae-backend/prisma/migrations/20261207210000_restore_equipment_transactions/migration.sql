-- La tabla está en 0_init, pero la base de desarrollo se marcó como aplicada
-- (baseline) sin tenerla. IF NOT EXISTS la crea sólo donde falta.
CREATE TABLE IF NOT EXISTS `equipment_transactions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `type` ENUM('PURCHASE', 'SALE') NOT NULL,
    `transactionDate` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `amount` DECIMAL(15, 2) NOT NULL,
    `currency` ENUM('ARS', 'USD', 'EUR') NOT NULL DEFAULT 'ARS',
    `exchangeRate` DECIMAL(15, 6) NULL,
    `amountARS` DECIMAL(15, 2) NULL,
    `observation` VARCHAR(191) NULL,
    `equipmentId` INTEGER NOT NULL,
    `companyId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `equipment_transactions_equipmentId_idx`(`equipmentId`),
    INDEX `equipment_transactions_companyId_idx`(`companyId`),
    INDEX `equipment_transactions_type_idx`(`type`),
    INDEX `equipment_transactions_transactionDate_idx`(`transactionDate`),
    PRIMARY KEY (`id`),
    CONSTRAINT `equipment_transactions_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `equipment_transactions_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
