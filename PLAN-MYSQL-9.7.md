# Plan de migración: MySQL 9.7 LTS

**Estado:** fases 1 y 2 hechas; fase 3 ensayada con datos de producción; falta la migración real
**Última actualización:** 10 de diciembre de 2026

Este plan se actualizará conforme avance la migración. Se marcarán con `[x]`
únicamente los pasos realizados y verificados.

## Objetivo y alcance

Pasar la base de SAE de MySQL 8.0 a MySQL 9.7 LTS en desarrollo, CI y
producción, sin pérdida de datos y con vuelta atrás. Incluye la imagen Docker de
MySQL, el servicio de backup, el CI y la conexión del backend (Prisma 7 con
`@prisma/adapter-mariadb`).

## Situación actual (relevada el 10/12/2026)

| Dónde | Hoy | Impacto en 9.7 |
| --- | --- | --- |
| `sae-data/mysql/Dockerfile` (producción) | `mysql:8.0.40` con `--authentication-policy=mysql_native_password` | **Bloquea la migración.** `mysql_native_password` se eliminó en 9.0: con esa opción, 9.7 no arranca. |
| Usuarios de producción | Se crearon con esa política, así que probablemente usan `mysql_native_password` | Hay que pasarlos a `caching_sha2_password` antes de migrar. |
| Base de desarrollo | 8.0.44, todos los usuarios con `caching_sha2_password`, 68 tablas InnoDB `utf8mb4_unicode_ci`, 4,7 MB, `lower_case_table_names=1` | Lista para migrar. |
| Backup (`sae-data/backup`) | El `mysql-client` de Alpine (que es el cliente de MariaDB), con `--ssl-mode=DISABLED` | `--ssl-mode` es una opción de MySQL; la compatibilidad de `mariadb-dump` con 9.7 es dudosa. |
| CI (`.github/workflows/ci.yml`) | `mysql:8.4` en `migrations-and-e2e` y `api-contract` | Cambiar a `mysql:9.7`. |
| Backend | `@prisma/adapter-mariadb` y `mariadb` 3.5, sin TLS | Con `caching_sha2_password` sin TLS, el primer login después de reiniciar el servidor necesita la clave RSA. Hay que probarlo con el servidor recién arrancado. |
| SQL crudo | `FOR UPDATE` en Tesorería, Sueldos y cuentas de empleados | Compatible. |
| Claves foráneas | 128 FK, todas hacia claves únicas o primarias | Cumple `restrict_fk_on_non_standard_key`. |
| `sae-data/mysql/init/02-sae_web.sql` | Volcado viejo de Navicat, con 279 apariciones de `utf8mb3` o `int(0)` | Desactualizado respecto de las migraciones de Prisma. |

**Ruta de actualización:** de 8.0 no se puede pasar directo a 9.x en el mismo
directorio de datos; hay que pasar por 8.4. Como la base pesa menos de 5 MB, se
usa **volcado y restauración en una instancia 9.7 nueva**, en lugar de dos
actualizaciones encadenadas.

## Fase 1: cambios en el repositorio

- [x] `sae-data/mysql/Dockerfile`: pasar a `FROM mysql:9.7` y quitar
      `--authentication-policy=mysql_native_password`. Se usa la etiqueta `9.7`
      (sigue los parches de la LTS); fijar `9.7.x` al ensayar si se quiere
      una imagen reproducible.
- [x] Backup: la imagen se basa en `mysql:9.7` (`mysqldump` oficial) con
      `cronie`. `start.sh` guarda el entorno en `/etc/sae-backup.env` (sólo root),
      porque cronie no lo pasa a los trabajos, y deja `crond -n` en primer plano.
      `backup.sh`: `--routines --triggers --set-gtid-purged=OFF --no-tablespaces`,
      sin `--ssl-mode=DISABLED`, contraseña por `MYSQL_PWD`, `pipefail` y borra
      el archivo si el volcado falla.
- [x] CI: cambiar `mysql:8.4` por `mysql:9.7` en `migrations-and-e2e` y `api-contract`.
- [x] Init: `02-sae_web.sql` pasó a `archive/legacy-dump-2025-09.sql` y se
      borraron `00-prepare-sql.sh` y `03-verify-import.sh`. Queda
      `01-create-database.sh`; el esquema lo crea `prisma migrate deploy` al
      arrancar el backend.
- [x] Los cuatro `docker-compose*.yml` usan `./sae-data/mysql-data-97`, agregado
      a `.gitignore`. `./sae-data/mysql-data` (8.0) no se toca.
- [x] La prueba de la fase 2 lo pidió: `allowPublicKeyRetrieval` en el adaptador
      (ver fase 2).
- [x] Verificación local: `bash -n` de los scripts y YAML válido en el CI y los
      compose. No cambió código TypeScript.
- [ ] CI en verde con `mysql:9.7` (al pushear).

## Fase 2: ensayo en desarrollo

- [ ] Correr `mysqlsh -- util checkForServerUpgrade` contra la base 8.0 con
      `--target-version=9.7.0`. La MySQL Shell instalada es 8.0.44 y no puede
      revisar un servidor de su misma versión: hace falta MySQL Shell 9.7.
- [x] Chequeo manual equivalente (10/12/2026), sin problemas: sólo existe el
      esquema `sae_web`; no hay rutinas, triggers, eventos, vistas ni particiones;
      ninguna columna `utf8mb3`/`latin1`, `ZEROFILL`, `FLOAT(M,D)` ni nombres
      reservados en 8.4/9.x; ningún default `0000-00-00`; usuarios con
      `caching_sha2_password`; las 128 FK apuntan a claves únicas. En `my.ini`
      no hay opciones eliminadas; revisar `innodb_checksum_algorithm=0`
      (valor numérico) si se reutiliza el archivo.
- [x] Volcado de la base 8.0 de desarrollo con `mysqldump` 8.0.44
      (`--single-transaction --routines --triggers --set-gtid-purged=OFF
      --no-tablespaces --hex-blob`): 68 tablas, 288 KB, en
      `sae-data/backup-data/dev-mysql80-to-97_20261210095345.sql` (fuera de git).
- [x] MySQL 9.7.4 en Docker (contenedor `mysql-server`, imagen `mysql:9.7`) en
      `localhost:3306`, con la misma base, usuario y contraseña que 8.0. El
      servicio Windows `MySQL80` quedó detenido (sus datos siguen intactos).
      `lower_case_table_names=2` y zona horaria del sistema UTC: sin efecto,
      porque las 68 tablas están en minúsculas y Prisma guarda `DATETIME` en UTC.
- [x] Importar el volcado en 9.7 (driver `mariadb`, `multipleStatements`):
      9,5 s. Coinciden 68 tablas, 1.436 filas en las 36 tablas con datos, 128 FK,
      315 índices y colación `utf8mb4_unicode_ci`.
- [x] Usuario de la aplicación con `caching_sha2_password` y `ALL` sobre `sae_web`
      (creado por la imagen con `MYSQL_USER`).
- [x] `npx prisma migrate status`: 23 migraciones, «Database schema is up to date!».
- [x] El backend arranca contra 9.7 sin errores y `/api/health` responde.
- [x] Reiniciar el contenedor de MySQL y volver a conectar (10/12/2026): **sin
      `allowPublicKeyRetrieval` falla** con `ER_CANNOT_RETRIEVE_RSA_KEY` hasta que
      otra conexión llena la caché; con la opción conecta al primer intento. En
      producción el backend habría quedado sin base después de cada reinicio.
- [x] `allowPublicKeyRetrieval: true` en `src/prisma/prisma.service.ts`,
      `prisma/exports.ts`, `prisma/seed.ts`, `prisma/seed-axle-templates.ts` y
      `scripts/db-query.ts`. `tsc --noEmit` y eslint sin errores. La conexión es
      local o por la red privada de Compose; TLS queda como mejora.
- [x] Reiniciar MySQL otra vez e iniciar sesión: MySQL arrancó a las 10:36:09 y
      el login de las 10:36:28 respondió 200, igual que el tablero, las cajas de
      Tesorería y los empleados. El arreglo funciona en el backend.
- [x] Consultas con bloqueo de Tesorería, Sueldos y cuentas de empleados
      (`SELECT … FOR UPDATE`, también el `JOIN` de anular una liquidación)
      ejecutadas en 9.7 dentro de una transacción revertida: válidas. En
      desarrollo las tablas de Tesorería y Sueldos están vacías.
- [ ] Opcional: probar en el navegador integrado las escrituras de Tesorería,
      anular una liquidación y montar un neumático (requiere iniciar sesión en
      el navegador integrado y crear datos de prueba). Limpiar después.

## Fase 3: producción

### Ensayo con datos de producción (10/12/2026)

- [x] Volcado de producción (Navicat, MySQL 8.0.40, 10/12/2026 10:40): 68
      tablas, 23 migraciones (las mismas del repo), sin `USE`, `GRANT`,
      usuarios de MySQL ni `DEFINER`.
- [x] Respaldo previo de la base local con el `mysqldump` 9.7 del contenedor
      (`sae-data/backup-data/dev-mysql97-before-prod-sync_20261210104207.sql`).
      Aviso de 9.7: un usuario sin privilegios globales no puede leer
      `column_masking_policy`; el volcado se completa igual. El backup de
      producción corre como `root`, así que no le afecta.
- [x] Importado en 9.7.4 en 31 s. Coinciden 1.446 filas en 36 tablas, 128 FK,
      315 índices y la colación. `prisma migrate status` al día y
      `prisma migrate diff` contra `schema.prisma` sin diferencias (código 0).
- [x] El backend sigue funcionando sobre los datos de producción, sin errores.

### Migración real

Se corre en el servidor (`192.168.88.80`), en la carpeta del repo, con
`docker-compose.yml`. Los comandos son de bash. Ventana estimada: 15 minutos,
con la aplicación detenida desde el paso 3.

**Resultado (10/12/2026):** producción corre en MySQL 9.7.4 con los datos de
8.0 importados (68 tablas, 23 migraciones) y la aplicación funciona. Hubo dos
tropiezos, ya anotados en los pasos 6 y 7: la creación inicial se cortó una vez
en el RAID, y el backend arrancó antes de la importación (se recreó la base y
se importó). El backup nocturno de 8.0 venía fallando sin avisar
(`backup_20261210000000.sql.gz` de 20 bytes), así que el volcado del paso 4 es
la única copia buena previa a la migración.

Con volcado y restauración no hace falta convertir usuarios: la instancia 9.7
nace vacía y la imagen crea `MYSQL_USER` con `caching_sha2_password` a partir
del `.env`. Sólo hay que recrear a mano otros usuarios, si los hubiera (paso 2).

- [x] **1. Código.** Commitear y pushear las fases 1 y 2, esperar el CI en verde
      con `mysql:9.7` y anotar el commit actual del servidor para volver atrás:

      ```sh
      git rev-parse HEAD > ~/sae-antes-de-mysql97.txt
      git pull
      ```

- [x] **2. Usuarios.** Ver si hay usuarios propios además de `root` y `MYSQL_USER`:

      ```sh
      docker exec sae-mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" -e "SELECT user, host, plugin FROM mysql.user"'
      ```

- [x] **3. Detener la aplicación** (MySQL sigue corriendo):

      ```sh
      docker compose stop sae-frontend sae-backend sae-backup
      ```

- [x] **4. Volcado final de 8.0** y comprobar que terminó:

      ```sh
      DUMP=sae-data/backup-data/prod-final-mysql80_$(date +%Y%m%d%H%M).sql
      docker exec sae-mysql sh -c 'exec mysqldump -uroot -p"$MYSQL_ROOT_PASSWORD" --single-transaction --routines --triggers --set-gtid-purged=OFF --no-tablespaces --hex-blob --default-character-set=utf8mb4 "$MYSQL_DATABASE"' > "$DUMP"
      tail -1 "$DUMP"              # debe decir "-- Dump completed on ..."
      grep -c '^CREATE TABLE' "$DUMP"   # 68
      ```

- [x] **5. Retirar el contenedor 8.0.** Sus datos quedan en `sae-data/mysql-data`:

      ```sh
      docker compose rm -sf sae-mysql
      ```

- [x] **6. Construir y levantar 9.7** (crea `sae-data/mysql-data-97`):

      ```sh
      docker compose build sae-mysql sae-backup sae-backend
      docker compose up -d sae-mysql
      docker compose ps sae-mysql      # esperar "healthy"
      ```

      En el RAID del servidor la creación inicial tarda unos 5 minutos y el
      contenedor figura «unhealthy» mientras tanto. Esperar a «MySQL init
      process done» y a `ready for connections … port: 3306` en
      `docker compose logs -f sae-mysql`. Si se corta a mitad (bucle con
      «Cannot create redo log files»), apartar `sae-data/mysql-data-97` y
      volver a levantar.

- [x] **7. Importar** y verificar. **No levantar el backend antes de importar:**
      con la base vacía, su entrypoint aplica `0_init` y deja la migración
      marcada como fallida (P3018/P3009). Pasó en la migración del 10/12/2026;
      se resuelve borrando y recreando la base (sin datos todavía) e importando.

      ```sh
      docker exec -i sae-mysql sh -c 'exec mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < "$DUMP"
      docker exec sae-mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE" -e "SELECT VERSION(); SELECT COUNT(*) AS tablas FROM information_schema.tables WHERE table_schema = DATABASE(); SELECT COUNT(*) AS migraciones FROM _prisma_migrations; SELECT user, host, plugin FROM mysql.user"'
      ```

      Esperado: `9.7.x`, 68 tablas, 23 migraciones y `MYSQL_USER` con
      `caching_sha2_password`. Recrear acá los usuarios extra del paso 2.

- [x] **8. Levantar la aplicación.** El backend corre `prisma migrate deploy`
      al arrancar (no debería haber nada pendiente):

      ```sh
      docker compose up -d sae-backend sae-backup sae-frontend
      docker compose logs --tail 50 sae-backend
      ```

- [x] **9. Reinicio en frío.** Reiniciar MySQL y comprobar que la aplicación
      sigue respondiendo (prueba `allowPublicKeyRetrieval` en producción):

      ```sh
      docker compose restart sae-mysql
      docker compose ps sae-mysql      # esperar "healthy"
      curl -s http://localhost:3305/api/health
      ```

      Después, iniciar sesión en la aplicación y abrir Tesorería y Equipos.

- [x] **10. Backup con la imagen nueva:**

      ```sh
      docker exec sae-backup /backup.sh
      ls -lh sae-data/backup-data | tail -3
      docker compose logs --tail 20 sae-backup   # "Backup programado: 0 0 * * *"
      ```

- [ ] **11. Cierre.** Conservar `sae-data/mysql-data` y el volcado del paso 4 al
      menos 30 días. Confirmar `README.md` y `ESTADO-ACTUAL.md`.

**Vuelta atrás** (si falla algo entre los pasos 6 y 10): los datos de 8.0 no se
tocaron. Volver al commit anterior y levantar todo de nuevo:

```sh
docker compose down
git switch --detach "$(cat ~/sae-antes-de-mysql97.txt)"
docker compose up -d --build
```

Lo que se haya cargado en 9.7 después del paso 8 se pierde; para conservarlo,
volcarlo antes con `mysqldump` desde `sae-mysql` e importarlo en 8.0.

## Riesgos a confirmar

- Que Prisma 7.10 soporte 9.7 oficialmente: el CI con 9.7 lo valida. En el
  ensayo local, `migrate status` y `migrate diff` dieron sin diferencias.
- ~~Que el driver `mariadb` funcione con `caching_sha2_password` sin TLS después
  de reiniciar el servidor.~~ Resuelto con `allowPublicKeyRetrieval` (fase 2).
- ~~La imagen de backup nueva (`mysql:9.7` + `cronie`) no se construyó todavía:
  la primera prueba es el paso 10.~~ Probada en producción (paso 10).

## Fuentes

- [MySQL 9.7: rutas de actualización](https://dev.mysql.com/doc/refman/9.7/en/upgrade-paths.html)
- [Oracle: actualización de versión mayor](https://docs.oracle.com/en-us/iaas/mysql-database/doc/major-version-upgrade.html)
- [AWS: RDS para MySQL 9.7 LTS](https://aws.amazon.com/blogs/database/amazon-rds-for-mysql-lts-version-9-7-is-now-generally-available/)
- [Percona: novedades de MySQL 9](https://docs.percona.com/percona-server/9.7/whats-new-mysql-9.html)
