#!/bin/bash
# pathfile: sae-data/backup/start.sh
#
# Programa backup.sh con cron y deja cron en primer plano.
# cronie no pasa el entorno del contenedor a los trabajos: se guarda en un
# archivo que sólo lee root y el trabajo lo carga antes de correr.
set -euo pipefail

ENV_FILE=/etc/sae-backup.env
umask 077
export -p | grep -E ' (DB_[A-Z_]+|MYSQL_ROOT_PASSWORD|BACKUP_[A-Z_]+|FILES_[A-Z_]+|MAIL_[A-Z_]+|TZ)=' > "$ENV_FILE"

# Salida del backup al log del contenedor (stdout del proceso 1).
cat > /etc/cron.d/sae-backup <<EOF
SHELL=/bin/bash
${BACKUP_SCHEDULE} root . ${ENV_FILE}; /backup.sh >> /proc/1/fd/1 2>&1
EOF
chmod 0644 /etc/cron.d/sae-backup

echo "Backup programado: ${BACKUP_SCHEDULE} (TZ=${TZ:-UTC})"
exec crond -n
