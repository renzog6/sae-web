#!/bin/bash
# pathfile: sae-data/backup/backup-files.sh
#
# Copia de los archivos subidos a SAE (STORAGE_ROOT del backend).
#
# Cada corrida crea un snapshot completo en $FILES_BACKUP_DIR/<YYYYmmddHHMMSS>/
# que es un espejo de la carpeta de origen (sin temp/). Los archivos que no
# cambiaron desde el snapshot anterior se enlazan con hardlinks: ocupan lugar
# una sola vez, y cada snapshot se puede restaurar copiándolo tal cual.
# Como el backend nunca sobrescribe un archivo (nombres UUID), comparar ruta y
# tamaño alcanza para decidir si se reutiliza.
#
# Sólo usa coreutils y findutils (sin rsync).
#
# Variables:
#   FILES_SOURCE          carpeta de origen (default /data/storage/uploads)
#   FILES_BACKUP_DIR      destino de los snapshots (default /var/backups/files)
#   FILES_RETENTION_DAYS  días de snapshots a conservar (default
#                         BACKUP_RETENTION_DAYS o 7); el último nunca se borra
#
# Salida: la última línea es un resumen para el correo.
# Códigos: 0 bien, 1 error, 2 no existe el origen.
set -uo pipefail

FILES_SOURCE="${FILES_SOURCE:-/data/storage/uploads}"
FILES_BACKUP_DIR="${FILES_BACKUP_DIR:-/var/backups/files}"
FILES_RETENTION_DAYS="${FILES_RETENTION_DAYS:-${BACKUP_RETENTION_DAYS:-7}}"

log() { echo "[$(date +"%Y-%m-%d %H:%M:%S")] [archivos] $1"; }

if [ ! -d "$FILES_SOURCE" ]; then
    log "ERROR: no existe la carpeta de origen $FILES_SOURCE"
    echo "Archivos: NO RESPALDADOS (no existe $FILES_SOURCE)"
    exit 2
fi

mkdir -p "$FILES_BACKUP_DIR" || exit 1

STAMP=$(date +%Y%m%d%H%M%S)
SNAPSHOT="$FILES_BACKUP_DIR/$STAMP"
PARTIAL="$SNAPSHOT.partial"
PREVIOUS=""
if [ -f "$FILES_BACKUP_DIR/LATEST" ]; then
    PREVIOUS="$FILES_BACKUP_DIR/$(cat "$FILES_BACKUP_DIR/LATEST")"
    [ -d "$PREVIOUS" ] || PREVIOUS=""
fi

# Restos de una corrida interrumpida.
find "$FILES_BACKUP_DIR" -maxdepth 1 -name '*.partial' -type d -exec rm -rf {} +

log "Origen: $FILES_SOURCE"
log "Snapshot: $SNAPSHOT${PREVIOUS:+ (base: $(basename "$PREVIOUS"))}"
mkdir -p "$PARTIAL" || exit 1

linked=0
copied=0
failed=0
while IFS= read -r -d '' file; do
    rel="${file#"$FILES_SOURCE"/}"
    dest="$PARTIAL/$rel"
    mkdir -p "$(dirname "$dest")"
    prev="${PREVIOUS:+$PREVIOUS/$rel}"
    if [ -n "$prev" ] && [ -f "$prev" ] &&
        [ "$(stat -c %s "$prev")" = "$(stat -c %s "$file")" ] &&
        ln "$prev" "$dest" 2>/dev/null; then
        linked=$((linked + 1))
    elif cp -p "$file" "$dest"; then
        copied=$((copied + 1))
    else
        log "ERROR: no se pudo copiar $rel"
        failed=$((failed + 1))
    fi
done < <(find "$FILES_SOURCE" -path "$FILES_SOURCE/temp" -prune -o -type f -print0)

if [ "$failed" -gt 0 ]; then
    log "ERROR: fallaron $failed archivos; se descarta el snapshot"
    rm -rf "$PARTIAL"
    echo "Archivos: ERROR ($failed sin copiar)"
    exit 1
fi

mv "$PARTIAL" "$SNAPSHOT" || exit 1
echo "$STAMP" > "$FILES_BACKUP_DIR/LATEST.tmp" && mv "$FILES_BACKUP_DIR/LATEST.tmp" "$FILES_BACKUP_DIR/LATEST"

total=$((linked + copied))
size=$(du -sh "$SNAPSHOT" 2>/dev/null | cut -f1)
log "Snapshot listo: $total archivos ($copied nuevos, $linked sin cambios)"

# Retención por fecha del nombre; el snapshot recién creado nunca se borra.
CUTOFF=$(date -d "-${FILES_RETENTION_DAYS} days" +%Y%m%d%H%M%S)
removed=0
for dir in "$FILES_BACKUP_DIR"/[0-9]*; do
    [ -d "$dir" ] || continue
    name=$(basename "$dir")
    [[ "$name" =~ ^[0-9]{14}$ ]] || continue
    if [ "$name" != "$STAMP" ] && [ "$name" \< "$CUTOFF" ]; then
        rm -rf "$dir" && removed=$((removed + 1))
    fi
done
[ "$removed" -gt 0 ] && log "Snapshots borrados por retención ($FILES_RETENTION_DAYS días): $removed"
snapshots=$(find "$FILES_BACKUP_DIR" -maxdepth 1 -type d -regextype posix-extended -regex '.*/[0-9]{14}' | wc -l)

echo "Archivos: $total ($copied nuevos), snapshot $STAMP, $size; $snapshots snapshots"
exit 0
