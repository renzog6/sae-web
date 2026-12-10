// filepath: sae-backend/src/prisma/prisma.service.ts
import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from "@nestjs/common";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../../generated/prisma/client";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const databaseUrl = new URL(process.env.DATABASE_URL!);
    const adapter = new PrismaMariaDb({
      host: databaseUrl.hostname,
      port: Number(databaseUrl.port || 3306),
      user: decodeURIComponent(databaseUrl.username),
      password: decodeURIComponent(databaseUrl.password),
      database: decodeURIComponent(databaseUrl.pathname.slice(1)),
      // MySQL 9 sólo acepta caching_sha2_password. Sin TLS, el primer login
      // tras reiniciar el servidor necesita su clave pública RSA; sin esta
      // opción falla con ER_CANNOT_RETRIEVE_RSA_KEY.
      allowPublicKeyRetrieval: true,
    });

    super({
      adapter,
      log: [
        { emit: "event", level: "query" },
        { emit: "stdout", level: "info" },
        { emit: "stdout", level: "warn" },
        { emit: "stdout", level: "error" },
      ],
    });

    // Query logging is handled by Prisma's built-in logging configuration above
  }

  async onModuleInit() {
    this.logger.log("Connecting to database...");
    await this.$connect();
    this.logger.log("Connected to database");
  }

  async onModuleDestroy() {
    this.logger.log("Disconnecting from database...");
    await this.$disconnect();
    this.logger.log("Disconnected from database");
  }

  async cleanDatabase() {
    // Only allow in development or test environments
    if (process.env.NODE_ENV === "production") {
      throw new Error("Database cleaning is not allowed in production");
    }

    // Add database cleaning logic for testing if needed
    // This should be implemented carefully to avoid data loss
  }
}
