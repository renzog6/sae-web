-- AlterTable
ALTER TABLE `cash_renditions` ADD COLUMN `rejectedById` INTEGER NULL;

-- CreateIndex
CREATE INDEX `cash_renditions_rejectedById_idx` ON `cash_renditions`(`rejectedById`);

-- AddForeignKey
ALTER TABLE `cash_renditions` ADD CONSTRAINT `cash_renditions_rejectedById_fkey` FOREIGN KEY (`rejectedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
