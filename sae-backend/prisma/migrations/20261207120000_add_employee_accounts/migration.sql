-- AlterTable
ALTER TABLE `history_logs` MODIFY `type` ENUM('EMPLOYEE_ILLNESS', 'EMPLOYEE_WARNING', 'EMPLOYEE_ACHIEVEMENT', 'EMPLOYEE_HIRE', 'EMPLOYEE_TERMINATION', 'VACATION_ASSIGNED', 'VACATION_TAKEN', 'COMPANY_REMINDER', 'COMPANY_EVENT', 'EQUIPMENT_MAINTENANCE', 'EQUIPMENT_ACCIDENT', 'EQUIPMENT_REPAIR', 'PERSONAL_EVENT', 'GENERAL_NOTE', 'EMPLOYEE_SALARY_CHANGE') NOT NULL;

-- CreateTable
CREATE TABLE `employee_salaries` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employee_id` INTEGER NOT NULL,
    `amount` DECIMAL(15, 2) NOT NULL,
    `effective_from` DATE NOT NULL,
    `reason` VARCHAR(191) NULL,
    `created_by_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `employee_salaries_created_by_id_idx`(`created_by_id`),
    UNIQUE INDEX `employee_salaries_employee_id_effective_from_key`(`employee_id`, `effective_from`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `employee_account_entries` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employee_id` INTEGER NOT NULL,
    `company_id` INTEGER NOT NULL,
    `date` DATE NOT NULL,
    `category` ENUM('SALDO_INICIAL', 'HABERES', 'PAGO', 'ADELANTO', 'OTRO_PAGO', 'DESCUENTO', 'AJUSTE') NOT NULL,
    `payment_method` ENUM('DEPOSITO_CA', 'DEPOSITO_CJ', 'EFECTIVO') NULL,
    `detail` VARCHAR(191) NULL,
    `debit` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `credit` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `period_year` INTEGER NULL,
    `period_month` INTEGER NULL,
    `notes` TEXT NULL,
    `reversal_of_id` INTEGER NULL,
    `created_by_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `employee_account_entries_reversal_of_id_key`(`reversal_of_id`),
    INDEX `employee_account_entries_employee_id_date_id_idx`(`employee_id`, `date`, `id`),
    INDEX `employee_account_entries_company_id_date_idx`(`company_id`, `date`),
    INDEX `employee_account_entries_created_by_id_idx`(`created_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `employee_salaries` ADD CONSTRAINT `employee_salaries_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_salaries` ADD CONSTRAINT `employee_salaries_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_account_entries` ADD CONSTRAINT `employee_account_entries_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_account_entries` ADD CONSTRAINT `employee_account_entries_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_account_entries` ADD CONSTRAINT `employee_account_entries_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `employee_account_entries` ADD CONSTRAINT `employee_account_entries_reversal_of_id_fkey` FOREIGN KEY (`reversal_of_id`) REFERENCES `employee_account_entries`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Cada movimiento va al debe o al haber, nunca a los dos ni con importe negativo
ALTER TABLE `employee_account_entries` ADD CONSTRAINT `employee_account_entries_one_side_chk`
    CHECK (`debit` >= 0 AND `credit` >= 0 AND ((`debit` = 0) <> (`credit` = 0)));
