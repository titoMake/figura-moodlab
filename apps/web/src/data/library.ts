import { z } from 'zod';
import rawMoodAnimations from './mood-animations.json';
import type { FiguraAnimation, FiguraKeyframe, TimelineBoneRow } from '../types/figura';
import { formatDuration } from '../lib/format';

/* ------------------------------------------------------------------ */
/* Schema-Grenze: die importierte Build-Zeit-JSON ist untrusted input. */
/* ------------------------------------------------------------------ */

const dataPointSchema = z
  .object({ x: z.string(), y: z.string(), z: z.string(), w: z.string().optional() })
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
    override: z.boolean(),
    length: z.number(),
    snapping: z.number(),
    group_name: z.string(),
    scope: z.number(),
    animators: z.record(z.string(), animatorSchema),
  })
  .passthrough();

/* ------------------------------------------------------------------ */
/* Mood-Taxonomie (aus dem model real abgeleitete Kategorie-Zuordnung)  */
/* ------------------------------------------------------------------ */

export type MoodCategoryId =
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
  { id: 'angst', label: 'Angst', summary: 'Zurückgenommene, verunsicherte Haltung.' },
  { id: 'angespannt', label: 'Angespannt', summary: 'Kontrollierte Anspannung, bereit für den naechsten Reiz.' },
  { id: 'froehlich', label: 'Fröhlich', summary: 'Offene, aufgeweckte Grundstimmung.' },
  { id: 'genervt', label: 'Genervt', summary: 'Gedaempfte Irritation ohne Ausbruch.' },
  { id: 'ausgelaugt', label: 'Ausgelaugt', summary: 'Erschöpfte Haltung, reduzierte Energie.' },
  { id: 'energetisch', label: 'Energetisch', summary: 'Dynamische, vorwärtsgewandte Haltung.' },
  { id: 'wut', label: 'Wut', summary: 'Gebündelte Aggression, dominante Mimik.' },
] as const;

type VariantId = 'base' | 'glare1' | 'glare2';

const CATEGORY_BY_ANIMATION: Readonly<Record<string, MoodCategoryId>> = {
  Fearbase: 'angst',
  glarefear1: 'angst',
  glarefear2: 'angst',
  Tensebase: 'angespannt',
  glaretense1: 'angespannt',
  glaretense2: 'angespannt',
  Happybase: 'froehlich',
  glarehappy1: 'froehlich',
  glarehappy2: 'froehlich',
  Annoybase: 'genervt',
  glareannoy1: 'genervt',
  glareannoy2: 'genervt',
  Exhaustbase: 'ausgelaugt',
  glareexhaust1: 'ausgelaugt',
  glareexhaust2: 'ausgelaugt',
  Energybase: 'energetisch',
  glareenergy1: 'energetisch',
  glareenergy2: 'energetisch',
  Madbase: 'wut',
  glaremad1: 'wut',
  glaremad2: 'wut',
};

const VARIANT_BY_ANIMATION: Readonly<Record<string, VariantId>> = {
  Fearbase: 'base',
  glarefear1: 'glare1',
  glarefear2: 'glare2',
  Tensebase: 'base',
  glaretense1: 'glare1',
  glaretense2: 'glare2',
  Happybase: 'base',
  glarehappy1: 'glare1',
  glarehappy2: 'glare2',
  Annoybase: 'base',
  glareannoy1: 'glare1',
  glareannoy2: 'glare2',
  Exhaustbase: 'base',
  glareexhaust1: 'glare1',
  glareexhaust2: 'glare2',
  Energybase: 'base',
  glareenergy1: 'glare1',
  glareenergy2: 'glare2',
  Madbase: 'base',
  glaremad1: 'glare1',
  glaremad2: 'glare2',
};

const VARIANT_LABEL: Readonly<Record<VariantId, string>> = {
  base: 'Basis-Loop',
  glare1: 'Glare 1',
  glare2: 'Glare 2',
};

/**
 * Verbatim-Extrakt aus der vorherigen MoodLab-Datenanalyse: jede Beschreibung
 * benennt nur belegbare Fakten (echte Bone-Gruppen, echte Kanaele/Zeiten).
 */
const DESCRIPTION_BY_ANIMATION: Readonly<Record<string, string>> = {
  Fearbase:
    'Dauerhafte Angst-Basis (Loop) mit Keyframes über Kopf, Ohren, Arm- und Beinketten, der vierfachen Schwanzkette Tail–Tail4 und vier Unterlid-Bones.',
  glarefear1:
    'Fear-Glare Einzelanimation mit Schwerpunkt auf Kopf, REye/LEye und Lider-/Wimpern-Bones, dazu Ohren und Schwanz-Spitzen.',
  glarefear2:
    'Kompaktere Fear-Glare über Head, Augen und Lider sowie Tail/Tail3 — die Zweitvariante im Angst-Set.',
  Tensebase:
    'Angespannte Basis mit Keyframes auf Kopf, Wimpern, Ohren, Body, Armkette, Tail/Tail2 und der Unterlid-Gruppe.',
  glaretense1:
    'Tense-Glare über Head, REye/LEye, Wimpern und Tail — kurzer, kontrollierter Akzent.',
  glaretense2:
    'Zweite Tense-Glare mit Fokus auf Head, Breasts2, Tail2 und den vier Unterlid-Bones.',
  Happybase:
    'Fröhliche Basis (Loop) über Kopf, Wimpern, Ohren, Body, Tail bis Tail3 und die Unterlid-Gruppe.',
  glarehappy1:
    'Happy-Glare über Head, Augen, Lider/Wimpern, Tail/Tail2 und Unterlid-Bones.',
  glarehappy2:
    'Zweite Happy-Glare über Head, LeftEyelid, Ohren, Breasts2, Tail und Tail3.',
  Annoybase:
    'Genervte Basis (Loop) über Head, Wimpern, Ohren, Body, Armkette, Tail/Tail2 und Unterlid-Gruppe.',
  glareannoy1:
    'Annoy-Glare über Head, REye/LEye, Breasts2, Tail2 und Unterlid-Bones.',
  glareannoy2:
    'Zweite Annoy-Glare, rein rotationsbasiert über Head, Wimpern, Ohren und Tail.',
  Exhaustbase:
    'Ausgelaugte Basis (Loop) mit den meisten animierten Bones des Sets: Head, Augen, Wimpern, Ohren, Body, Breasts2, Tail bis Tail3, Armkette und Unterliden.',
  glareexhaust1:
    'Exhaust-Glare über Head, Eyelids, Wimpern und Breasts2 — bewusst reduziert.',
  glareexhaust2:
    'Zweite Exhaust-Glare über Head, LeftEyelid, Breasts2, Tail und Tail2.',
  Energybase:
    'Energetische Basis mit der dichtesten Keyframe-Verteilung des Sets (Loop über 1 s) über Head, Augen, Wimpern, Ohren, Body, Tail bis Tail3, Armkette und Unterliden.',
  glareenergy1:
    'Energy-Glare über Head, REye/LEye, Ohren, Body und Tail.',
  glareenergy2:
    'Zweite Energy-Glare, rein rotationsbasiert über Head, Wimpern, Body, Tail und Armkette.',
  Madbase:
    'Statische Wut-Basis (Loop über 0 s): sechs Keyframes direkt auf t=0 an den Wimpern- und Unterlid-Bones.',
  glaremad1:
    'Mad-Glare über REye/LEye, Wimpern und die vier Unterlid-Bones — reine Mimik-Animation.',
  glaremad2:
    'Zweite Mad-Glare mit dem gleichen Mimik-Set wie glaremad1 (Augen, Wimpern, Unterliden).',
};

/** Die Reihenfolge des MoodLab-Katalogs (21 Eintraege, nach Kategorie gruppiert). */
export const MOOD_ANIMATION_ORDER: readonly string[] = [
  'Fearbase',
  'glarefear1',
  'glarefear2',
  'Tensebase',
  'glaretense1',
  'glaretense2',
  'Happybase',
  'glarehappy1',
  'glarehappy2',
  'Annoybase',
  'glareannoy1',
  'glareannoy2',
  'Exhaustbase',
  'glareexhaust1',
  'glareexhaust2',
  'Energybase',
  'glareenergy1',
  'glareenergy2',
  'Madbase',
  'glaremad1',
  'glaremad2',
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
}

function keyframesOf(animation: FiguraAnimation): FiguraKeyframe[] {
  return Object.values(animation.animators).flatMap((animator) => animator.keyframes ?? []);
}

export function buildMoodEntry(raw: unknown, expectedName: string): MoodEntry {
  const parsed = figuraAnimationSchema.parse(raw);
  const animation = parsed as unknown as FiguraAnimation;
  if (animation.name !== expectedName) {
    throw new Error(`[MoodLab] Unerwartete Animation "${animation.name}" an Position ${expectedName}`);
  }
  const category = CATEGORY_BY_ANIMATION[animation.name];
  const variant = VARIANT_BY_ANIMATION[animation.name];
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

  return {
    id: animation.name.toLowerCase(),
    name: animation.name,
    category,
    categoryLabel: MOOD_CATEGORIES.find((c) => c.id === category)?.label ?? category,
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
    description: DESCRIPTION_BY_ANIMATION[animation.name] ?? '',
    source: animation,
  };
}

function buildLibrary(): MoodEntry[] {
  const raw = rawMoodAnimations as unknown[];
  if (!Array.isArray(raw) || raw.length !== MOOD_ANIMATION_ORDER.length) {
    throw new Error(`[MoodLab] mood-animations.json muss genau ${MOOD_ANIMATION_ORDER.length} Eintraege enthalten`);
  }
  return MOOD_ANIMATION_ORDER.map((name, index) => buildMoodEntry(raw[index], name));
}

export const MOOD_LIBRARY: readonly MoodEntry[] = buildLibrary();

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

/** Echte Timeline-Struktur für den Editor: eine Zeile je animiertem Bone. */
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