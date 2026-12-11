-- AlterTable
ALTER TABLE `equipment` ADD COLUMN `version_id` INTEGER NULL;

-- AlterTable
ALTER TABLE `equipment_models` MODIFY `name` VARCHAR(60) NOT NULL;

-- CreateTable
CREATE TABLE `equipment_versions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `model_id` INTEGER NOT NULL,
    `code` VARCHAR(50) NULL,
    `name` VARCHAR(60) NOT NULL,
    `description` VARCHAR(191) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `deletedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `equipment_versions_code_key`(`code`),
    INDEX `equipment_versions_model_id_idx`(`model_id`),
    INDEX `equipment_versions_deletedAt_idx`(`deletedAt`),
    UNIQUE INDEX `equipment_versions_model_id_name_key`(`model_id`, `name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `equipment_version_id_idx` ON `equipment`(`version_id`);

-- AddForeignKey
ALTER TABLE `equipment` ADD CONSTRAINT `equipment_version_id_fkey` FOREIGN KEY (`version_id`) REFERENCES `equipment_versions`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `equipment_versions` ADD CONSTRAINT `equipment_versions_model_id_fkey` FOREIGN KEY (`model_id`) REFERENCES `equipment_models`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

