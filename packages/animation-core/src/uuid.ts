/**
 * Deterministische UUID-Generatoren fuer Clips/Keyframes (Tests + Generatoren).
 * Format analog .bbmodel: 8-4-4-4-12 Hex.
 */

export type UuidFactory = () => string;

function hashSeed(seed: string | number): number {
  const text = String(seed);
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function createUuidFactory(seed: string | number = 'moodlab'): UuidFactory {
  let state = hashSeed(seed) || 1;
  const next = (): number => {
    // xorshift32
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state;
  };
  return () => {
    let hex = '';
    for (let i = 0; i < 8; i += 1) {
      hex += next().toString(16).padStart(8, '0');
    }
    const s = hex.slice(0, 32);
    return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20, 32)}`;
  };
}

/** Zufaelliger (nicht deterministischer) Standard-UUID-Factory. */
export function randomUuid(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (g.crypto?.randomUUID) return g.crypto.randomUUID();
  return createUuidFactory(`${Date.now()}-${Math.random()}`)();
}
