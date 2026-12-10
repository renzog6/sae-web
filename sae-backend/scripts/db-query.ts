// filepath: scripts/db-query.ts
// Consulta de SOLO LECTURA a la base de desarrollo (para agentes y depuración).
//
//   npx tsx scripts/db-query.ts "SELECT id, name FROM equipments LIMIT 5"
//   npx tsx scripts/db-query.ts --json "SHOW CREATE TABLE tire_events"
//
// Sólo acepta una sentencia SELECT / SHOW / DESCRIBE / EXPLAIN / WITH y la
// ejecuta dentro de una transacción READ ONLY que siempre se revierte.
import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

const args = process.argv.slice(2);
const asJson = args.includes("--json");
const sql = args.filter((a) => a !== "--json").join(" ").trim().replace(/;\s*$/, "");

if (!sql) {
  console.error('Uso: npx tsx scripts/db-query.ts [--json] "SELECT ..."');
  process.exit(1);
}
if (!/^(select|show|describe|desc|explain|with)\b/i.test(sql) || sql.includes(";")) {
  console.error("Sólo se permite una sentencia de lectura (SELECT/SHOW/DESCRIBE/EXPLAIN/WITH).");
  process.exit(1);
}

const url = new URL(process.env.DATABASE_URL!);
const prisma = new PrismaClient({
  adapter: new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    allowPublicKeyRetrieval: true,
  }),
});

class Rollback extends Error {}

const toPlain = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value, (_k, v) => (typeof v === "bigint" ? Number(v) : v))
  );

async function main() {
  let rows: unknown[] = [];
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET SESSION TRANSACTION READ ONLY");
      rows = toPlain(await tx.$queryRawUnsafe(sql));
      throw new Rollback();
    });
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
  } finally {
    await prisma
      .$executeRawUnsafe("SET SESSION TRANSACTION READ WRITE")
      .catch(() => undefined);
  }
  if (asJson) console.log(JSON.stringify(rows, null, 2));
  else console.table(rows);
  console.log(`${rows.length} fila(s)`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
