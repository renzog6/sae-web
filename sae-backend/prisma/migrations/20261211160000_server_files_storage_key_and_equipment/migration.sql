-- Archivos del servidor: clave relativa a STORAGE_ROOT en lugar de una ruta
-- relativa al cwd, más categoría, hash, autor, fechas y relación con equipos.

-- AlterTable
ALTER TABLE `document_audit_logs` ADD COLUMN `equipmentId` INTEGER NULL;

-- AlterTable: columnas nuevas (storageKey nullable hasta el backfill)
ALTER TABLE `server_files`
    ADD COLUMN `category` ENUM('TITLE', 'PURCHASE_INVOICE', 'PHOTO', 'INSURANCE', 'TECHNICAL_INSPECTION', 'MANUAL', 'CONTRACT', 'OTHER') NOT NULL DEFAULT 'OTHER',
    ADD COLUMN `documentDate` DATE NULL,
    ADD COLUMN `equipmentId` INTEGER NULL,
    ADD COLUMN `expiresAt` DATE NULL,
    ADD COLUMN `sha256` CHAR(64) NULL,
    ADD COLUMN `storageKey` VARCHAR(500) NULL,
    ADD COLUMN `uploadedById` INTEGER NULL;

-- Backfill: `path` era relativa al cwd del backend (storage/uploads/...), con
-- barras de Windows si se subió desde Windows. La clave nueva es lo que sigue a
-- `storage/uploads/`. Los archivos no se mueven.
UPDATE `server_files`
SET `storageKey` = CASE
    WHEN LOCATE('storage/uploads/', REPLACE(`path`, '\\', '/')) > 0
        THEN SUBSTRING(
            REPLACE(`path`, '\\', '/'),
            LOCATE('storage/uploads/', REPLACE(`path`, '\\', '/')) + CHAR_LENGTH('storage/uploads/')
        )
    ELSE REPLACE(`path`, '\\', '/')
END;

ALTER TABLE `server_files`
    MODIFY `storageKey` VARCHAR(500) NOT NULL,
    DROP COLUMN `path`;

-- CreateIndex
CREATE INDEX `document_audit_logs_equipmentId_idx` ON `document_audit_logs`(`equipmentId`);

-- CreateIndex
CREATE INDEX `server_files_equipmentId_idx` ON `server_files`(`equipmentId`);

-- CreateIndex
CREATE INDEX `server_files_uploadedById_idx` ON `server_files`(`uploadedById`);

-- CreateIndex
CREATE INDEX `server_files_category_idx` ON `server_files`(`category`);

-- AddForeignKey
ALTER TABLE `server_files` ADD CONSTRAINT `server_files_equipmentId_fkey` FOREIGN KEY (`equipmentId`) REFERENCES `equipment`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `server_files` ADD CONSTRAINT `server_files_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
