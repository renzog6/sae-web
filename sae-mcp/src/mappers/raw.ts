/** Respuestas crudas de la API: el openapi.json no describe bien los esquemas de salida. */
export type Raw = any;

export function arrayOf(value: Raw): Raw[] {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value.data)) return value.data;
  return [];
}

/** Quita claves con valor null/undefined para respuestas más chicas. */
export function compact<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && v !== undefined && v !== "") out[k] = v;
  }
  return out as Partial<T>;
}

export function ref(entity: Raw, label = "nombre"): Record<string, unknown> | undefined {
  if (!entity) return undefined;
  return { id: entity.id, [label]: entity.name ?? entity.businessName };
}
