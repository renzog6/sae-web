ALTER TABLE `history_logs`
    ADD COLUMN `employee_termination_id` INTEGER NULL,
    MODIFY `type` ENUM(
        'EMPLOYEE_ILLNESS',
        'EMPLOYEE_WARNING',
        'EMPLOYEE_ACHIEVEMENT',
        'EMPLOYEE_HIRE',
        'EMPLOYEE_TERMINATION',
        'VACATION_ASSIGNED',
        'VACATION_TAKEN',
        'COMPANY_REMINDER',
        'COMPANY_EVENT',
        'EQUIPMENT_MAINTENANCE',
        'EQUIPMENT_ACCIDENT',
        'EQUIPMENT_REPAIR',
        'PERSONAL_EVENT',
        'GENERAL_NOTE'
    ) NOT NULL;

CREATE TABLE `employee_terminations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `employee_id` INTEGER NOT NULL,
    `reason` ENUM(
        'RESIGNATION',
        'DISMISSAL',
        'RETIREMENT',
        'END_OF_CONTRACT',
        'OTHER'
    ) NOT NULL,
    `effective_date` DATE NOT NULL,
    `notes` TEXT NULL,
    `recorded_by_user_id` INTEGER NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `employee_terminations_employee_id_effective_date_idx` (`employee_id`, `effective_date`),
    INDEX `employee_terminations_recorded_by_user_id_idx` (`recorded_by_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE UNIQUE INDEX `history_logs_employee_termination_id_key`
    ON `history_logs` (`employee_termination_id`);

ALTER TABLE `employee_terminations`
    ADD CONSTRAINT `employee_terminations_employee_id_fkey`
    FOREIGN KEY (`employee_id`) REFERENCES `employees` (`id`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `employee_terminations_recorded_by_user_id_fkey`
    FOREIGN KEY (`recorded_by_user_id`) REFERENCES `users` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `history_logs`
    ADD CONSTRAINT `history_logs_employee_termination_id_fkey`
    FOREIGN KEY (`employee_termination_id`) REFERENCES `employee_terminations` (`id`)
    ON DELETE SET NULL ON UPDATE CASCADE;
