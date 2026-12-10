-- Pasa `metadata` de texto con JSON a columna JSON nativa.
-- Antes de cambiar el tipo: los vacíos quedan en NULL, el JSON codificado dos
-- veces (una cadena JSON que contiene JSON) se desenvuelve y el texto que no
-- sea JSON válido se guarda como cadena JSON, para no perderlo.
UPDATE `history_logs` SET `metadata` = NULL WHERE TRIM(`metadata`) = '';
UPDATE `history_logs` SET `metadata` = JSON_UNQUOTE(`metadata`) WHERE JSON_VALID(`metadata`) = 1 AND JSON_TYPE(`metadata`) = 'STRING' AND JSON_VALID(JSON_UNQUOTE(`metadata`)) = 1;
UPDATE `history_logs` SET `metadata` = JSON_QUOTE(`metadata`) WHERE `metadata` IS NOT NULL AND JSON_VALID(`metadata`) = 0;
UPDATE `tire_events` SET `metadata` = NULL WHERE TRIM(`metadata`) = '';
UPDATE `tire_events` SET `metadata` = JSON_UNQUOTE(`metadata`) WHERE JSON_VALID(`metadata`) = 1 AND JSON_TYPE(`metadata`) = 'STRING' AND JSON_VALID(JSON_UNQUOTE(`metadata`)) = 1;
UPDATE `tire_events` SET `metadata` = JSON_QUOTE(`metadata`) WHERE `metadata` IS NOT NULL AND JSON_VALID(`metadata`) = 0;

-- AlterTable
ALTER TABLE `history_logs` MODIFY `metadata` JSON NULL;

-- AlterTable
ALTER TABLE `tire_events` MODIFY `metadata` JSON NULL;
