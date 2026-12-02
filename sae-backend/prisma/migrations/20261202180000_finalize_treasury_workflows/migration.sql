-- AlterTable
ALTER TABLE `cash_movements` ADD COLUMN `renditionReturnId` INTEGER NULL;

-- AlterTable
ALTER TABLE `cash_renditions` ADD COLUMN `returnedAmount` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    ADD COLUMN `returnedAt` DATETIME(3) NULL,
    ADD COLUMN `returnedById` INTEGER NULL;

-- AlterTable
ALTER TABLE `payment_orders` ADD COLUMN `reversalReason` VARCHAR(191) NULL,
    ADD COLUMN `reversedAt` DATETIME(3) NULL,
    ADD COLUMN `reversedById` INTEGER NULL,
    MODIFY `status` ENUM('DRAFT', 'PENDING', 'PAID', 'REVERSED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT';

-- CreateIndex
CREATE UNIQUE INDEX `cash_movements_renditionReturnId_key` ON `cash_movements`(`renditionReturnId`);

-- CreateIndex
CREATE INDEX `cash_movements_renditionReturnId_idx` ON `cash_movements`(`renditionReturnId`);

-- CreateIndex
CREATE INDEX `cash_renditions_returnedById_idx` ON `cash_renditions`(`returnedById`);

-- CreateIndex
CREATE INDEX `payment_orders_reversedById_idx` ON `payment_orders`(`reversedById`);

-- AddForeignKey
ALTER TABLE `cash_movements` ADD CONSTRAINT `cash_movements_renditionReturnId_fkey` FOREIGN KEY (`renditionReturnId`) REFERENCES `cash_renditions`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cash_renditions` ADD CONSTRAINT `cash_renditions_returnedById_fkey` FOREIGN KEY (`returnedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_reversedById_fkey` FOREIGN KEY (`reversedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
