/**
 * Zahlenfeld-Validierung der Keyframe-Inspektoren (Regression REV-017):
 * leere/ueberlaufende Eingaben werden MIT Fehlermeldung abgelehnt statt
 * still ueber `Number('') === 0` auf 0 gesetzt zu werden.
 */
import { describe, expect, it } from 'vitest';
import { KEYFRAME_VALUE_LIMIT, parseKeyframeNumber } from './numberInput';

describe('parseKeyframeNumber (REV-017)', () => {
  it('akzeptiert ganze Zahlen, negative Zahlen und Dezimalkomma', () => {
    expect(parseKeyframeNumber('42')).toEqual({ ok: true, value: 42 });
    expect(parseKeyframeNumber('-8,5')).toEqual({ ok: true, value: -8.5 });
    expect(parseKeyframeNumber(' 0 ')).toEqual({ ok: true, value: 0 });
  });

  it('lehnt leere Eingabe ab — NICHT still auf 0', () => {
    const result = parseKeyframeNumber('', { label: 'Wert' });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('ist keine Zahl');
      expect(result.error).toContain('leer');
    }
  });

  it('lehnt Whitespace-only ab', () => {
    const result = parseKeyframeNumber('   ');
    expect(result.ok).toBe(false);
  });

  it('lehnt Nicht-Zahlen mit klarer Meldung ab', () => {
    const result = parseKeyframeNumber('abc', { label: 'Wert "abc"' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('ist keine Zahl');
  });

  it('lehnt Overflow (1e999 -> Infinity) ab, statt still 0 zu setzen', () => {
    const result = parseKeyframeNumber('1e999');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('ist keine Zahl');
  });

  it('lehnt Werte ueber der Grenze ab, inklusive Nennung der Grenze', () => {
    const result = parseKeyframeNumber(String(KEYFRAME_VALUE_LIMIT + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('Maximalwert');
  });

  it('lehnt Werte unterhalb der Grenze ab', () => {
    const result = parseKeyframeNumber(String(-(KEYFRAME_VALUE_LIMIT + 5)));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('Minimalwert');
  });

  it('erzwingt die optionale Maximalgrenze (z.B. Clip-Dauer bei Zeiten)', () => {
    const result = parseKeyframeNumber('5', { label: 'Zeit', max: 1.5 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Zeit');
      expect(result.error).toContain('Maximalwert');
    }
    expect(parseKeyframeNumber('1,5', { label: 'Zeit', max: 1.5 })).toEqual({ ok: true, value: 1.5 });
  });

  it('die Grenzen selbst sind gueltige Eingaben', () => {
    expect(parseKeyframeNumber(String(KEYFRAME_VALUE_LIMIT)).ok).toBe(true);
    expect(parseKeyframeNumber(String(-KEYFRAME_VALUE_LIMIT)).ok).toBe(true);
  });
});
