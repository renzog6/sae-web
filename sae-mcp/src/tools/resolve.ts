import { ToolInputError } from "./common.js";

export interface Candidate {
  id: number;
  label: string;
}

export type Resolution<T> =
  | { kind: "found"; id: number; item?: T }
  | { kind: "many"; total: number; candidates: Candidate[] };

export const MAX_CANDIDATES = 10;

/**
 * Resuelve "id o texto": exactamente uno de los dos. Con texto busca; 0 → error
 * "no encontrado", 1 → ese registro, 2 o más → candidatos para elegir por id.
 */
export async function resolveByIdOrText<T>(opts: {
  entity: string;
  id?: number;
  q?: string;
  search: (q: string) => Promise<{ items: T[]; total: number }>;
  candidate: (item: T) => Candidate;
  /** Textos (código, patente, legajo, nombre) para preferir una coincidencia exacta entre varias. */
  exactKeys?: (item: T) => (string | null | undefined)[];
}): Promise<Resolution<T>> {
  const q = opts.q?.trim();
  const hasId = opts.id !== undefined;
  const hasQ = !!q;
  if (hasId && hasQ) throw new ToolInputError(`Indicá "id" o "q", no los dos.`);
  if (!hasId && !hasQ) throw new ToolInputError(`Falta indicar "id" o "q" (texto para buscar ${opts.entity}).`);
  if (hasId) return { kind: "found", id: opts.id! };

  const { items, total } = await opts.search(q!);
  if (items.length === 0) throw new ToolInputError(`No se encontró ${opts.entity} para "${q}".`);
  if (items.length === 1 && total <= 1) {
    const item = items[0] as T;
    return { kind: "found", id: opts.candidate(item).id, item };
  }
  if (opts.exactKeys) {
    const norm = (s: string) => s.trim().toLowerCase();
    const exact = items.filter((it) => opts.exactKeys!(it).some((k) => typeof k === "string" && norm(k) === norm(q!)));
    if (exact.length === 1) {
      const item = exact[0] as T;
      return { kind: "found", id: opts.candidate(item).id, item };
    }
  }
  return { kind: "many", total: Math.max(total, items.length), candidates: items.slice(0, MAX_CANDIDATES).map(opts.candidate) };
}

/** Respuesta para varias coincidencias: el agente elige por id. */
export function manyResult(entity: string, q: string | undefined, r: Extract<Resolution<unknown>, { kind: "many" }>) {
  return {
    mensaje: `Hay ${r.total} coincidencias de ${entity}${q ? ` para "${q}"` : ""}. Elegí una y volvé a llamar a la herramienta con "id".`,
    candidatos: r.candidates.map((c) => ({ id: c.id, descripcion: c.label })),
    ...(r.total > r.candidates.length ? { aviso: `Se muestran ${r.candidates.length} de ${r.total}; afiná el texto de búsqueda.` } : {}),
  };
}
