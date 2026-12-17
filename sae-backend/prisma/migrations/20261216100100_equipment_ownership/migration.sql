-- CreateTable
CREATE TABLE `equipment_ownerships` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `equipmentId` INTEGER NOT NULL,
    `companyId` INTEGER NOT NULL,
    `startDate` DATETIME(3) NULL,
    `endDate` DATETIME(3) NULL,
    `reason` ENUM('INITIAL', 'PURCHASE', 'TRANSFER', 'INHERITANCE', 'OTHER') NOT NULL,
    `observation` VARCHAR(191) NULL,
    `userId` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `equipment_ownerships_equipmentId_idx`(`equipmentId`),
    INDEX `equipment_ownerships_companyId_idx`(`companyId`),
    INDEX `equipment_ownerships_endDate_idx`(`endDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `equipment_ownerships` ADD CONSTRAINT `equipment_ownerships_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_ownerships` ADD CONSTRAINT `equipment_ownerships_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_ownerships` ADD CONSTRAINT `equipment_ownerships_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill: un período INITIAL abierto por equipo con titular, desde su compra si existe
INSERT INTO `equipment_ownerships` (`equipmentId`, `companyId`, `startDate`, `endDate`, `reason`, `updatedAt`)
SELECT
    e.`id`,
    e.`company_id`,
    (SELECT MIN(t.`transactionDate`) FROM `equipment_transactions` t WHERE t.`equipmentId` = e.`id` AND t.`type` = 'PURCHASE'),
    NULL,
    'INITIAL',
    CURRENT_TIMESTAMP(3)
FROM `equipment` e
WHERE e.`company_id` IS NOT NULL;
