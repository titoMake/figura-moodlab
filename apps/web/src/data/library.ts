import { z } from 'zod';
import rawDemoLibrary from './mood-animations.json';
import type { FiguraAnimation, FiguraKeyframe, TimelineBoneRow } from '../types/figura';
import { formatDuration } from '../lib/format';

/* ------------------------------------------------------------------ */
/* Datenquelle (Mission 4.1)                                          */
/* ------------------------------------------------------------------ */
/*
 * `mood-animations.json` buendelt AB JETZT ausschliesslich EIGENE, neu
 * generierte Demo-Animationen (24 Clips, 8 Kategorien x 3 Intensitaeten,
 * 1.298 Keyframes) auf dem eigenen Demo-Koerper
 * `packages/figura-format/data/demo.bbmodel.json`. Erzeugt deterministisch
 * aus `tests/own-animation-fixtures` ueber
 * `node scripts/build-demo-library-bundle.mjs` (Quelle der Fixtures:
 * `scripts/demo-library.mjs`). Kein Clip, keine Bone-UUID und kein
 * Keyframe stammt aus dem privaten Avatar-Datensatz — Herkunft/Nachweis:
 * `docs/LICENSE_ASSETS.md`.
 *
 * Der Dateiname bleibt bewusst unveraendert (kein Loeschen, kein
 * History-Rewrite); der fruehere private Clip-Bestand dieser Datei ist nur
 * noch in der Git-Historie enthalten und in `docs/LICENSE_ASSETS.md`
 * dokumentiert.
 */

/* ------------------------------------------------------------------ */
/* Schema-Grenze: die importierte Build-Zeit-JSON ist untrusted input. */
/* ------------------------------------------------------------------ */

/** Koordinaten duerfen als Zahl (Generator) oder String (Figura-Export) kommen. */
const scalarSchema = z
  .union([z.string(), z.number()])
  .transform((value) => (typeof value === 'number' ? String(value) : value));

const dataPointSchema = z
  .object({ x: scalarSchema, y: scalarSchema, z: scalarSchema, w: scalarSchema.optional() })
  .passthrough();

const keyframeSchema = z
  .object({
    channel: z.string().min(1),
    data_points: z.array(dataPointSchema).min(1),
    time: z.number(),
    interpolation: z.string(),
    uuid: z.string().optional(),
    color: z.number().optional(),
  })
  .passthrough();

const animatorSchema = z
  .object({
    name: z.string().min(1),
    type: z.string().min(1),
    keyframes: z.array(keyframeSchema).optional(),
  })
  .passthrough();

export const figuraAnimationSchema = z
  .object({
    uuid: z.string().min(1),
    name: z.string().min(1),
    loop: z.enum(['loop', 'once', 'hold']),
    override: z.boolean().default(false),
    length: z.number(),
    snapping: z.number().default(24),
    group_name: z.string().default(''),
    scope: z.number().default(0),
    animators: z.record(z.string(), animatorSchema),
  })
  .passthrough();

/* Bundleschnittstelle der erzeugten Datei `mood-animations.json`. */

const bundleClipSchema = z
  .object({
    file: z.string().min(1),
    name: z.string().min(1),
    category: z.string().min(1),
    intensity: z.string().min(1),
    length: z.number(),
    keyframes: z.number().int().nonnegative(),
    bones: z.number().int().nonnegative(),
    animation: z.unknown(),
  })
  .passthrough();

const bundleSchema = z
  .object({
    format: z.literal('moodlab-demo-animation-library'),
    format_version: z.number(),
    generator: z.string(),
    license: z.string(),
    source: z.string(),
    target_model: z.string(),
    categories: z.array(z.string()),
    intensities: z.array(z.string()),
    clips: z.array(bundleClipSchema),
  })
  .passthrough();

/* ------------------------------------------------------------------ */
/* Mood-Taxonomie (8 eigene Demo-Kategorien x 3 Intensitaeten)        */
/* ------------------------------------------------------------------ */

export type MoodCategoryId =
  | 'neutral'
  | 'angst'
  | 'angespannt'
  | 'froehlich'
  | 'genervt'
  | 'ausgelaugt'
  | 'energetisch'
  | 'wut';

export interface MoodCategory {
  id: MoodCategoryId;
  label: string;
  summary: string;
}

export const MOOD_CATEGORIES: readonly MoodCategory[] = [
  { id: 'neutral', label: 'Neutral', summary: 'Ruhige Grundhaltung ohne starke Emotion.' },
  { id: 'angst', label: 'Angst', summary: 'Zurückgenommene, verunsicherte Haltung.' },
  { id: 'angespannt', label: 'Angespannt', summary: 'Kontrollierte Anspannung, bereit für den naechsten Reiz.' },
  { id: 'froehlich', label: 'Fröhlich', summary: 'Offene, aufgeweckte Grundstimmung.' },
  { id: 'genervt', label: 'Genervt', summary: 'Gedaempfte Irritation ohne Ausbruch.' },
  { id: 'ausgelaugt', label: 'Ausgelaugt', summary: 'Erschöpfte Haltung, reduzierte Energie.' },
  { id: 'energetisch', label: 'Energetisch', summary: 'Dynamische, vorwärtsgewandte Haltung.' },
  { id: 'wut', label: 'Wut', summary: 'Gebündelte Aggression, dominante Haltung.' },
] as const;

/** Fixture-Kategorie (Dateiname/Generator) -> UI-Kategorie. */
const CATEGORY_BY_FIXTURE: Readonly<Record<string, MoodCategoryId>> = {
  neutral: 'neutral',
  scared: 'angst',
  tense: 'angespannt',
  happy: 'froehlich',
  annoyed: 'genervt',
  exhausted: 'ausgelaugt',
  energetic: 'energetisch',
  angry: 'wut',
};

type VariantId = 'subtle' | 'normal' | 'intense';

const VARIANT_BY_INTENSITY: Readonly<Record<string, VariantId>> = {
  subtle: 'subtle',
  normal: 'normal',
  intense: 'intense',
};

const VARIANT_LABEL: Readonly<Record<VariantId, string>> = {
  subtle: 'Zurueckhaltend',
  normal: 'Normal',
  intense: 'Intensiv',
};

/** Die Reihenfolge des Demo-Katalogs (24 Eintraege, nach Kategorie gruppiert). */
export const MOOD_ANIMATION_ORDER: readonly string[] = [
  'mood_neutral_subtle',
  'mood_neutral_normal',
  'mood_neutral_intense',
  'mood_happy_subtle',
  'mood_happy_normal',
  'mood_happy_intense',
  'mood_scared_subtle',
  'mood_scared_normal',
  'mood_scared_intense',
  'mood_tense_subtle',
  'mood_tense_normal',
  'mood_tense_intense',
  'mood_annoyed_subtle',
  'mood_annoyed_normal',
  'mood_annoyed_intense',
  'mood_exhausted_subtle',
  'mood_exhausted_normal',
  'mood_exhausted_intense',
  'mood_energetic_subtle',
  'mood_energetic_normal',
  'mood_energetic_intense',
  'mood_angry_subtle',
  'mood_angry_normal',
  'mood_angry_intense',
] as const;

/* ------------------------------------------------------------------ */
/* Abgeleiteter Katalog                                               */
/* ------------------------------------------------------------------ */

export interface MoodEntry {
  id: string;
  name: string;
  category: MoodCategoryId;
  categoryLabel: string;
  variant: VariantId;
  variantLabel: string;
  loop: 'loop' | 'once' | 'hold';
  loopLabel: string;
  durationSeconds: number;
  durationLabel: string;
  keyframeCount: number;
  animatedBoneCount: number;
  animatedBones: string[];
  channels: string[];
  description: string;
  source: FiguraAnimation;
  sourceFile: string;
}

function keyframesOf(animation: FiguraAnimation): FiguraKeyframe[] {
  return Object.values(animation.animators).flatMap((animator) => animator.keyframes ?? []);
}

/** Zerlegt `mood_<kategorie>_<intensitaet>`; wird gegen die Bundle-Metadaten geprueft. */
function splitClipName(name: string): { category: string; intensity: string } {
  const match = /^mood_([a-z]+)_([a-z]+)$/.exec(name);
  if (!match) {
    throw new Error(`[MoodLab] Unerwarteter Demo-Clip-Name "${name}" (erwartet: mood_<kategorie>_<intensitaet>)`);
  }
  return { category: match[1]!, intensity: match[2]! };
}

/**
 * Beschreibung ausschliesslich aus real messbaren Clip-Daten abgeleitet
 * (eigener generierter Clip — keine uebernommenen Beschreibungstexte).
 */
function describeEntry(
  categoryLabel: string,
  variantLabel: string,
  animatedBones: string[],
  channels: string[],
  length: number,
): string {
  const boneList = animatedBones.join(', ');
  return (
    `Eigener, prozedural generierter Demo-Clip (${categoryLabel}, ${variantLabel}) auf dem ` +
    `Demo-Koerper demo.bbmodel.json: ${animatedBones.length} animierte(s) Bone(s)` +
    `${boneList ? ` (${boneList})` : ''}, Kanaele ${channels.join(', ')}, Laenge ${formatDuration(length)}.`
  );
}

export function buildMoodEntry(raw: unknown, expectedName: string): MoodEntry {
  const parsed = figuraAnimationSchema.parse(raw);
  const animation = parsed as unknown as FiguraAnimation;
  if (animation.name !== expectedName) {
    throw new Error(`[MoodLab] Unerwartete Animation "${animation.name}" an Position ${expectedName}`);
  }
  const { category: fixtureCategory, intensity } = splitClipName(animation.name);
  const category = CATEGORY_BY_FIXTURE[fixtureCategory];
  const variant = VARIANT_BY_INTENSITY[intensity];
  if (!category || !variant) {
    throw new Error(`[MoodLab] Keine Kategorie-Zuordnung für "${animation.name}"`);
  }
  const keyframes = keyframesOf(animation);
  const animatedBones = Object.values(animation.animators)
    .filter((animator) => (animator.keyframes?.length ?? 0) > 0)
    .map((animator) => animator.name);
  const channels = [...new Set(keyframes.map((kf) => kf.channel))].sort();
  const loopLabel =
    animation.loop === 'loop'
      ? animation.length > 0
        ? `Loop · ${formatDuration(animation.length)}`
        : 'Loop · ohne feste Länge'
      : 'One-shot';
  const categoryLabel = MOOD_CATEGORIES.find((c) => c.id === category)?.label ?? category;

  return {
    id: animation.name.toLowerCase(),
    name: animation.name,
    category,
    categoryLabel,
    variant,
    variantLabel: VARIANT_LABEL[variant],
    loop: animation.loop,
    loopLabel,
    durationSeconds: animation.length,
    durationLabel: formatDuration(animation.length),
    keyframeCount: keyframes.length,
    animatedBoneCount: animatedBones.length,
    animatedBones,
    channels,
    description: describeEntry(categoryLabel, VARIANT_LABEL[variant], animatedBones, channels, animation.length),
    source: animation,
    sourceFile: `tests/own-animation-fixtures/${fixtureCategory}-${intensity}.animation.json`,
  };
}

interface BundleClip {
  name: string;
  file: string;
  animation: unknown;
}

function buildLibrary(): { entries: MoodEntry[]; targetModel: string } {
  const bundle = bundleSchema.parse(rawDemoLibrary);
  const clips = bundle.clips as unknown as BundleClip[];
  if (!Array.isArray(clips) || clips.length !== MOOD_ANIMATION_ORDER.length) {
    throw new Error(`[MoodLab] mood-animations.json muss genau ${MOOD_ANIMATION_ORDER.length} Eintraege enthalten`);
  }
  const entries = MOOD_ANIMATION_ORDER.map((name, index) => {
    const clip = clips[index];
    if (!clip || clip.name !== name) {
      throw new Error(`[MoodLab] Clip-Reihenfolge bricht bei Position ${index}: "${clip?.name}" statt "${name}"`);
    }
    return buildMoodEntry(clip.animation, name);
  });
  return { entries, targetModel: bundle.target_model };
}

const LIBRARY = buildLibrary();

/** Modell, auf dem die Demo-Clips erzeugt wurden (eigener Demo-Koerper). */
export const DEMO_MODEL_PATH: string = LIBRARY.targetModel;

export const MOOD_LIBRARY: readonly MoodEntry[] = LIBRARY.entries;

export function findMoodEntry(name: string): MoodEntry | undefined {
  return MOOD_LIBRARY.find((entry) => entry.name.toLowerCase() === name.toLowerCase());
}

export interface LibraryStats {
  animationCount: number;
  categoryCount: number;
  keyframeTotal: number;
  boneTotal: number;
}

export const LIBRARY_STATS: LibraryStats = {
  animationCount: MOOD_LIBRARY.length,
  categoryCount: MOOD_CATEGORIES.length,
  keyframeTotal: MOOD_LIBRARY.reduce((sum, entry) => sum + entry.keyframeCount, 0),
  boneTotal: MOOD_LIBRARY.reduce((sum, entry) => sum + entry.animatedBoneCount, 0),
};

export interface TimelineData {
  rows: TimelineBoneRow[];
  durationSeconds: number;
  maxKeyframeTime: number;
  isStaticPose: boolean;
}

/** Echte Timeline-Struktur fuer den Editor: eine Zeile je animiertem Bone. */
export function timelineFor(entry: MoodEntry): TimelineData {
  const rows: TimelineBoneRow[] = [];
  for (const animator of Object.values(entry.source.animators)) {
    const keyframes = animator.keyframes ?? [];
    if (keyframes.length === 0) continue;
    const channels = [...new Set(keyframes.map((kf) => kf.channel))].sort();
    rows.push({ bone: animator.name, channels, keyframes: [...keyframes].sort((a, b) => a.time - b.time) });
  }
  const maxKeyframeTime = rows.flatMap((row) => row.keyframes.map((kf) => kf.time)).reduce((a, b) => Math.max(a, b), 0);
  const durationSeconds = entry.durationSeconds > 0 ? entry.durationSeconds : maxKeyframeTime;
  return { rows, durationSeconds, maxKeyframeTime, isStaticPose: maxKeyframeTime === 0 };
}
