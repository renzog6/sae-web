-- AlterTable
ALTER TABLE `employees` ADD COLUMN `alimony_reference` VARCHAR(100) NULL,
    ADD COLUMN `has_alimony_retention` BOOLEAN NOT NULL DEFAULT false;
