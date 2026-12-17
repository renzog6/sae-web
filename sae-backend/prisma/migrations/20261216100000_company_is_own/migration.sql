-- AlterTable
ALTER TABLE `companies` ADD COLUMN `isOwn` BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX `companies_isOwn_idx` ON `companies`(`isOwn`);

-- Backfill: RCM S.A, Mansilla Edda Mónica y Resconi Milton César
UPDATE `companies` SET `isOwn` = true WHERE `id` IN (1, 2, 3);
