// filepath: prisma/import-companies.ts
// Importa empresas del sistema anterior desde prisma/seeds-data/companies-import.json.
// Por defecto es DRY-RUN (no escribe nada). Escribe sólo con --apply.
// Idempotente: la clave de cruce es el CUIT; reejecutar no duplica nada.
//
//   npm run import:companies                          -> dry-run
//   npm run import:companies -- --report out.json     -> dry-run + reporte JSON
//   npm run import:companies -- --apply               -> escribe
import "dotenv/config";
import * as fs from "fs";
import * as path from "path";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export interface ImportRow {
  code: string;
  name: string;
  businessName: string | null;
  cuit: string | null;
  ivaCondition: string | null;
  active: boolean;
  roles: string[];
  street: string | null;
  city: string | null;
  postalCode: string | null;
  province: string | null;
  emails: string[];
  phones: string[];
  notes: string | null;
}

export interface ParsedStreet {
  street: string;
  number: string | null;
}

type ContactKind = "EMAIL" | "PHONE";
interface ContactDraft {
  type: ContactKind;
  value: string;
  key: string;
}

interface CityRef {
  key: string; // `${provinciaNormalizada}|${ciudadNormalizada}`
  existingId: number | null;
}

interface AddressDraft {
  street: string | null;
  number: string | null;
  city: CityRef;
}

interface PlannedProvince {
  key: string;
  name: string;
  code: string;
}

interface PlannedCity {
  key: string;
  name: string;
  postalCode: string;
  provinceKey: string;
  provinceName: string;
}

// ---------------------------------------------------------------------------
// Funciones puras
// ---------------------------------------------------------------------------

/** Sin tildes, mayúsculas, espacios colapsados. */
export function normalizeText(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Valida formato XX-XXXXXXXX-X y dígito verificador. */
export function validateCuit(cuit: string | null | undefined): boolean {
  if (!cuit || !/^\d{2}-\d{8}-\d$/.test(cuit)) return false;
  const digits = cuit.replace(/-/g, "").split("").map(Number);
  const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce((acc, w, i) => acc + w * digits[i], 0);
  const rest = sum % 11;
  const expected = rest === 0 ? 0 : 11 - rest;
  if (expected === 10) return false;
  return expected === digits[10];
}

const EMAIL_REGEX = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;

/** Separa strings con varios mails (coma, punto y coma, espacios) y valida. */
export function splitEmails(values: string[]): {
  valid: string[];
  invalid: string[];
} {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const raw of values ?? []) {
    for (const part of String(raw ?? "").split(/[,;\s]+/)) {
      const email = part.trim();
      if (!email) continue;
      if (EMAIL_REGEX.test(email)) valid.push(email);
      else invalid.push(email);
    }
  }
  return { valid, invalid };
}

export function splitPhones(values: string[]): string[] {
  const out: string[] = [];
  for (const raw of values ?? []) {
    for (const part of String(raw ?? "").split(/[;,/]/)) {
      const phone = part.trim();
      if (phone) out.push(phone);
    }
  }
  return out;
}

/** Arma los contactos de una empresa, sin repetidos. */
export function buildContacts(
  emails: string[],
  phones: string[],
): { contacts: ContactDraft[]; invalidEmails: string[] } {
  const { valid, invalid } = splitEmails(emails);
  const seen = new Set<string>();
  const contacts: ContactDraft[] = [];
  for (const email of valid) {
    const key = contactKey("EMAIL", email);
    if (seen.has(key)) continue;
    seen.add(key);
    contacts.push({ type: "EMAIL", value: email, key });
  }
  for (const phone of splitPhones(phones)) {
    const key = contactKey("PHONE", phone);
    if (key === "PHONE|" || seen.has(key)) continue;
    seen.add(key);
    contacts.push({ type: "PHONE", value: phone, key });
  }
  return { contacts, invalidEmails: invalid };
}

export function contactKey(type: ContactKind | string, value: string): string {
  const v =
    type === "PHONE" ? value.replace(/\D/g, "") : value.trim().toLowerCase();
  return `${type}|${v}`;
}

const FILLER_STREET = /^CALLE FALSA\b/;

/**
 * Separa calle y número cuando el domicilio termina en número. Devuelve null
 * si no hay domicilio o es de relleno ("CALLE FALSA 1234").
 */
export function parseStreet(raw: string | null | undefined): ParsedStreet | null {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  if (FILLER_STREET.test(normalizeText(text))) return null;
  const match = /^(.*\S)\s+(\d{1,6})$/.exec(text);
  if (match && !/^\d+$/.test(match[1])) {
    // Un "0" final es "sin número" en el sistema anterior.
    return { street: match[1], number: Number(match[2]) === 0 ? null : match[2] };
  }
  return { street: text, number: null };
}

export const INFORMATION_MAX = 191;

/**
 * Arma `information` (VARCHAR(191)). La parte fija (código, IVA, roles) se
 * conserva entera; observaciones y domicilio se acortan con "…" si no entran.
 */
export function buildInformation(row: ImportRow, domicilio: string | null): string {
  const base = [`Importado del sistema anterior. Código: ${row.code}.`];
  if (row.ivaCondition) base.push(`IVA: ${row.ivaCondition}.`);
  if (row.roles?.length) base.push(`Roles: ${row.roles.join(", ")}.`);
  let text = base.join(" ");
  const extras: string[] = [];
  if (row.notes?.trim()) extras.push(`Observaciones: ${row.notes.trim()}`);
  if (domicilio) extras.push(`Domicilio: ${domicilio}`);
  for (const extra of extras) {
    const room = INFORMATION_MAX - text.length - 1; // 1 = espacio separador
    if (room < 2) break;
    const piece = extra.length <= room ? extra : `${extra.slice(0, room - 1)}…`;
    text += ` ${piece}`;
  }
  return text;
}

const CATEGORY_BY_ROLE: Array<{ role: string; category: string }> = [
  { role: "Transportista", category: "Transportista" },
  { role: "Corredor", category: "Corredor" },
  { role: "Arrendatario", category: "Arrendador" },
];

/** Nombre del rubro según los roles (prioridad: Transportista, Corredor, Arrendatario). */
export function categoryNameForRoles(roles: string[]): string | null {
  const set = new Set((roles ?? []).map(normalizeText));
  for (const { role, category } of CATEGORY_BY_ROLE) {
    if (set.has(normalizeText(role))) return category;
  }
  return null;
}

const CABA_PROVINCE_NAME = "Ciudad Autonoma de Buenos";
const PROVINCE_ALIASES: Record<string, string> = {
  CABA: CABA_PROVINCE_NAME,
  "CAPITAL FEDERAL": CABA_PROVINCE_NAME,
  "SANTA FE": "Santa Fe",
  CORDOBA: "Cordoba",
  TUCUMAN: "Tucuman",
};
const CABA_CITY_NAMES = new Set([
  "CABA",
  "CAPITAL FEDERAL",
  "CIUDAD AUTONOMA DE BUENOS AIRES",
  "CIUDAD DE BUENOS AIRES",
  "BUENOS AIRES",
]);

export function canonicalProvinceName(raw: string): string {
  return PROVINCE_ALIASES[normalizeText(raw)] ?? raw.trim();
}

export function pickProvinceCode(name: string, used: Set<string>): string {
  const letters = normalizeText(name).replace(/[^A-Z]/g, "");
  const candidates = [letters.slice(0, 2), letters.slice(0, 3)];
  for (let i = 1; i < 100; i++) candidates.push(`${letters.slice(0, 2)}${i}`);
  const usedUpper = new Set([...used].map((u) => u.toUpperCase()));
  const code = candidates.find((c) => c.length >= 2 && !usedUpper.has(c));
  if (!code) throw new Error(`No hay code libre para la provincia ${name}`);
  return code;
}

function sameText(a: string | null | undefined, b: string | null | undefined) {
  return normalizeText(a) === normalizeText(b);
}

// ---------------------------------------------------------------------------
// Resolución de provincias y ciudades
// ---------------------------------------------------------------------------

interface DbProvince {
  id: number;
  code: string;
  name: string;
  countryId: number;
}
interface DbCity {
  id: number;
  name: string;
  provinceId: number;
}

export class LocationResolver {
  private provincesByKey = new Map<string, DbProvince>();
  private citiesByKey = new Map<string, number>();
  private citiesByProvince = new Map<number, DbCity[]>();
  private usedCodes = new Set<string>();
  readonly plannedProvinces = new Map<string, PlannedProvince>();
  readonly plannedCities = new Map<string, PlannedCity>();
  readonly countryId: number;

  constructor(provinces: DbProvince[], cities: DbCity[]) {
    this.countryId = provinces[0]?.countryId;
    for (const p of provinces) {
      this.provincesByKey.set(normalizeText(p.name), p);
      this.usedCodes.add(p.code);
    }
    const provById = new Map(provinces.map((p) => [p.id, p]));
    for (const c of cities) {
      const prov = provById.get(c.provinceId);
      if (!prov) continue;
      const key = `${normalizeText(prov.name)}|${normalizeText(c.name)}`;
      if (!this.citiesByKey.has(key)) this.citiesByKey.set(key, c.id);
      const list = this.citiesByProvince.get(c.provinceId) ?? [];
      list.push(c);
      this.citiesByProvince.set(c.provinceId, list);
    }
  }

  resolve(
    provinceRaw: string,
    cityRaw: string,
    postalRaw: string | null,
  ): CityRef {
    const provinceName = canonicalProvinceName(provinceRaw).slice(0, 25);
    const provinceKey = normalizeText(provinceName);
    const dbProvince = this.provincesByKey.get(provinceKey);
    if (!dbProvince && !this.plannedProvinces.has(provinceKey)) {
      const code = pickProvinceCode(provinceName, this.usedCodes);
      this.usedCodes.add(code);
      this.plannedProvinces.set(provinceKey, {
        key: provinceKey,
        name: provinceName,
        code,
      });
    }

    const cityName = cityRaw.trim().slice(0, 50);
    let cityNorm = normalizeText(cityName);
    const isCaba = provinceKey === normalizeText(CABA_PROVINCE_NAME);
    if (isCaba && CABA_CITY_NAMES.has(cityNorm)) {
      cityNorm = "CABA";
      if (dbProvince) {
        const list = this.citiesByProvince.get(dbProvince.id) ?? [];
        const found = list.find((c) => CABA_CITY_NAMES.has(normalizeText(c.name)));
        if (found) {
          return {
            key: `${provinceKey}|${normalizeText(found.name)}`,
            existingId: found.id,
          };
        }
      }
    }

    const key = `${provinceKey}|${cityNorm}`;
    const existingId = this.citiesByKey.get(key) ?? null;
    if (existingId === null && !this.plannedCities.has(key)) {
      let postalCode = (postalRaw ?? "").trim();
      if (isCaba && cityNorm === "CABA" && (!postalCode || postalCode === "0000"))
        postalCode = "1000";
      else if (postalCode === "0000") postalCode = "";
      this.plannedCities.set(key, {
        key,
        name: isCaba && cityNorm === "CABA" ? "CABA" : cityName,
        postalCode,
        provinceKey,
        provinceName,
      });
    }
    return { key, existingId };
  }
}

// ---------------------------------------------------------------------------
// Planificación
// ---------------------------------------------------------------------------

interface ExistingCompany {
  id: number;
  cuit: string;
  name: string;
  businessName: string | null;
  information: string | null;
  businessCategories: Array<{ businessCategoryId: number }>;
  deletedAt: Date | null;
  addresses: Array<{ cityId: number; street: string | null; number: string | null }>;
  contacts: Array<{ contact: { type: string; value: string } }>;
}

interface CompanyPlan {
  action: "create" | "update";
  row: ImportRow;
  existingId?: number;
  data: {
    cuit?: string;
    name?: string;
    businessName?: string;
    information?: string;
    isActive?: boolean;
    businessCategoryId?: number;
  };
  address: AddressDraft | null;
  contacts: ContactDraft[];
}

interface Report {
  mode: "dry-run" | "apply";
  totalRows: number;
  toCreate: Array<{ code: string; name: string; cuit: string }>;
  toUpdate: Array<{ code: string; name: string; cuit: string; fills: string[] }>;
  unchanged: Array<{ code: string; name: string; cuit: string }>;
  skipped: Array<{ code: string; name: string; reason: string }>;
  softDeleted: Array<{ code: string; name: string; cuit: string }>;
  provincesToCreate: Array<{ name: string; code: string }>;
  citiesToCreate: Array<{ name: string; postalCode: string; province: string }>;
  addressesToCreate: number;
  contactsToCreate: number;
  invalidEmails: Array<{ code: string; name: string; value: string }>;
  missingCategories: Array<{ category: string; companies: number }>;
  withoutLocalityDomicile: number;
}

function emptyReport(mode: Report["mode"], totalRows: number): Report {
  return {
    mode,
    totalRows,
    toCreate: [],
    toUpdate: [],
    unchanged: [],
    skipped: [],
    softDeleted: [],
    provincesToCreate: [],
    citiesToCreate: [],
    addressesToCreate: 0,
    contactsToCreate: 0,
    invalidEmails: [],
    missingCategories: [],
    withoutLocalityDomicile: 0,
  };
}

export function planImport(
  rows: ImportRow[],
  existing: ExistingCompany[],
  categoryIdByName: Map<string, number>,
  resolver: LocationResolver,
  mode: Report["mode"],
): { plans: CompanyPlan[]; report: Report } {
  const report = emptyReport(mode, rows.length);
  const plans: CompanyPlan[] = [];
  const existingByCuit = new Map(existing.map((c) => [c.cuit, c]));
  const seenCuits = new Set<string>();
  const missingCategory = new Map<string, number>();

  for (const row of rows) {
    const ref = { code: row.code, name: row.name };
    if (!row.cuit) {
      report.skipped.push({ ...ref, reason: "Sin CUIT" });
      continue;
    }
    if (!validateCuit(row.cuit)) {
      report.skipped.push({ ...ref, reason: `CUIT inválido (${row.cuit})` });
      continue;
    }
    if (seenCuits.has(row.cuit)) {
      report.skipped.push({
        ...ref,
        reason: `CUIT duplicado en el archivo (${row.cuit})`,
      });
      continue;
    }
    seenCuits.add(row.cuit);

    const found = existingByCuit.get(row.cuit);
    if (found?.deletedAt) {
      report.softDeleted.push({ ...ref, cuit: row.cuit });
      continue;
    }

    // Contactos
    const { contacts, invalidEmails } = buildContacts(row.emails, row.phones);
    for (const value of invalidEmails) report.invalidEmails.push({ ...ref, value });

    // Rubro
    let categoryId: number | undefined;
    const categoryName = categoryNameForRoles(row.roles);
    if (categoryName) {
      categoryId = categoryIdByName.get(normalizeText(categoryName));
      if (categoryId === undefined) {
        missingCategory.set(categoryName, (missingCategory.get(categoryName) ?? 0) + 1);
      }
    }

    // Domicilio
    const parsed = parseStreet(row.street);
    const hasLocality = !!(row.city?.trim() && row.province?.trim());
    let address: AddressDraft | null = null;
    let domicilioText: string | null = null;
    if (hasLocality) {
      address = {
        street: parsed?.street ?? null,
        number: parsed?.number ?? null,
        city: resolver.resolve(row.province!, row.city!, row.postalCode),
      };
    } else if (parsed) {
      domicilioText = row.street!.trim();
      report.withoutLocalityDomicile++;
    }

    const information = buildInformation(row, domicilioText);
    const tooLong =
      (information.length > INFORMATION_MAX && `information (${information.length} > ${INFORMATION_MAX})`) ||
      (parsed && parsed.street.length > 191 && "calle > 191") ||
      (contacts.find((c) => c.value.length > 191) && "contacto > 191");
    if (tooLong) {
      report.skipped.push({ ...ref, reason: `Excede el largo de columna: ${tooLong}` });
      continue;
    }
    const businessName = (row.businessName?.trim() || row.name).slice(0, 255);

    if (!found) {
      plans.push({
        action: "create",
        row,
        data: {
          cuit: row.cuit,
          name: row.name.trim().slice(0, 255),
          businessName,
          information,
          isActive: row.active,
          ...(categoryId !== undefined ? { businessCategoryId: categoryId } : {}),
        },
        address,
        contacts,
      });
      continue;
    }

    // Existente: sólo completar vacíos.
    const data: CompanyPlan["data"] = {};
    const fills: string[] = [];
    if (!found.businessName?.trim()) {
      data.businessName = businessName;
      fills.push("businessName");
    }
    if (!found.information?.trim()) {
      data.information = information;
      fills.push("information");
    }
    if (found.businessCategories.length === 0 && categoryId !== undefined) {
      data.businessCategoryId = categoryId;
      fills.push("businessCategoryId");
    }
    let newAddress: AddressDraft | null = null;
    if (address) {
      const dup = found.addresses.some(
        (a) =>
          address!.city.existingId === a.cityId &&
          sameText(a.street, address!.street) &&
          sameText(a.number, address!.number),
      );
      if (!dup) {
        newAddress = address;
        fills.push("address");
      }
    }
    const have = new Set(
      found.contacts.map((l) => contactKey(l.contact.type, l.contact.value)),
    );
    const newContacts = contacts.filter((c) => !have.has(c.key));
    if (newContacts.length) fills.push(`contacts(${newContacts.length})`);

    if (fills.length === 0) {
      report.unchanged.push({ ...ref, cuit: row.cuit });
      continue;
    }
    plans.push({
      action: "update",
      row,
      existingId: found.id,
      data,
      address: newAddress,
      contacts: newContacts,
    });
  }

  for (const [category, companies] of missingCategory) {
    report.missingCategories.push({ category, companies });
  }
  for (const p of plans) {
    const ref = { code: p.row.code, name: p.row.name, cuit: p.row.cuit! };
    if (p.action === "create") report.toCreate.push(ref);
    else
      report.toUpdate.push({
        ...ref,
        fills: [
          ...Object.keys(p.data),
          ...(p.address ? ["address"] : []),
          ...(p.contacts.length ? [`contacts(${p.contacts.length})`] : []),
        ],
      });
    if (p.address) report.addressesToCreate++;
    report.contactsToCreate += p.contacts.length;
  }
  report.provincesToCreate = [...resolver.plannedProvinces.values()].map((p) => ({
    name: p.name,
    code: p.code,
  }));
  report.citiesToCreate = [...resolver.plannedCities.values()].map((c) => ({
    name: c.name,
    postalCode: c.postalCode,
    province: c.provinceName,
  }));
  return { plans, report };
}

// ---------------------------------------------------------------------------
// Ejecución
// ---------------------------------------------------------------------------

const BATCH_SIZE = 50;

function createPrisma() {
  const databaseUrl = new URL(process.env.DATABASE_URL!);
  return new PrismaClient({
    adapter: new PrismaMariaDb({
      host: databaseUrl.hostname,
      port: Number(databaseUrl.port || 3306),
      user: decodeURIComponent(databaseUrl.username),
      password: decodeURIComponent(databaseUrl.password),
      database: decodeURIComponent(databaseUrl.pathname.slice(1)),
      allowPublicKeyRetrieval: true,
    }),
  });
}

function contactsCreate(contacts: ContactDraft[]) {
  return contacts.map((c) => ({
    contact: { create: { type: c.type, value: c.value } },
  }));
}

async function applyPlan(
  prisma: PrismaClient,
  plans: CompanyPlan[],
  resolver: LocationResolver,
) {
  // 1) Provincias y ciudades primero.
  const cityIdByKey = new Map<string, number>();
  if (resolver.plannedProvinces.size || resolver.plannedCities.size) {
    await prisma.$transaction(
      async (tx) => {
        const provinceIdByKey = new Map<string, number>();
        for (const p of await tx.province.findMany({ select: { id: true, name: true } })) {
          provinceIdByKey.set(normalizeText(p.name), p.id);
        }
        for (const p of resolver.plannedProvinces.values()) {
          const created = await tx.province.create({
            data: { name: p.name, code: p.code, countryId: resolver.countryId },
          });
          provinceIdByKey.set(p.key, created.id);
        }
        for (const c of resolver.plannedCities.values()) {
          const provinceId = provinceIdByKey.get(c.provinceKey);
          const created = await tx.city.create({
            data: { name: c.name, postalCode: c.postalCode, provinceId },
          });
          cityIdByKey.set(c.key, created.id);
        }
      },
      { timeout: 120_000 },
    );
  }

  const cityId = (ref: CityRef) => ref.existingId ?? cityIdByKey.get(ref.key)!;

  // 2) Empresas por lotes.
  for (let i = 0; i < plans.length; i += BATCH_SIZE) {
    const batch = plans.slice(i, i + BATCH_SIZE);
    try {
    await prisma.$transaction(
      async (tx) => {
        for (const p of batch) {
          const addressData = p.address
            ? {
                street: p.address.street,
                number: p.address.number,
                cityId: cityId(p.address.city),
              }
            : null;
          if (p.action === "create") {
            await tx.company.create({
              data: {
                cuit: p.data.cuit!,
                name: p.data.name!,
                businessName: p.data.businessName,
                information: p.data.information,
                isActive: p.data.isActive,
                ...(p.data.businessCategoryId !== undefined
                  ? {
                      businessCategories: {
                        create: [{ businessCategoryId: p.data.businessCategoryId }],
                      },
                    }
                  : {}),
                ...(addressData ? { addresses: { create: [addressData] } } : {}),
                ...(p.contacts.length
                  ? { contacts: { create: contactsCreate(p.contacts) } }
                  : {}),
              },
            });
          } else {
            const { businessCategoryId: fillCategoryId, ...rest } = p.data;
            await tx.company.update({
              where: { id: p.existingId },
              data: {
                ...rest,
                ...(fillCategoryId !== undefined
                  ? {
                      businessCategories: {
                        create: [{ businessCategoryId: fillCategoryId }],
                      },
                    }
                  : {}),
                ...(addressData ? { addresses: { create: [addressData] } } : {}),
                ...(p.contacts.length
                  ? { contacts: { create: contactsCreate(p.contacts) } }
                  : {}),
              },
            });
          }
        }
      },
      { timeout: 120_000 },
    );
    } catch (e) {
      console.error(
        `Falló el lote ${Math.floor(i / BATCH_SIZE) + 1} (empresas ${i + 1}-${i + batch.length} de ${plans.length}):`,
      );
      batch.forEach((p) => console.error(`  [${p.row.code}] ${p.row.name}`));
      throw e;
    }
    console.log(`  lote ${Math.floor(i / BATCH_SIZE) + 1}: ${Math.min(i + BATCH_SIZE, plans.length)}/${plans.length}`);
  }
}

function printReport(r: Report) {
  const line = (s = "") => console.log(s);
  line(`\n=== Importación de empresas (${r.mode.toUpperCase()}) ===`);
  line(`Filas en el archivo:      ${r.totalRows}`);
  line(`Empresas a crear:         ${r.toCreate.length}`);
  line(`Empresas a actualizar:    ${r.toUpdate.length}`);
  line(`Existentes sin cambios:   ${r.unchanged.length}`);
  line(`Existentes eliminadas:    ${r.softDeleted.length} (no se tocan)`);
  line(`Omitidas:                 ${r.skipped.length}`);
  line(`Provincias a crear:       ${r.provincesToCreate.length}`);
  line(`Ciudades a crear:         ${r.citiesToCreate.length}`);
  line(`Direcciones a crear:      ${r.addressesToCreate}`);
  line(`Contactos a crear:        ${r.contactsToCreate}`);
  line(`Mails inválidos:          ${r.invalidEmails.length}`);
  line(`Domicilio sin localidad (queda en information): ${r.withoutLocalityDomicile}`);
  if (r.skipped.length) {
    line("\nOmitidas:");
    r.skipped.forEach((s) => line(`  [${s.code}] ${s.name} -> ${s.reason}`));
  }
  if (r.softDeleted.length) {
    line("\nExistentes eliminadas (soft-delete), sin tocar:");
    r.softDeleted.forEach((s) => line(`  [${s.code}] ${s.name} (${s.cuit})`));
  }
  if (r.toUpdate.length) {
    line("\nA actualizar:");
    r.toUpdate.forEach((s) => line(`  [${s.code}] ${s.name}: ${s.fills.join(", ")}`));
  }
  if (r.provincesToCreate.length) {
    line("\nProvincias a crear:");
    r.provincesToCreate.forEach((p) => line(`  ${p.name} (code ${p.code})`));
  }
  if (r.citiesToCreate.length) {
    line("\nCiudades a crear:");
    r.citiesToCreate.forEach((c) =>
      line(`  ${c.name} | CP ${c.postalCode || "(vacío)"} | ${c.province}`),
    );
  }
  if (r.invalidEmails.length) {
    line("\nMails inválidos descartados:");
    r.invalidEmails.forEach((e) => line(`  [${e.code}] ${e.name}: ${e.value}`));
  }
  if (r.missingCategories.length) {
    line("\nRubros que no existen en la base (no se crean):");
    r.missingCategories.forEach((m) => line(`  ${m.category}: ${m.companies} empresas`));
  }
  line();
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const reportIdx = args.indexOf("--report");
  const reportPath = reportIdx >= 0 ? args[reportIdx + 1] : undefined;
  if (reportIdx >= 0 && (!reportPath || reportPath.startsWith("--"))) {
    throw new Error("--report requiere una ruta de archivo");
  }

  const dataFile = path.join(__dirname, "seeds-data", "companies-import.json");
  if (!fs.existsSync(dataFile)) {
    throw new Error(
      `No existe ${dataFile}. El archivo no se versiona (seeds-data está en .gitignore): copialo antes de correr el import.`,
    );
  }
  const rows: ImportRow[] = JSON.parse(fs.readFileSync(dataFile, "utf8"));

  const prisma = createPrisma();
  try {
    const [provinces, cities, existing, categories] = await Promise.all([
      prisma.province.findMany(),
      prisma.city.findMany({ select: { id: true, name: true, provinceId: true } }),
      prisma.company.findMany({
        select: {
          id: true,
          cuit: true,
          name: true,
          businessName: true,
          information: true,
          businessCategories: { select: { businessCategoryId: true } },
          deletedAt: true,
          addresses: { select: { cityId: true, street: true, number: true } },
          contacts: { select: { contact: { select: { type: true, value: true } } } },
        },
      }),
      prisma.businessCategory.findMany({
        where: { deletedAt: null },
        select: { id: true, name: true },
      }),
    ]);

    const resolver = new LocationResolver(provinces, cities);
    const categoryIdByName = new Map(
      categories.map((c) => [normalizeText(c.name), c.id]),
    );
    const { plans, report } = planImport(
      rows,
      existing,
      categoryIdByName,
      resolver,
      apply ? "apply" : "dry-run",
    );

    printReport(report);
    if (reportPath) {
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), "utf8");
      console.log(`Reporte JSON escrito en ${reportPath}`);
    }

    if (!apply) {
      console.log("DRY-RUN: no se escribió nada. Usá --apply para importar.");
      return;
    }
    console.log("Aplicando cambios...");
    await applyPlan(prisma, plans, resolver);
    console.log("Importación terminada.");
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error("Import companies failed:", e);
    process.exit(1);
  });
}
