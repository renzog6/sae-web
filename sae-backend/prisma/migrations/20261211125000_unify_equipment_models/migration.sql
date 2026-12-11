-- Unificación del catálogo de equipos (PLAN-CATALOGO-EQUIPOS.md, fase 2).
--
-- Migración de datos. Corre entre la creación de equipment_versions
-- (20261211120000) y la regla de nombre único por marca (20261211130000), que
-- falla si quedan modelos repetidos.
--
-- Trabaja por nombres (marca + modelo), no por ids, y es idempotente: en una
-- base ya unificada (desarrollo) sólo aplica lo que falte. Pasos:
--   1. Variantes de escritura del mismo modelo.
--   2. Modelo + versión que estaban juntos en el nombre (Hilux 4x2 → Hilux / 4x2).
--   3. Modelos "NN" sin marca: los equipos quedan sin modelo.
--   4. Duplicados (misma marca y nombre): queda el que tiene más equipos.
--   5. Versiones del paso 2.
--   6. Conese "Rural": tanques y acoplados en modelos distintos.
--   7. Versiones detalladas tomadas de la descripción del equipo (dato de la
--      cédula), por ejemplo Hilux "4x2 CS DX 2.4 TDI 6MT".
--   8. Códigos generados "NNxxx".
-- Usa tablas auxiliares _unify_* que se borran al final.

DROP TABLE IF EXISTS `_unify_split`;
DROP TABLE IF EXISTS `_unify_eq`;
DROP TABLE IF EXISTS `_unify_cnt`;
DROP TABLE IF EXISTS `_unify_dup`;
DROP TABLE IF EXISTS `_unify_ver`;

-- 1. Variantes de escritura ------------------------------------------------

UPDATE `equipment_models` m JOIN `brands` b ON b.`id` = m.`brand_id`
SET m.`name` = 'EXG-300'
WHERE b.`name` = 'AKRON' AND m.`name` = 'EXG 300';

UPDATE `equipment_models` m JOIN `brands` b ON b.`id` = m.`brand_id`
SET m.`name` = 'SRC12N2'
WHERE b.`name` = 'Marcelini' AND m.`name` = 'SRC12N2/2012';

UPDATE `equipment_models` m JOIN `brands` b ON b.`id` = m.`brand_id`
SET m.`name` = 'Barrandas Volcables 4 Ejes'
WHERE b.`name` = 'Sola y Brusa' AND m.`name` = 'Barrandas Volcables 4 Eje';

-- 2. Modelo + versión en el nombre ------------------------------------------

CREATE TABLE `_unify_split` (
  `brand_name` VARCHAR(191) NOT NULL,
  `old_name` VARCHAR(191) NOT NULL,
  `new_brand_name` VARCHAR(191) NOT NULL,
  `new_name` VARCHAR(60) NOT NULL,
  `version_name` VARCHAR(60) NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `_unify_split` VALUES
  ('Toyota', 'Hilux 4x2', 'Toyota', 'Hilux', '4x2'),
  ('Toyota', 'Hilux 4x4', 'Toyota', 'Hilux', '4x4'),
  ('Ford', 'Ranger 4x2', 'Ford', 'Ranger', '4x2'),
  ('Ford', 'Ranger Raptor 4x4', 'Ford', 'Ranger', 'Raptor 4x4'),
  ('Ford', 'Ranger 2', 'Ford', 'Ranger', NULL),
  ('Scania', 'G360 B4X2', 'Scania', 'G360', 'B4X2'),
  ('Scania', 'G380 B4x2', 'Scania', 'G380', 'B4X2'),
  ('Scania', 'G410 A4X2', 'Scania', 'G410', 'A4X2'),
  ('Scania', 'G410 A6X2', 'Scania', 'G410', 'A6X2'),
  ('Scania', 'G410 B4X2', 'Scania', 'G410', 'B4X2'),
  ('Scania', 'G420 A4x2', 'Scania', 'G420', 'A4X2'),
  ('Scania', 'G420 A6x2', 'Scania', 'G420', 'A6X2'),
  ('Scania', 'G420 B4x2', 'Scania', 'G420', 'B4X2'),
  ('Scania', 'R400 B4X2', 'Scania', 'R400', 'B4X2'),
  ('Scania', 'R450 A6X2', 'Scania', 'R450', 'A6X2'),
  ('BMW', 'X2 M35I', 'BMW', 'X2', 'M35i'),
  ('BMW', 'X3 M', 'BMW', 'X3', 'M'),
  ('BMW', 'X3M40I', 'BMW', 'X3', 'M40i'),
  -- Motor B48 y VIN WBAHT: X1 (F48) xDrive25i.
  ('BMW', '483-X125I', 'BMW', 'X1', 'xDrive25i'),
  ('Allochis', 'Amarok V6', 'Volkswagen', 'Amarok', 'V6');

-- Equipos de cada modelo a separar, con la versión que les corresponde.
CREATE TABLE `_unify_eq` (
  `equipment_id` INTEGER NOT NULL PRIMARY KEY,
  `version_name` VARCHAR(60) NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `_unify_eq` (`equipment_id`, `version_name`)
SELECT e.`id`, s.`version_name`
FROM `equipment` e
JOIN `equipment_models` m ON m.`id` = e.`model_id`
JOIN `brands` b ON b.`id` = m.`brand_id`
JOIN `_unify_split` s ON s.`brand_name` = b.`name` AND s.`old_name` = m.`name`;

-- Se renombran (y se cambia la marca si hace falta); el paso 4 junta los
-- repetidos que resultan.
UPDATE `equipment_models` m
JOIN `brands` b ON b.`id` = m.`brand_id`
JOIN `_unify_split` s ON s.`brand_name` = b.`name` AND s.`old_name` = m.`name`
JOIN `brands` nb ON nb.`name` = s.`new_brand_name`
SET m.`name` = s.`new_name`, m.`brand_id` = nb.`id`;

-- 3. Modelos "NN" sin marca ---------------------------------------------------

UPDATE `equipment` e
JOIN `equipment_models` m ON m.`id` = e.`model_id`
SET e.`model_id` = NULL, e.`version_id` = NULL
WHERE m.`name` = 'NN' AND m.`brand_id` IS NULL;

DELETE FROM `equipment_models`
WHERE `name` = 'NN' AND `brand_id` IS NULL
  AND NOT EXISTS (SELECT 1 FROM `part_equipment_model` p WHERE p.`modelId` = `equipment_models`.`id`)
  AND NOT EXISTS (SELECT 1 FROM `equipment_versions` v WHERE v.`model_id` = `equipment_models`.`id`);

-- 4. Duplicados: misma marca y nombre ----------------------------------------

CREATE TABLE `_unify_cnt` AS
SELECT m.`id`, m.`brand_id`, m.`name`,
       (SELECT COUNT(*) FROM `equipment` e WHERE e.`model_id` = m.`id`) AS `n`
FROM `equipment_models` m;

-- Queda el de más equipos; a igual cantidad, el de menor id.
CREATE TABLE `_unify_dup` AS
SELECT c.`id`, k.`id` AS `keep_id`
FROM `_unify_cnt` c
JOIN `_unify_cnt` k
  ON k.`brand_id` <=> c.`brand_id` AND k.`name` = c.`name` AND k.`id` <> c.`id`
WHERE NOT EXISTS (
  SELECT 1 FROM `_unify_cnt` d
  WHERE d.`brand_id` <=> k.`brand_id` AND d.`name` = k.`name`
    AND (d.`n` > k.`n` OR (d.`n` = k.`n` AND d.`id` < k.`id`))
);

UPDATE `equipment` e JOIN `_unify_dup` d ON d.`id` = e.`model_id`
SET e.`model_id` = d.`keep_id`;

UPDATE IGNORE `part_equipment_model` p JOIN `_unify_dup` d ON d.`id` = p.`modelId`
SET p.`modelId` = d.`keep_id`;

DELETE p FROM `part_equipment_model` p JOIN `_unify_dup` d ON d.`id` = p.`modelId`;

-- Falla si un duplicado tuviera versiones: hay que revisarlo a mano.
DELETE m FROM `equipment_models` m JOIN `_unify_dup` d ON d.`id` = m.`id`;

-- 5. Versiones del paso 2 ------------------------------------------------------

INSERT IGNORE INTO `equipment_versions` (`model_id`, `name`, `isActive`, `createdAt`, `updatedAt`)
SELECT DISTINCT e.`model_id`, u.`version_name`, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `_unify_eq` u
JOIN `equipment` e ON e.`id` = u.`equipment_id`
WHERE u.`version_name` IS NOT NULL AND e.`model_id` IS NOT NULL;

UPDATE `equipment` e
JOIN `_unify_eq` u ON u.`equipment_id` = e.`id`
LEFT JOIN `equipment_versions` v ON v.`model_id` = e.`model_id` AND v.`name` = u.`version_name`
SET e.`version_id` = v.`id`;

-- 6. Conese "Rural" ---------------------------------------------------------------

INSERT INTO `equipment_models` (`name`, `brand_id`, `type_id`, `isActive`)
SELECT 'Acoplado Rural', b.`id`, t.`id`, true
FROM `brands` b JOIN `equipment_types` t ON t.`name` = 'Acoplado Rural'
WHERE b.`name` = 'Conese'
  AND EXISTS (
    SELECT 1 FROM `equipment` e
    JOIN `equipment_models` m ON m.`id` = e.`model_id`
    WHERE m.`brand_id` = b.`id` AND m.`name` = 'Rural' AND e.`type_id` = t.`id`
  )
  AND NOT EXISTS (
    SELECT 1 FROM `equipment_models` x WHERE x.`brand_id` = b.`id` AND x.`name` = 'Acoplado Rural'
  );

UPDATE `equipment` e
JOIN `equipment_models` m ON m.`id` = e.`model_id`
JOIN `brands` b ON b.`id` = m.`brand_id`
JOIN `equipment_types` t ON t.`id` = e.`type_id`
JOIN `equipment_models` target ON target.`brand_id` = b.`id` AND target.`name` = 'Acoplado Rural'
SET e.`model_id` = target.`id`, e.`version_id` = NULL
WHERE b.`name` = 'Conese' AND m.`name` = 'Rural' AND t.`name` = 'Acoplado Rural';

UPDATE `equipment_models` m JOIN `brands` b ON b.`id` = m.`brand_id`
SET m.`name` = 'Tanque Rural'
WHERE b.`name` = 'Conese' AND m.`name` = 'Rural';

-- 7. Versiones detalladas desde la descripción del equipo -----------------------
-- La clave es la descripción en mayúsculas y sin espacios. old_version es la
-- versión que tiene hoy el equipo (NULL si no tiene).

CREATE TABLE `_unify_ver` (
  `brand_name` VARCHAR(191) NOT NULL,
  `model_name` VARCHAR(60) NOT NULL,
  `old_version` VARCHAR(60) NULL,
  `descr_key` VARCHAR(191) NOT NULL,
  `new_version` VARCHAR(60) NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `_unify_ver` VALUES
  ('Toyota', 'Hilux', '4x2', 'CSDX2.5TDI', '4x2 CS DX 2.5 TDI'),
  ('Toyota', 'Hilux', '4x2', 'CSDX2.4TDI6MT', '4x2 CS DX 2.4 TDI 6MT'),
  ('Toyota', 'Hilux', '4x4', 'CSDX2.4TDI6MT', '4x4 CS DX 2.4 TDI 6MT'),
  ('Toyota', 'Hilux', '4x4', 'DCSR2.8TDI6MT', '4x4 DC SR 2.8 TDI 6MT'),
  ('Toyota', 'Hilux', '4x4', 'DCSRX2.8TDI6AT', '4x4 DC SRX 2.8 TDI 6AT'),
  ('Toyota', 'Hilux', '4x4', 'CDSRV3.0TDI5AT', '4x4 DC SRV 3.0 TDI 5AT'),
  ('Toyota', 'Hilux', '4x4', 'DCGR-SIV2.8TDI6AT', '4x4 DC GR-S IV 2.8 TDI 6AT'),
  ('Ford', 'Ranger', NULL, 'DC4X4LTDAT3.2LD', '4x4 DC LTD 3.2L D AT'),
  ('Ford', 'Ranger', '4x2', 'CSXLPLUS3LD', '4x2 CS XL Plus 3.0L D'),
  ('Ford', 'F100', NULL, 'CS4X2XLT3.9D', '4x2 CS XLT 3.9D'),
  ('Ford', 'F100', NULL, '4X2XLT3.9DCAB.SIMP.', '4x2 CS XLT 3.9D'),
  ('Volkswagen', 'Amarok', 'V6', 'HIGHLINEV63.0L258CV', 'Highline V6 3.0 258CV'),
  ('Volkswagen', 'Amarok', 'V6', 'HIGHLINEV6AT4X4G2', 'Highline V6 4x4 AT G2');

INSERT IGNORE INTO `equipment_versions` (`model_id`, `name`, `isActive`, `createdAt`, `updatedAt`)
SELECT DISTINCT e.`model_id`, r.`new_version`, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM `equipment` e
JOIN `equipment_models` m ON m.`id` = e.`model_id`
JOIN `brands` b ON b.`id` = m.`brand_id`
LEFT JOIN `equipment_versions` ov ON ov.`id` = e.`version_id`
JOIN `_unify_ver` r
  ON r.`brand_name` = b.`name` AND r.`model_name` = m.`name`
 AND r.`old_version` <=> ov.`name`
 AND r.`descr_key` = UPPER(REPLACE(TRIM(e.`description`), ' ', ''));

UPDATE `equipment` e
JOIN `equipment_models` m ON m.`id` = e.`model_id`
JOIN `brands` b ON b.`id` = m.`brand_id`
LEFT JOIN `equipment_versions` ov ON ov.`id` = e.`version_id`
JOIN `_unify_ver` r
  ON r.`brand_name` = b.`name` AND r.`model_name` = m.`name`
 AND r.`old_version` <=> ov.`name`
 AND r.`descr_key` = UPPER(REPLACE(TRIM(e.`description`), ' ', ''))
JOIN `equipment_versions` nv ON nv.`model_id` = e.`model_id` AND nv.`name` = r.`new_version`
SET e.`version_id` = nv.`id`;

-- Versiones genéricas que quedaron sin equipos.
DELETE v FROM `equipment_versions` v
JOIN `equipment_models` m ON m.`id` = v.`model_id`
JOIN `brands` b ON b.`id` = m.`brand_id`
WHERE ((b.`name` = 'Toyota' AND m.`name` = 'Hilux' AND v.`name` IN ('4x2', '4x4'))
    OR (b.`name` = 'Ford' AND m.`name` = 'Ranger' AND v.`name` = '4x2')
    OR (b.`name` = 'Volkswagen' AND m.`name` = 'Amarok' AND v.`name` = 'V6'))
  AND NOT EXISTS (SELECT 1 FROM `equipment` e WHERE e.`version_id` = v.`id`);

-- 8. Códigos generados "NNxxx" ------------------------------------------------------

UPDATE `equipment_models` SET `code` = NULL WHERE `code` LIKE 'NN%';

DROP TABLE `_unify_split`;
DROP TABLE `_unify_eq`;
DROP TABLE `_unify_cnt`;
DROP TABLE `_unify_dup`;
DROP TABLE `_unify_ver`;
