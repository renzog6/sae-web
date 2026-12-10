// filepath: prisma/seed-axle-templates.ts
// Siembra sólo las plantillas de ejes (idempotente), sin tocar el resto de datos.
import "dotenv/config";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { seedAxleTemplates } from "./seeds/axle-templates";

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

seedAxleTemplates(prisma)
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error("💥 Axle templates seed failed:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
