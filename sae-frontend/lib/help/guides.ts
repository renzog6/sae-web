// filepath: sae-frontend/lib/help/guides.ts
// Sólo para componentes de servidor: lee archivos del disco.
import fs from "node:fs";
import path from "node:path";
import { helpModules, type HelpModuleId } from "./modules";

/**
 * Guías de ayuda: un archivo Markdown por guía en `content/help/`.
 * Se leen al compilar (las páginas de ayuda son estáticas), así que agregar o
 * corregir una guía es editar su `.md` y volver a desplegar.
 *
 * Cada archivo empieza con un encabezado simple:
 *
 * ---
 * title: Cómo cargar un empleado
 * description: Alta de un empleado nuevo y los datos que se completan después.
 * module: personal
 * order: 1
 * ---
 */

const HELP_DIR = path.join(process.cwd(), "content", "help");

export interface HelpGuideMeta {
  slug: string;
  title: string;
  description: string;
  module: HelpModuleId;
  order: number;
}

export interface HelpGuide extends HelpGuideMeta {
  /** Cuerpo en Markdown, sin el encabezado */
  body: string;
}

function parseFrontmatter(raw: string): { data: Record<string, string>; body: string } {
  const match = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { data: {}, body: raw };
  const data: Record<string, string> = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    data[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return { data, body: raw.slice(match[0].length) };
}

function readGuide(slug: string): HelpGuide {
  const raw = fs.readFileSync(path.join(HELP_DIR, `${slug}.md`), "utf8");
  const { data, body } = parseFrontmatter(raw);
  const moduleId = (data.module ?? "") as HelpModuleId;
  if (!helpModules.some((m) => m.id === moduleId)) {
    throw new Error(`Guía de ayuda «${slug}»: módulo desconocido «${data.module}»`);
  }
  return {
    slug,
    title: data.title || slug,
    description: data.description ?? "",
    module: moduleId,
    order: Number(data.order) || 99,
    body,
  };
}

/** Todas las guías, ordenadas por módulo y por `order` */
export function getAllGuides(): HelpGuideMeta[] {
  const moduleOrder = helpModules.map((m) => m.id);
  return fs
    .readdirSync(HELP_DIR)
    .filter((file) => file.endsWith(".md"))
    .map((file): HelpGuideMeta => {
      const { slug, title, description, module, order } = readGuide(file.replace(/\.md$/, ""));
      return { slug, title, description, module, order };
    })
    .sort(
      (a, b) =>
        moduleOrder.indexOf(a.module) - moduleOrder.indexOf(b.module) ||
        a.order - b.order ||
        a.title.localeCompare(b.title, "es"),
    );
}

/** Una guía por slug; `null` si no existe */
export function getGuide(slug: string): HelpGuide | null {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  if (!fs.existsSync(path.join(HELP_DIR, `${slug}.md`))) return null;
  return readGuide(slug);
}
