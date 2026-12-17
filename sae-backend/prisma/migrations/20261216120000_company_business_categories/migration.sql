-- CreateTable
CREATE TABLE `company_business_categories` (
    `companyId` INTEGER NOT NULL,
    `businessCategoryId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `company_business_categories_businessCategoryId_idx`(`businessCategoryId`),
    PRIMARY KEY (`companyId`, `businessCategoryId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `company_business_categories` ADD CONSTRAINT `company_business_categories_companyId_fkey` FOREIGN KEY (`companyId`) REFERENCES `companies`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `company_business_categories` ADD CONSTRAINT `company_business_categories_businessCategoryId_fkey` FOREIGN KEY (`businessCategoryId`) REFERENCES `business_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: un rubro por empresa. Mansilla y Resconi Milton (empresas 2 y 3)
-- tenían "Arrendador" (id 102) por un dato viejo que no corresponde.
INSERT INTO `company_business_categories` (`companyId`, `businessCategoryId`)
SELECT `id`, `businessCategoryId`
FROM `companies`
WHERE `businessCategoryId` IS NOT NULL
  AND NOT (`id` IN (2, 3) AND `businessCategoryId` = 102);

-- Corrección de un error de tipeo
UPDATE `business_categories` SET `name` = 'Encomiendas' WHERE `id` = 131 AND `name` = 'Ecomiendas';

-- AlterTable
ALTER TABLE `business_categories` MODIFY `name` VARCHAR(60) NOT NULL;

-- DropForeignKey
ALTER TABLE `companies` DROP FOREIGN KEY `companies_businessCategoryId_fkey`;

-- DropIndex
DROP INDEX `companies_businessCategoryId_fkey` ON `companies`;

-- AlterTable
ALTER TABLE `companies` DROP COLUMN `businessCategoryId`;

-- DropForeignKey
ALTER TABLE `business_subcategories` DROP FOREIGN KEY `business_subcategories_businessCategoryId_fkey`;

-- DropTable
DROP TABLE `business_subcategories`;
