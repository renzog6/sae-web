# Dockerfile para SAE-Backup
# path: sae-data/backup/Dockerfile
#
# Se basa en la imagen oficial de MySQL para usar el mysqldump de la misma
# versión que el servidor. El cliente de Alpine es el de MariaDB y no es
# compatible con MySQL 9 (opciones como --ssl-mode, caching_sha2_password).
FROM mysql:9.7

LABEL maintainer="admin@rcmsa.ar"
LABEL description="Servicio de backup para la base de datos MySQL de SAE-Web"

# cronie: cron; file, findutils, gzip, hostname: los usa backup.sh.
# backup-files.sh usa sólo coreutils y findutils.
# curl-minimal sólo si la imagen no trae curl.
RUN microdnf install -y cronie file findutils gzip hostname tzdata && \
    (command -v curl >/dev/null || microdnf install -y curl-minimal) && \
    microdnf clean all

RUN mkdir -p /var/backups && chmod 777 /var/backups

ENV DB_HOST="sae-mysql" \
    DB_USER="root" \
    DB_NAME="sae_web" \
    BACKUP_SCHEDULE="0 0 * * *" \
    BACKUP_RETENTION_DAYS=7 \
    FILES_SOURCE="/data/storage/uploads" \
    TZ="America/Argentina/Buenos_Aires"

COPY backup.sh /backup.sh
COPY backup-files.sh /backup-files.sh
COPY start.sh /start.sh
RUN chmod +x /backup.sh /backup-files.sh /start.sh

# La imagen de MySQL arranca el servidor por defecto: acá sólo corre cron.
ENTRYPOINT ["/start.sh"]
CMD []
