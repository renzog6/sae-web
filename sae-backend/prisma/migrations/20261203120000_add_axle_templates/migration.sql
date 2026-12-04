-- AlterTable
ALTER TABLE `equipment` ADD COLUMN `axle_template_id` INTEGER NULL;

-- AlterTable
ALTER TABLE `tire_position_configs` ADD COLUMN `positionNumber` INTEGER NULL;

-- CreateTable
CREATE TABLE `axle_templates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NULL,
    `name` VARCHAR(100) NOT NULL,
    `description` VARCHAR(191) NULL,
    `equipmentTypeId` INTEGER NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `axle_templates_code_key`(`code`),
    INDEX `axle_templates_equipmentTypeId_idx`(`equipmentTypeId`),
    INDEX `axle_templates_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `axle_template_axles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `templateId` INTEGER NOT NULL,
    `order` INTEGER NOT NULL,
    `axleType` ENUM('FRONT', 'DRIVE', 'TRAILER', 'TAG') NOT NULL,
    `wheelCount` INTEGER NOT NULL,
    `description` VARCHAR(191) NULL,

    UNIQUE INDEX `axle_template_axles_templateId_order_key`(`templateId`, `order`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `axle_template_positions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `templateAxleId` INTEGER NOT NULL,
    `positionNumber` INTEGER NOT NULL,
    `positionKey` ENUM('DI', 'DD', 'E1I', 'E1D', 'E2I', 'E2D', 'E3I', 'E3D', 'E4I', 'E4D', 'E1II', 'E1ID', 'E1DI', 'E1DD', 'E2II', 'E2ID', 'E2DI', 'E2DD', 'E3II', 'E3ID', 'E3DI', 'E3DD', 'E4II', 'E4ID', 'E4DI', 'E4DD', 'SPARE', 'UNKNOWN') NOT NULL,
    `side` ENUM('LEFT', 'RIGHT', 'INNER', 'OUTER') NOT NULL,
    `isDual` BOOLEAN NOT NULL DEFAULT false,

    INDEX `axle_template_positions_templateAxleId_idx`(`templateAxleId`),
    UNIQUE INDEX `axle_template_positions_templateAxleId_positionKey_key`(`templateAxleId`, `positionKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `equipment_axle_template_id_idx` ON `equipment`(`axle_template_id`);

-- CreateIndex
CREATE UNIQUE INDEX `tire_position_configs_axleId_positionKey_key` ON `tire_position_configs`(`axleId`, `positionKey`);

-- AddForeignKey
ALTER TABLE `equipment` ADD CONSTRAINT `equipment_axle_template_id_fkey` FOREIGN KEY (`axle_template_id`) REFERENCES `axle_templates`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `axle_templates` ADD CONSTRAINT `axle_templates_equipmentTypeId_fkey` FOREIGN KEY (`equipmentTypeId`) REFERENCES `equipment_types`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `axle_template_axles` ADD CONSTRAINT `axle_template_axles_templateId_fkey` FOREIGN KEY (`templateId`) REFERENCES `axle_templates`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `axle_template_positions` ADD CONSTRAINT `axle_template_positions_templateAxleId_fkey` FOREIGN KEY (`templateAxleId`) REFERENCES `axle_template_axles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;


-- Backfill: numeración visible 1..N por equipo, de adelante hacia atrás y de
-- izquierda a derecha (Izq Ext, Izq Int | chasis | Der Int, Der Ext).
UPDATE `tire_position_configs` p
JOIN (
    SELECT
        tp.`id`,
        ROW_NUMBER() OVER (
            PARTITION BY a.`equipmentId`
            ORDER BY
                a.`order`,
                a.`id`,
                CASE
                    WHEN tp.`side` IN ('LEFT', 'OUTER') AND tp.`isDual` = 0 THEN 1
                    WHEN tp.`side` = 'LEFT' AND tp.`positionKey` LIKE '%ID' THEN 1
                    WHEN tp.`side` = 'LEFT' THEN 2
                    WHEN tp.`side` = 'RIGHT' AND tp.`isDual` = 1 AND tp.`positionKey` LIKE '%DI' THEN 3
                    ELSE 4
                END,
                tp.`id`
        ) AS `rn`
    FROM `tire_position_configs` tp
    JOIN `equipment_axles` a ON a.`id` = tp.`axleId`
) ranked ON ranked.`id` = p.`id`
SET p.`positionNumber` = ranked.`rn`;
