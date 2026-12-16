/**
 * Bridge: versucht zur Laufzeit, die gemeinsamen Wahrheitsquellen
 * `@moodlab/animation-core` und `@moodlab/figura-format` zu laden und gegen die
 * Scopes aus `src/contracts` zu pruefen. Schlaegt das Laden oder die
 * Duck-Typ-Pruefung fehl, bleiben die Referenz-Implementierungen
 * (`src/core/*`) aktiv. Der Vertrag dazu steht in `src/contracts/index.ts`.
 */

import {
  createAnimation,
  addKeyframe,
  updateKeyframe,
  deleteKeyframe,
  setAnimationDuration,
  setLoopMode,
  mirrorAnimation,
  validateAnimation,
} from './core/animation-ops.js';
import { generateProcedural } from './core/procedural.js';
import {
  parseBbmodel,
  serializeBbmodel,
  extractBones,
} from './core/bbmodel.js';
import type {
  AnimationCoreScope,
  FiguraFormatScope,
} from './contracts/index.js';

const requiredCoreFns: Array<keyof AnimationCoreScope> = [
  'createAnimation',
  'addKeyframe',
  'updateKeyframe',
  'deleteKeyframe',
  'setAnimationDuration',
  'setLoopMode',
  'mirrorAnimation',
  'generateProcedural',
  'validateAnimation',
];

const requiredFormatFns: Array<keyof FiguraFormatScope> = [
  'parseBbmodel',
  'serializeBbmodel',
  'extractBones',
];

function shapeOk(mod: Record<string, unknown>, fns: readonly string[]): boolean {
  return fns.every((fn) => typeof mod[fn] === 'function');
}

let animationCore: AnimationCoreScope = {
  createAnimation,
  addKeyframe,
  updateKeyframe,
  deleteKeyframe,
  setAnimationDuration,
  setLoopMode,
  mirrorAnimation,
  generateProcedural,
  validateAnimation,
};

let figuraFormat: FiguraFormatScope = { parseBbmodel, serializeBbmodel, extractBones };

let source = {
  animationCore: '@moodlab/mcp-server/core (Referenz)',
  figuraFormat: '@moodlab/mcp-server/core (Referenz)',
};

export function getAnimationCore(): AnimationCoreScope {
  return animationCore;
}

export function getFiguraFormat(): FiguraFormatScope {
  return figuraFormat;
}

export function describeActiveImplementations(): typeof source {
  return { ...source };
}

/** Laed die gemeinsamen Pakete, wenn vorhanden und scope-konform. */
export async function tryLoadSharedLibraries(): Promise<typeof source> {
  const specs: Array<[string, 'core' | 'format']> = [
    ['@moodlab/animation-core', 'core'],
    ['@moodlab/figura-format', 'format'],
  ];
  for (const [spec, kind] of specs) {
    try {
      // Variable Spezifizierung: TS muss nicht gegen nicht-gebaute Nachbar-
      // pakete aufloesen; scheitert der Import, bleibt die Referenz aktiv.
      const dynamicSpec: string = spec;
      const mod = (await import(dynamicSpec)) as Record<string, unknown>;
      if (kind === 'core' && shapeOk(mod, requiredCoreFns)) {
        animationCore = mod as unknown as AnimationCoreScope;
        source.animationCore = spec;
      }
      if (kind === 'format' && shapeOk(mod, requiredFormatFns)) {
        figuraFormat = mod as unknown as FiguraFormatScope;
        source.figuraFormat = spec;
      }
    } catch {
      // nicht installiert / nicht konform -> Referenz bleibt aktiv
    }
  }
  return describeActiveImplementations();
}
