-- AlterTable
ALTER TABLE `axle_template_axles` ADD COLUMN `tire_size_id` INTEGER NULL;

-- AlterTable
ALTER TABLE `equipment_axles` ADD COLUMN `tire_size_id` INTEGER NULL;

-- AddForeignKey
ALTER TABLE `equipment_axles` ADD CONSTRAINT `equipment_axles_tire_size_id_fkey` FOREIGN KEY (`tire_size_id`) REFERENCES `tire_sizes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `axle_template_axles` ADD CONSTRAINT `axle_template_axles_tire_size_id_fkey` FOREIGN KEY (`tire_size_id`) REFERENCES `tire_sizes`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

