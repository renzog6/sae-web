-- AlterTable
ALTER TABLE `employee_account_entries` ADD COLUMN `payroll_line_id` INTEGER NULL;

-- AlterTable
ALTER TABLE `employees` ADD COLUMN `bank_alias` VARCHAR(40) NULL,
    ADD COLUMN `bank_cbu` VARCHAR(22) NULL,
    ADD COLUMN `bank_name` VARCHAR(60) NULL;

-- CreateTable
CREATE TABLE `payroll_runs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `company_id` INTEGER NOT NULL,
    `period_year` INTEGER NOT NULL,
    `period_month` INTEGER NOT NULL,
    `status` ENUM('DRAFT', 'CONFIRMED', 'REVERSED') NOT NULL DEFAULT 'DRAFT',
    `active_key` VARCHAR(20) NULL,
    `notes` TEXT NULL,
    `salary_date` DATE NULL,
    `deposits_date` DATE NULL,
    `created_by_id` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `confirmed_by_id` INTEGER NULL,
    `confirmed_at` DATETIME(3) NULL,
    `deposits_registered_by_id` INTEGER NULL,
    `deposits_registered_at` DATETIME(3) NULL,
    `reversed_by_id` INTEGER NULL,
    `reversed_at` DATETIME(3) NULL,
    `reverse_reason` VARCHAR(191) NULL,

    UNIQUE INDEX `payroll_runs_active_key_key`(`active_key`),
    INDEX `payroll_runs_company_id_period_year_period_month_idx`(`company_id`, `period_year`, `period_month`),
    INDEX `payroll_runs_created_by_id_idx`(`created_by_id`),
    INDEX `payroll_runs_confirmed_by_id_idx`(`confirmed_by_id`),
    INDEX `payroll_runs_deposits_registered_by_id_idx`(`deposits_registered_by_id`),
    INDEX `payroll_runs_reversed_by_id_idx`(`reversed_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `payroll_run_lines` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `run_id` INTEGER NOT NULL,
    `employee_id` INTEGER NOT NULL,
    `previous_balance` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `salary` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `net_deposit` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `judicial_deposit` DECIMAL(15, 2) NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `payroll_run_lines_employee_id_idx`(`employee_id`),
    UNIQUE INDEX `payroll_run_lines_run_id_employee_id_key`(`run_id`, `employee_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `employee_account_entries_payroll_line_id_idx` ON `employee_account_entries`(`payroll_line_id`);

-- AddForeignKey
ALTER TABLE `employee_account_entries` ADD CONSTRAINT `employee_account_entries_payroll_line_id_fkey` FOREIGN KEY (`payroll_line_id`) REFERENCES `payroll_run_lines`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_company_id_fkey` FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_confirmed_by_id_fkey` FOREIGN KEY (`confirmed_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_deposits_registered_by_id_fkey` FOREIGN KEY (`deposits_registered_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_runs` ADD CONSTRAINT `payroll_runs_reversed_by_id_fkey` FOREIGN KEY (`reversed_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_run_lines` ADD CONSTRAINT `payroll_run_lines_run_id_fkey` FOREIGN KEY (`run_id`) REFERENCES `payroll_runs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `payroll_run_lines` ADD CONSTRAINT `payroll_run_lines_employee_id_fkey` FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
