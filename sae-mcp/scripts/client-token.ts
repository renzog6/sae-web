import { randomBytes } from "node:crypto";
import { sha256Hex } from "../src/auth/clients.ts";

const name = process.argv[2];
if (!name) {
  console.error("Uso: npm run client:token -- <nombre-del-cliente>");
  process.exit(1);
}

const token = randomBytes(32).toString("base64url");
console.log(`Cliente: ${name}`);
console.log(`Token (se muestra una sola vez, guardalo en el agente): ${token}`);
console.log(`tokenSha256 (pegalo en clients.json): ${sha256Hex(token)}`);
