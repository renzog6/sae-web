-- AlterTable
ALTER TABLE `cash_movements` MODIFY `purpose` ENUM('EXPENSE', 'EMPLOYEE_ADVANCE', 'SALARY', 'SALARY_ADVANCE', 'OTHER') NULL;

-- AlterTable
ALTER TABLE `employee_account_entries` ADD COLUMN `payment_order_id` INTEGER NULL;

-- AlterTable
ALTER TABLE `payment_orders` ADD COLUMN `payroll_line_id` INTEGER NULL,
    MODIFY `purpose` ENUM('EXPENSE', 'EMPLOYEE_ADVANCE', 'SALARY', 'SALARY_ADVANCE', 'OTHER') NULL;

-- CreateIndex
CREATE UNIQUE INDEX `employee_account_entries_payment_order_id_key` ON `employee_account_entries`(`payment_order_id`);

-- AddForeignKey
ALTER TABLE `payment_orders` ADD CONSTRAINT `payment_orders_payroll_line_id_fkey` FOREIGN KEY (`payroll_line_id`) REFERENCES `payroll_run_lines`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_account_entries` ADD CONSTRAINT `employee_account_entries_payment_order_id_fkey` FOREIGN KEY (`payment_order_id`) REFERENCES `payment_orders`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

