#!/bin/bash

# pathfile: sae-data/backup/backup.sh

# Descripción: Script para realizar backup de la base de datos MySQL y enviar notificaciones por correo electrónico
# Requiere: mysqldump, gzip, find, du, curl, date, mkdir, tee, hostname, file, mktemp
# Autor: Gorosito Renzo + AI
# Fecha: 2024-06-27
# Versión: 1.0 

# Usar variables de entorno proporcionadas por docker-compose.yml
DB_HOST=${DB_HOST}
DB_USER=${DB_USER}
DB_PASS=${MYSQL_ROOT_PASSWORD}
DB_NAME=${DB_NAME}
BACKUP_RETENTION_DAYS=${BACKUP_RETENTION_DAYS}

# Backup directory
BACKUP_DIR="/var/backups"

# Crear directorio de backup si no existe
mkdir -p "$BACKUP_DIR"

# Date format for the backup file
DATE=$(date +%Y%m%d%H%M%S)
BACKUP_FILE="$BACKUP_DIR/backup_$DATE.sql.gz"

# Log file
LOG_FILE="$BACKUP_DIR/backup_log.txt"

# Función para registrar mensajes
log_message() {
    echo "[$(date +"%Y-%m-%d %H:%M:%S")] $1" | tee -a "$LOG_FILE"
}

log_message "Iniciando backup de la base de datos $DB_NAME en $DB_HOST"

# mysqldump oficial de MySQL 9.7. Con SSL en modo PREFERRED (por defecto) el
# certificado autofirmado del servidor no se verifica, y caching_sha2_password
# funciona sin pedir la clave pública RSA.
# MYSQL_PWD evita pasar la contraseña por la línea de comandos.
# pipefail: si mysqldump falla, el backup falla aunque gzip termine bien.
set -o pipefail
if MYSQL_PWD="$DB_PASS" mysqldump --single-transaction --routines --triggers \
    --set-gtid-purged=OFF --no-tablespaces \
    -h "$DB_HOST" -u "$DB_USER" "$DB_NAME" | gzip > "$BACKUP_FILE"; then
    log_message "Backup completado exitosamente: $BACKUP_FILE"
else
    log_message "ERROR: Falló el backup de la base de datos"
    rm -f "$BACKUP_FILE"
    exit 1
fi

# Verificar si el archivo de backup existe
if [ -f "$BACKUP_FILE" ]; then
    log_message "Verificando tamaño del backup"
    BACKUP_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    
    # Eliminar backups antiguos
    log_message "Eliminando backups con más de $BACKUP_RETENTION_DAYS días"
    find "$BACKUP_DIR" -name "backup_*.sql.gz" -type f -mtime +"$BACKUP_RETENTION_DAYS" -delete
    
    # Contar archivos de backup restantes
    BACKUP_COUNT=$(find "$BACKUP_DIR" -name "backup_*.sql.gz" | wc -l)

    # Archivos subidos (no están en el dump). Va después del dump: así todo
    # registro del dump tiene su archivo en el snapshot.
    log_message "Iniciando backup de archivos"
    FILES_OUTPUT=$(FILES_BACKUP_DIR="${FILES_BACKUP_DIR:-$BACKUP_DIR/files}" /backup-files.sh 2>&1)
    FILES_STATUS=$?
    echo "$FILES_OUTPUT" | sed '$d' | tee -a "$LOG_FILE"
    FILES_SUMMARY=$(echo "$FILES_OUTPUT" | tail -n 1)
    log_message "$FILES_SUMMARY"
    
    # Configuración de correo electrónico desde variables de entorno
    MAIL_SENDER=${MAIL_SENDER}
    MAIL_RECEIVER=${MAIL_RECEIVER}
    MAIL_PASSWORD=${MAIL_PASSWORD}
    # Usar el servidor SMTP configurado en las variables de entorno
    MAIL_SERVER=${MAIL_SERVER}
    
    # Asunto y cuerpo del correo con más información
    TIMESTAMP=$(date +"%Y-%m-%d %H:%M:%S")
    HOSTNAME=$(hostname)
    SUBJECT="Backup SAE-Web - $TIMESTAMP"
    [ "$FILES_STATUS" -ne 0 ] && SUBJECT="ERROR archivos - $SUBJECT"
    BODY="Backup de la base de datos SAE-Web\n\nFecha: $TIMESTAMP\nServidor: $HOSTNAME\nBase de datos: $DB_NAME\nTamaño: $BACKUP_SIZE\nArchivo: $BACKUP_FILE\nTotal backups: $BACKUP_COUNT\n\n$FILES_SUMMARY"
    
    log_message "Enviando notificación por correo a $MAIL_RECEIVER"
    
    # Determinar el tipo MIME del archivo
    MIME_TYPE=$(file --mime-type "$BACKUP_FILE" | sed 's/.*: //')
    
    # Crear un archivo temporal para el correo con formato MIME
    TEMP_MAIL=$(mktemp)
    
    # Crear el correo con formato MIME adecuado
    {
        echo "From: $MAIL_SENDER"
        echo "To: $MAIL_RECEIVER"
        echo "Subject: $SUBJECT"
        echo "MIME-Version: 1.0"
        echo "Content-Type: text/plain"
        echo ""
        echo -e "$BODY"
    } > "$TEMP_MAIL"
    
    # Enviar correo sin adjunto (más simple y confiable)
    if curl --silent --show-error --url "$MAIL_SERVER" \
        --mail-from "$MAIL_SENDER" \
        --mail-rcpt "$MAIL_RECEIVER" \
        --user "$MAIL_SENDER:$MAIL_PASSWORD" \
        --upload-file "$TEMP_MAIL" \
        --insecure \
        --ssl; then
        log_message "Correo enviado exitosamente"
    else
        log_message "ERROR: No se pudo enviar el correo de notificación"
        log_message "Continuando con el proceso de backup a pesar del error de correo"
    fi
    
    # Eliminar archivo temporal
    rm -f "$TEMP_MAIL"
    
    if [ "$FILES_STATUS" -ne 0 ]; then
        log_message "ERROR: la base se respaldó, pero los archivos no"
        exit 1
    fi
    log_message "Proceso de backup completado exitosamente"
else
    log_message "ERROR: No se pudo crear el archivo de backup"
    exit 1
fi
