-- AlterTable
ALTER TABLE `equipment_models` DROP COLUMN `year`;

-- CreateIndex
CREATE UNIQUE INDEX `equipment_models_brand_id_name_key` ON `equipment_models`(`brand_id`, `name`);

