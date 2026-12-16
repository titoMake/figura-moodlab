/**
 * Kleine UI-freie Hilfsfunktionen ohne globale Abhaengigkeiten.
 */

/** Tiefenklon fuer JSON-artige Modellwerte (Objekte/Arrays/Primitive). */
export function deepClone<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => deepClone(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = deepClone(item);
    }
    return out as T;
  }
  return value;
}
