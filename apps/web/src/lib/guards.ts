/**
 * Runtime guards for component props and data boundaries.
 * Every design-system component asserts its contract on mount; failures throw
 * immediately instead of rendering broken UI ("abgesicherte Komponenten").
 */

export function assertNonEmptyString(name: string, value: unknown): asserts value is string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`[MoodLab guard] ${name} muss ein nicht-leerer String sein, ist aber ${JSON.stringify(value)}`);
  }
}

export function assertFiniteNumber(name: string, value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`[MoodLab guard] ${name} muss eine endliche Zahl sein, ist aber ${JSON.stringify(value)}`);
  }
}

export function assertRange(name: string, value: number, min: number, max: number): void {
  assertFiniteNumber(name, value);
  if (value < min || value > max) {
    throw new Error(`[MoodLab guard] ${name} muss zwischen ${min} und ${max} liegen, ist aber ${value}`);
  }
}

export function assertOneOf<T extends string>(name: string, value: unknown, allowed: readonly T[]): asserts value is T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new Error(`[MoodLab guard] ${name} muss eines von [${allowed.join(', ')}] sein, ist aber ${JSON.stringify(value)}`);
  }
}
