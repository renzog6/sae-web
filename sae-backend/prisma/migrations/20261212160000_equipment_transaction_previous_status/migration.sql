-- AlterTable
ALTER TABLE `equipment_transactions` ADD COLUMN `previousIsActive` BOOLEAN NULL,
    ADD COLUMN `previousStatus` ENUM('ACTIVE', 'INACTIVE', 'MAINTENANCE', 'RETIRED', 'SOLD') NULL;

