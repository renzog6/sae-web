// filepath: sae-backend/scripts/storage-check.ts
/**
 * Compara los archivos registrados en `server_files` con lo que hay en
 * STORAGE_ROOT. Sólo lee, salvo `--clean-temp`.
 *
 *   npm run storage:check                  # reporte
 *   npm run storage:check -- --hash        # además verifica el sha256
 *   npm run storage:check -- --clean-temp  # borra subidas temporales de más de 1 día
 *
 * Sirve después de restaurar un backup: un registro sin archivo es grave
 * (código de salida 1); un archivo sin registro es basura que se puede limpiar.
 */
import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { createHash } from "crypto";
import { createReadStream } from "fs";
import { readdir, rm, stat } from "fs/promises";
import { join, relative, sep } from "path";
import { PrismaClient } from "../generated/prisma/client";
import { getStorageRoot } from "../src/server-files/storage/storage-root";

const args = new Set(process.argv.slice(2));
const CHECK_HASH = args.has("--hash");
const CLEAN_TEMP = args.has("--clean-temp");
const TEMP_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const databaseUrl = new URL(process.env.DATABASE_URL!);
const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: databaseUrl.hostname,
    port: Number(databaseUrl.port || 3306),
    user: decodeURIComponent(databaseUrl.username),
    password: decodeURIComponent(databaseUrl.password),
    database: decodeURIComponent(databaseUrl.pathname.slice(1)),
    allowPublicKeyRetrieval: true,
  }),
});

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else if (entry.isFile()) files.push(full);
  }
  return files;
}

const sha256 = (path: string) =>
  new Promise<string>((resolve, reject) => {
    const hash = createHash("sha256");
    createReadStream(path)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolve(hash.digest("hex")));
  });

async function main() {
  const root = getStorageRoot();
  const tempDir = join(root, "temp");
  console.log(`STORAGE_ROOT: ${root}\n`);

  const records = await prisma.serverFile.findMany({
    select: {
      id: true,
      filename: true,
      storageKey: true,
      size: true,
      sha256: true,
      isActive: true,
    },
  });

  const allFiles = await walk(root);
  const tempFiles = allFiles.filter((f) => f.startsWith(tempDir + sep));
  const storedFiles = new Set(
    allFiles
      .filter((f) => !f.startsWith(tempDir + sep))
      .map((f) => relative(root, f).split(sep).join("/")),
  );

  const missing: typeof records = [];
  const sizeMismatch: typeof records = [];
  const hashMismatch: typeof records = [];
  const referenced = new Set<string>();

  for (const record of records) {
    const key = record.storageKey.replace(/\\/g, "/");
    referenced.add(key);
    if (!storedFiles.has(key)) {
      missing.push(record);
      continue;
    }
    const fullPath = join(root, key);
    const { size } = await stat(fullPath);
    if (size !== record.size) sizeMismatch.push(record);
    if (CHECK_HASH && record.sha256 && (await sha256(fullPath)) !== record.sha256) {
      hashMismatch.push(record);
    }
  }

  const orphans = [...storedFiles].filter((key) => !referenced.has(key));
  const now = Date.now();
  const staleTemp: string[] = [];
  for (const file of tempFiles) {
    if (now - (await stat(file)).mtimeMs > TEMP_MAX_AGE_MS) staleTemp.push(file);
  }

  const active = records.filter((r) => r.isActive).length;
  console.log(
    `Registros: ${records.length} (${active} activos). Archivos en disco: ${storedFiles.size}. Temporales: ${tempFiles.length}.\n`,
  );

  const report = (title: string, lines: string[]) => {
    console.log(`${title}: ${lines.length}`);
    lines.forEach((line) => console.log(`  - ${line}`));
  };

  report(
    "Registros sin archivo (grave)",
    missing.map(
      (r) => `#${r.id} ${r.filename} → ${r.storageKey}${r.isActive ? "" : " (borrado lógico)"}`,
    ),
  );
  report(
    "Tamaño distinto al registrado",
    sizeMismatch.map((r) => `#${r.id} ${r.filename} → ${r.storageKey}`),
  );
  if (CHECK_HASH) {
    report(
      "Hash distinto al registrado",
      hashMismatch.map((r) => `#${r.id} ${r.filename} → ${r.storageKey}`),
    );
  }
  report("Archivos sin registro", orphans);
  report(
    "Temporales de más de 1 día",
    staleTemp.map((f) => relative(root, f)),
  );

  if (CLEAN_TEMP && staleTemp.length > 0) {
    await Promise.all(staleTemp.map((f) => rm(f, { force: true })));
    console.log(`\nSe borraron ${staleTemp.length} temporales.`);
  }

  const failed =
    missing.length > 0 || sizeMismatch.length > 0 || hashMismatch.length > 0;
  process.exitCode = failed ? 1 : 0;
}

main()
  .catch((err) => {
    console.error("storage-check falló:", err);
    process.exitCode = 2;
  })
  .finally(() => prisma.$disconnect());
