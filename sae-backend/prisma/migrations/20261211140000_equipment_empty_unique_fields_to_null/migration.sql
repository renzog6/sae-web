-- Patente, chasis y motor son únicos y opcionales: una cadena vacía bloquea a
-- cualquier otro equipo sin ese dato. Se guardan como NULL.
UPDATE `equipment` SET `licensePlate` = NULL WHERE TRIM(`licensePlate`) = '';
UPDATE `equipment` SET `chassis` = NULL WHERE TRIM(`chassis`) = '';
UPDATE `equipment` SET `engine` = NULL WHERE TRIM(`engine`) = '';
