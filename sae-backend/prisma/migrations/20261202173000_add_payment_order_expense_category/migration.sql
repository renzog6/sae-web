-- AlterTable
ALTER TABLE `payment_orders` ADD COLUMN `expenseCategoryCode` VARCHAR(50) NULL;

-- CreateIndex
CREATE INDEX `payment_orders_expenseCategoryCode_idx` ON `payment_orders`(`expenseCategoryCode`);

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_expenseCategoryCode_fkey` FOREIGN KEY (`expenseCategoryCode`) REFERENCES `cash_expense_categories`(`code`) ON DELETE SET NULL ON UPDATE CASCADE;
