/**
 * Validierung fuer numerische Eingabefelder (Keyframe-Inspektor) — REV-017.
 *
 * Leere oder ueberlaufende Eingaben duerfen NIEMALS still auf 0 coerce werden
 * (`Number('') === 0`): jede Ablehnung liefert eine echte, lesbare
 * Fehlermeldung, damit die UI sie am Feld anzeigen kann, OHne bestehende
 * Keyframe-Daten anzufassen.
 */

/** Grosse Achsenwerte sind Modell-technisch sinnfrei und verhindern Overflow. */
export const KEYFRAME_VALUE_LIMIT = 1_000_000;

export type NumberParseResult = { ok: true; value: number } | { ok: false; error: string };

export interface ParseOptions {
  /** Bezeichner fuer die Fehlermeldung, z.B. 'Wert "abc"' oder 'Zeit'. */
  label?: string;
  /** Inklusive Obergrenze (z.B. Clip-Dauer fuer Zeiten). */
  max?: number;
  /** Inklusive Untergrenze (Default: -KEYFRAME_VALUE_LIMIT). */
  min?: number;
}

/**
 * Parst eine Nutzereingabe aus einem number-input zu einer endlichen Zahl.
 * Dezimalkomma wird akzeptiert. Alles andere wird MIT Begruendung abgelehnt:
 *  - leerer String (browserseitig u.a. beim Overflow '1e999' entstanden)
 *  - nicht numerische Zeichenketten / NaN
 *  - Zahlen ausserhalb des zulaessigen Bereichs
 */
export function parseKeyframeNumber(raw: string, options: ParseOptions = {}): NumberParseResult {
  const label = options.label ?? 'Wert';
  const min = options.min ?? -KEYFRAME_VALUE_LIMIT;
  const max = options.max ?? KEYFRAME_VALUE_LIMIT;
  const text = raw.trim().replace(',', '.');
  if (text === '') {
    return { ok: false, error: `${label} ist keine Zahl — leere Eingabe wird abgelehnt.` };
  }
  const value = Number(text);
  if (!Number.isFinite(value)) {
    return { ok: false, error: `${label} "${raw}" ist keine Zahl oder zu gross (nicht endlich).` };
  }
  if (value > max) {
    return {
      ok: false,
      error: `${label} ${raw} liegt ueber dem zulaessigen Maximalwert ${formatBound(max)}.`,
    };
  }
  if (value < min) {
    return {
      ok: false,
      error: `${label} ${raw} liegt unter dem zulaessigen Minimalwert ${formatBound(min)}.`,
    };
  }
  return { ok: true, value };
}

function formatBound(value: number): string {
  return String(value).replace('.', ',');
}
