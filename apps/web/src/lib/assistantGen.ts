/**
 * Generierungs-Schicht des gefuehrten Animations-Assistenten (Mission 2, Abschnitt 7).
 *
 * Jeder der ELF prozeduralen Generatortypen, die `@moodlab/animation-core`
 * exportiert (Atmung, Wippen, Kopfnicken, Kopfschuetteln, Winken, Zittern,
 * Blinzeln, Idle, Sekundaerbewegung, symmetrisch, zeitversetzt — vgl. den
 * Klassendokumentblock in `packages/animation-core/src/generators.ts`), wird
 * hier auf echte Kern-Funktionen abgebildet. Diese Datei enthaelt KEINE
 * eigene Interpolations- oder Sampling-Mathematik — nur Parametrierung,
 * Mehr-Bone-Zusammenbau und Uebergabe in den bestehenden Editor.
 *
 * Zusammenhang der Parameter (bewusst pro Typ dokumentiert):
 *  - Dauer:   Clip-Laenge in Sekunden
 *  - Tempo:   Wiederholungen pro Sekunde bzw. Frequenz, je Typ (speedHint)
 *  - Staerke: Auslenkung auf der Hauptachse des Typs (amplitudeHint)
 */
import {
  createUuidFactory,
  evaluateAt,
  generateBlink,
  generateBobbing,
  generateBreathing,
  generateHeadShake,
  generateIdle,
  generateNodding,
  generateSecondaryMotion,
  generateTrembling,
  generateWaving,
  makeSymmetric,
  offsetClip,
  randomUuid,
  staggerClip,
  type AnimationClip,
  type Animator,
  type Keyframe,
  type LoopMode,
  type Pose,
  type SymmetricPair,
  type UuidFactory,
} from '@moodlab/animation-core';
import type { BoneInfo } from './editorModel';

/* ------------------------------------------------------------------ */
/* Katalog: die 11 Generatortypen des Kerns                            */
/* ------------------------------------------------------------------ */

export type AssistantGeneratorId =
  | 'breathing'
  | 'bobbing'
  | 'nodding'
  | 'headshake'
  | 'waving'
  | 'trembling'
  | 'blink'
  | 'idle'
  | 'secondary'
  | 'symmetric'
  | 'stagger';

export interface AssistantGeneratorType {
  id: AssistantGeneratorId;
  label: string;
  description: string;
  /** Mindestanzahl ausgewaehlter Bones fuer diesen Typ. */
  minBones: number;
  /** Wie sich "Tempo" bei diesem Typ auswirkt (klare Erklaerung in der UI). */
  speedHint: string;
  /** Wie sich "Staerke" bei diesem Typ auswirkt. */
  amplitudeHint: string;
}

export const ASSISTANT_GENERATORS: readonly AssistantGeneratorType[] = [
  {
    id: 'breathing',
    label: 'Atmung',
    description: 'Sanftes Heben und Senken (Brustkorb) ueber sinusfoermige Position/Skalierung.',
    minBones: 1,
    speedHint: 'Atemzyklen pro Sekunde (gerundet pro Gesamtdauer)',
    amplitudeHint: 'Auslenkung der Position in Modelleinheiten',
  },
  {
    id: 'bobbing',
    label: 'Wippen',
    description: 'Vertikales Auf und Ab mit leichter Rotationsbewegung — typische Idle-Grundschwingung.',
    minBones: 1,
    speedHint: 'Wippzyklen pro Sekunde (gerundet pro Gesamtdauer)',
    amplitudeHint: 'Hoehe des Wippens (position.y)',
  },
  {
    id: 'nodding',
    label: 'Kopfnicken',
    description: 'Kurzes Nicken um die X-Achse mit sanftem Nachschwingen.',
    minBones: 1,
    speedHint: 'Nicks pro Sekunde (gerundet pro Gesamtdauer)',
    amplitudeHint: 'Nick-Winkel in Grad (rotation.x)',
  },
  {
    id: 'headshake',
    label: 'Kopfschuetteln',
    description: 'Alternierendes Schuetteln um die Y-Achse (Nein-Geste).',
    minBones: 1,
    speedHint: 'Schuettel-Halbzyklen pro Sekunde',
    amplitudeHint: 'Schuettel-Winkel in Grad (rotation.y)',
  },
  {
    id: 'waving',
    label: 'Winken',
    description: 'Kontrolliertes Hin und Her mit leichtem Vor-/Zurueck (Winkgeste).',
    minBones: 1,
    speedHint: 'Schwenks pro Sekunde (gerundet pro Gesamtdauer)',
    amplitudeHint: 'Schwenkweite in Grad (rotation.z)',
  },
  {
    id: 'trembling',
    label: 'Zittern',
    description: 'Dichte, pseudozufaellige Bewegung; Start und Ende ruhig fuer sauberen Anschluss.',
    minBones: 1,
    speedHint: 'Zitternfrequenz in Hz (Kern: generateTrembling)',
    amplitudeHint: 'Zitternamplitude in Grad',
  },
  {
    id: 'blink',
    label: 'Blinzeln',
    description: 'Kurzes Schliessen und Oeffnen der Augen (Skalierung), als Kette wiederholbar.',
    minBones: 1,
    speedHint: 'Blinzler pro Sekunde (gerundet pro Gesamtdauer)',
    amplitudeHint: 'Schliessgrad 0..1 (0,95 = fast geschlossen)',
  },
  {
    id: 'idle',
    label: 'Idle (Kombination)',
    description: 'Atmung + Wippen + Kopf-Mikrobewegung kombiniert (Kern: generateIdle).',
    minBones: 2,
    speedHint: 'Idle-Zyklen pro Sekunde (Kaskade aus dem Kern-Muster)',
    amplitudeHint: 'Kopf-Mikrobewegung in Grad',
  },
  {
    id: 'secondary',
    label: 'Sekundaerbewegung',
    description: 'Geduempfte Folgebewegung auf einem zweiten Bone (z.B. Haare/Accessoire folgt dem Kopf).',
    minBones: 2,
    speedHint: 'Tempo des Treibers; Verzoegerung ~ 1 / (2 · Tempo)',
    amplitudeHint: 'Auslenkung des Treibers (Wippen) in Modelleinheiten',
  },
  {
    id: 'symmetric',
    label: 'symmetrisch',
    description: 'Links/Rechts-Paar: Bewegung einer Seite wird gespiegelt auf die andere gesetzt.',
    minBones: 2,
    speedHint: 'Schwenks pro Sekunde der Basisbewegung (Winken)',
    amplitudeHint: 'Schwenkweite in Grad (rotation.z)',
  },
  {
    id: 'stagger',
    label: 'zeitversetzt',
    description: 'Bewegungskaskade: jeder Bone startet versetzt (Wellen-Effekt).',
    minBones: 1,
    speedHint: 'Kaskaden pro Sekunde; Versatz verteilt auf alle Bones',
    amplitudeHint: 'Hoehe des Wippens je Bone (position.y)',
  },
] as const;

export function findGeneratorType(id: string): AssistantGeneratorType | null {
  return ASSISTANT_GENERATORS.find((g) => g.id === id) ?? null;
}

/* ------------------------------------------------------------------ */
/* Koerperteil-Gruppen (aus realen Bone-Namen des Modells abgeleitet)  */
/* ------------------------------------------------------------------ */

export interface BodyPartGroup {
  id: string;
  label: string;
  /** Prueft einen Bone-Namen (case-insensitive). */
  matches: (name: string) => boolean;
}

export const BODY_PART_GROUPS: readonly BodyPartGroup[] = [
  { id: 'eyes', label: 'Augen & Lider', matches: (n) => /eye|lid|lash|underlid/.test(n) },
  { id: 'head', label: 'Kopf & Hals', matches: (n) => /head|nack|horn|ear|helmet/.test(n) },
  { id: 'hair', label: 'Haare & Frisur', matches: (n) => /hair|bang|pony|flausch|flowees|band|crown|braid/.test(n) },
  { id: 'arms', label: 'Arme & Haende', matches: (n) => /arm|hand|(^|_)l_h|(^|_)r_h|itempivot|spyglass|pivo/.test(n) },
  { id: 'legs', label: 'Beine & Fuesse', matches: (n) => /leg|feet|foot|wet/.test(n) },
  { id: 'torso', label: 'Torso & Koerper', matches: (n) => /body|chest|torso|hips|root|tail|coat|apron|breast|corat|dogtag|umhang|^bh/.test(n) },
];

export interface GroupedBones {
  group: BodyPartGroup;
  bones: BoneInfo[];
}

/** Verteilt Bones auf die Gruppen (Reihenfolge stabil); Rest = "Sonstiges". */
export function groupBones(bones: readonly BoneInfo[]): { groups: GroupedBones[]; rest: { group: BodyPartGroup; bones: BoneInfo[] } } {
  const groups: GroupedBones[] = BODY_PART_GROUPS.map((group) => ({ group, bones: [] }));
  const rest: GroupedBones = {
    group: { id: 'other', label: 'Sonstiges', matches: () => true },
    bones: [],
  };
  for (const bone of bones) {
    const lower = bone.name.toLowerCase();
    const hit = groups.find((g) => g.group.matches(lower));
    if (hit) hit.bones.push(bone);
    else rest.bones.push(bone);
  }
  return { groups: groups.filter((g) => g.bones.length > 0), rest };
}

/** Alle Bones der ausgewaehlten Gruppen-IDs (Reihenfolge: Gruppen, dann Name). */
export function bonesOfGroups(bones: readonly BoneInfo[], groupIds: readonly string[]): BoneInfo[] {
  const wanted = new Set(groupIds);
  const picked: BoneInfo[] = [];
  for (const { group, bones: groupBonesList } of [...groupBones(bones).groups, groupBones(bones).rest]) {
    if (!wanted.has(group.id)) continue;
    picked.push(...groupBonesList);
  }
  return picked.sort((a, b) => a.name.localeCompare(b.name));
}

/* ------------------------------------------------------------------ */
/* Konfiguration + Ergebnis                                            */
/* ------------------------------------------------------------------ */

export interface AssistantConfig {
  generatorId: AssistantGeneratorId;
  name: string;
  /** Tempo (Bedeutung je Typ — s. speedHint). */
  speed: number;
  /** Staerke (Bedeutung je Typ — s. amplitudeHint). */
  amplitude: number;
  /** Clip-Dauer in Sekunden. */
  duration: number;
  loop: LoopMode;
  /** Ausgewaehlte Bone-UUIDs (aus Koerperteil-Auswahl). */
  boneUuids: readonly string[];
  /** Deterministische UUIDs fuer Tests; Default zufaellig. */
  seed?: string | number;
}

export type AssistantResult = { ok: true; clip: AnimationClip } | { ok: false; error: string };

export const ASSISTANT_LIMITS = {
  minDuration: 0.25,
  maxDuration: 30,
  minSpeed: 0.1,
  maxSpeed: 12,
  minAmplitude: 0,
  maxAmplitude: 10_000,
} as const;

/* ------------------------------------------------------------------ */
/* Builder — alles ueber echte Kern-Funktionen                         */
/* ------------------------------------------------------------------ */

function uuidFactory(seed?: string | number): UuidFactory {
  return seed !== undefined ? createUuidFactory(seed) : randomUuid;
}

/**
 * Frische UUIDs fuer alle Keyframes + Clip. Zwingend notwendig, wenn
 * Kern-Kopien (offsetClip) zusammengefuegt werden — diese behalten die
 * UUIDs ihrer Quelle, was doppelte React-Keys und Fehler in der Auswahl
 * erzeugen wuerde.
 */
function withFreshUuids(clip: AnimationClip, uuid: UuidFactory): AnimationClip {
  const animators: Record<string, Animator> = {};
  for (const [bone, animator] of Object.entries(clip.animators)) {
    animators[bone] = {
      ...animator,
      keyframes: animator.keyframes.map(
        (kf): Keyframe => ({
          ...kf,
          uuid: uuid(),
          data_points: kf.data_points.map((p) => ({ ...p })),
        }),
      ),
    };
  }
  return { ...clip, uuid: uuid(), animators };
}

/** Fuegt Clips bone-weise zusammen; Clip-Laenge = geforderte Dauer inkl. Trim. */
function mergeClips(clips: readonly AnimationClip[], name: string, length: number, loop: LoopMode, uuid: UuidFactory, snapping = 24): AnimationClip {
  const animators: Record<string, Animator> = {};
  for (const clip of clips) {
    for (const [bone, animator] of Object.entries(clip.animators)) {
      const kept = animator.keyframes.filter((kf) => kf.time <= length + 1e-6);
      const existing = animators[bone];
      if (!existing) {
        animators[bone] = { ...animator, keyframes: [...kept] };
      } else {
        existing.keyframes = [...existing.keyframes, ...kept].sort((a, b) => a.time - b.time);
      }
    }
  }
  return { uuid: uuid(), name, length, loop, override: false, snapping, animators };
}

/** Anzahl Zyklen aus Tempo/Dauer — begrenzt auf sinnvolle Werte. */
function cycleCount(config: AssistantConfig): number {
  return Math.min(12, Math.max(1, Math.round(config.speed * config.duration)));
}

type OneBoneFactory = (bone: BoneInfo, uuid: UuidFactory) => AnimationClip;

/**
 * Baut pro Bone einen Ein-Zyklus-Clip und haengt `cycles` Kopien
 * zeitversetzt hintereinander (offsetClip — echte Kern-Funktion).
 */
function buildChained(config: AssistantConfig, bones: readonly BoneInfo[], makeCycle: OneBoneFactory): AnimationClip {
  const uuid = uuidFactory(config.seed);
  const cycles = cycleCount(config);
  const cycleDuration = config.duration / cycles;
  const perBone: AnimationClip[] = [];
  for (const bone of bones) {
    for (let i = 0; i < cycles; i += 1) {
      const cycle = makeCycle(bone, uuid);
      const trimmed: AnimationClip = { ...cycle, length: cycleDuration, animators: trimAnimators(cycle, cycleDuration) };
      const part = withFreshUuids(offsetClip(trimmed, i * cycleDuration, config.name), uuid);
      perBone.push(part);
    }
  }
  return mergeClips(perBone, config.name, config.duration, config.loop, uuid);
}

/** Kuerzt Keyframes ueber `length` ab (offsetClip erwartet Clip-Konsistenz). */
function trimAnimators(clip: AnimationClip, length: number): Record<string, Animator> {
  const animators: Record<string, Animator> = {};
  for (const [bone, animator] of Object.entries(clip.animators)) {
    animators[bone] = {
      ...animator,
      keyframes: animator.keyframes.filter((kf) => kf.time <= length + 1e-6),
    };
  }
  return animators;
}

/** Mehr-Bone-Clip fuer Typen mit nativen Mehr-Bone-Funktionen (generateIdle). */
function buildDirect(config: AssistantConfig, bones: readonly BoneInfo[]): AnimationClip {
  const uuid = uuidFactory(config.seed);
  const perBone: AnimationClip[] = [];
  for (const bone of bones) {
    perBone.push(withFreshUuids(makeSingleFor(config, bone), uuid));
  }
  return mergeClips(perBone, config.name, config.duration, config.loop, uuid);
}

function makeSingleFor(config: AssistantConfig, bone: BoneInfo): AnimationClip {
  const base = { boneUuid: bone.uuid, boneName: bone.name, duration: config.duration, loop: config.loop, seed: config.seed ?? `${config.generatorId}-${bone.uuid}`, name: config.name };
  switch (config.generatorId) {
    case 'trembling':
      return generateTrembling({ ...base, amplitude: config.amplitude, frequency: config.speed });
    case 'nodding':
      return generateNodding({ ...base, amplitude: config.amplitude, repeats: Math.min(12, Math.max(1, Math.round(config.speed * config.duration))) });
    case 'headshake':
      return generateHeadShake({ ...base, amplitude: config.amplitude, repeats: Math.min(12, Math.max(1, Math.round((config.speed * config.duration) / 2))) });
    case 'waving':
      return generateWaving({ ...base, amplitude: config.amplitude, swings: Math.min(12, Math.max(1, Math.round(config.speed * config.duration))) });
    default:
      throw new Error(`buildSingle nicht definiert fuer '${config.generatorId}'`);
  }
}

/** Basis-Treiberclip fuer die Typen symmetrisch/sekundaer/stagger. */
function driverClip(config: AssistantConfig, bones: readonly BoneInfo[], uuid: UuidFactory): AnimationClip {
  const perBone = bones.map((bone) =>
    withFreshUuids(
      generateBobbing({
        boneUuid: bone.uuid,
        boneName: bone.name,
        duration: config.duration,
        loop: config.loop,
        amplitude: config.amplitude,
        seed: config.seed ?? `driver-${bone.uuid}`,
        name: config.name,
      }),
      uuid,
    ),
  );
  return mergeClips(perBone, config.name, config.duration, config.loop, uuid);
}

function buildSymmetric(config: AssistantConfig, bones: readonly BoneInfo[]): AssistantResult {
  const pairs = findSymmetricPairs(bones);
  if (pairs.length === 0) {
    return {
      ok: false,
      error: 'Fuer „symmetrisch“ braucht die Auswahl ein Links/Rechts-Paar (z.B. LeftArm + RightArm oder l_h + r_h).',
    };
  }
  const uuid = uuidFactory(config.seed);
  const leftBones = pairs.map((p) => bones.find((b) => b.uuid === p.left)).filter((b): b is BoneInfo => Boolean(b));
  const base = withFreshUuids(
    generateWaving({
      boneUuid: leftBones[0]!.uuid,
      boneName: leftBones[0]!.name,
      duration: config.duration,
      loop: config.loop,
      amplitude: config.amplitude,
      swings: Math.min(12, Math.max(1, Math.round(config.speed * config.duration))),
      seed: config.seed ?? 'symmetric-base',
      name: config.name,
    }),
    uuid,
  );
  // Konsolidiere alle linken Bones als Treiber: pro Paar dieselbe Bewegung.
  const extra = leftBones.slice(1).map((bone) =>
    withFreshUuids(
      generateWaving({
        boneUuid: bone.uuid,
        boneName: bone.name,
        duration: config.duration,
        loop: config.loop,
        amplitude: config.amplitude,
        swings: Math.min(12, Math.max(1, Math.round(config.speed * config.duration))),
        seed: config.seed ?? `symmetric-${bone.uuid}`,
        name: config.name,
      }),
      uuid,
    ),
  );
  const merged = mergeClips([base, ...extra], config.name, config.duration, config.loop, uuid);
  const symmetrized = makeSymmetric(merged, pairs, { name: config.name, seed: config.seed ?? 'symmetric' });
  return { ok: true, clip: withFreshUuids(symmetrized, uuid) };
}

function buildSecondary(config: AssistantConfig, bones: readonly BoneInfo[]): AssistantResult {
  const driver = bones[0]!;
  const target = bones[1] ?? bones[0]!;
  const uuid = uuidFactory(config.seed);
  // Verzoegerung: durch Tempo bestimmt, aber nie mehr als ein Viertel der
  // Gesamtdauer — die geerbte Bewegung muss IN der Clip-Laenge aufgehen.
  const delay = Math.min(0.6, Math.max(0.05, config.duration * 0.25), 1 / (2 * Math.max(config.speed, 0.1)));
  const window = config.duration - 2 * delay;
  if (window < 0.1) {
    return { ok: false, error: 'Fuer „Sekundaerbewegung“ ist die Dauer zu kurz (Verzoegerung passt nicht).' };
  }
  const source = driverClip({ ...config, duration: window }, [driver], uuid);
  const clip = generateSecondaryMotion({
    boneUuid: target.uuid,
    boneName: target.name,
    source,
    sourceBone: driver.uuid,
    channel: 'rotation',
    delay,
    name: config.name,
    seed: config.seed ?? 'secondary',
    loop: config.loop,
  });
  const followed = withFreshUuids(clip, uuid);
  return { ok: true, clip: mergeClips([source, followed], config.name, config.duration, config.loop, uuid) };
}

function buildStagger(config: AssistantConfig, bones: readonly BoneInfo[]): AssistantResult {
  const uuid = uuidFactory(config.seed);
  const n = Math.max(1, bones.length);
  // Versatz: Tempo legt die Kaskadenfrequenz fest; der gesamte Wellenlauf
  // endet vollstaendig innerhalb der gewaehlten Dauer.
  const step = Math.min(1 / (Math.max(config.speed, 0.1) * n), (config.duration * 0.4) / Math.max(n - 1, 1));
  const maxDelay = step * (n - 1);
  const base = driverClip({ ...config, duration: config.duration - maxDelay }, bones, uuid);
  const delays: Record<string, number> = {};
  bones.forEach((bone, index) => {
    delays[bone.uuid] = index * step;
  });
  const staggered = staggerClip(base, delays, 0, { name: config.name, seed: config.seed ?? 'stagger' });
  // Normalisiere auf die geforderte Dauer (Versatz endet IN der Clip-Laenge).
  return { ok: true, clip: mergeClips([staggered], config.name, config.duration, config.loop, uuid) };
}

function buildIdle(config: AssistantConfig, bones: readonly BoneInfo[]): AssistantResult {
  const uuid = uuidFactory(config.seed);
  const cycles = cycleCount(config);
  const cycleDuration = config.duration / cycles;
  const chest = bones.find((b) => /chest|body|torso|root/.test(b.name.toLowerCase())) ?? bones[0]!;
  const waist = bones.find((b) => /hips|waist|pelvis/.test(b.name.toLowerCase())) ?? bones[1 % bones.length]!;
  const head = bones.find((b) => /head/.test(b.name.toLowerCase()));
  const perCycle: AnimationClip[] = [];
  for (let i = 0; i < cycles; i += 1) {
    const cycle = withFreshUuids(
      generateIdle({
        boneUuid: chest.uuid,
        chestBone: chest.uuid,
        waistBone: waist.uuid,
        headBone: head?.uuid,
        headAmplitude: config.amplitude,
        duration: cycleDuration,
        loop: config.loop,
        seed: config.seed ?? `idle-${i}`,
        name: config.name,
      }),
      uuid,
    );
    const trimmed: AnimationClip = { ...cycle, length: cycleDuration, animators: trimAnimators(cycle, cycleDuration) };
    perCycle.push(withFreshUuids(offsetClip(trimmed, i * cycleDuration, config.name), uuid));
  }
  return { ok: true, clip: mergeClips(perCycle, config.name, config.duration, config.loop, uuid) };
}

/** Oeffentlicher Einstieg: Config + Bones -> echter Kern-Clip oder Fehler. */
export function buildAssistantClip(config: AssistantConfig, bones: readonly BoneInfo[]): AssistantResult {
  const type = findGeneratorType(config.generatorId);
  if (!type) return { ok: false, error: `Unbekannter Generatortyp '${config.generatorId}'.` };
  if (!config.name.trim()) return { ok: false, error: 'Die Animation braucht einen Namen.' };
  if (!Number.isFinite(config.duration) || config.duration < ASSISTANT_LIMITS.minDuration || config.duration > ASSISTANT_LIMITS.maxDuration) {
    return { ok: false, error: `Dauer muss zwischen ${ASSISTANT_LIMITS.minDuration} und ${ASSISTANT_LIMITS.maxDuration} Sekunden liegen.` };
  }
  if (!Number.isFinite(config.speed) || config.speed < ASSISTANT_LIMITS.minSpeed || config.speed > ASSISTANT_LIMITS.maxSpeed) {
    return { ok: false, error: `Tempo muss zwischen ${ASSISTANT_LIMITS.minSpeed} und ${ASSISTANT_LIMITS.maxSpeed} liegen.` };
  }
  if (!Number.isFinite(config.amplitude) || config.amplitude < ASSISTANT_LIMITS.minAmplitude || config.amplitude > ASSISTANT_LIMITS.maxAmplitude) {
    return { ok: false, error: `Staerke muss zwischen ${ASSISTANT_LIMITS.minAmplitude} und ${ASSISTANT_LIMITS.maxAmplitude} liegen.` };
  }
  const byUuid = new Map(bones.map((b) => [b.uuid, b]));
  const selected: BoneInfo[] = [];
  for (const uuid of config.boneUuids) {
    const bone = byUuid.get(uuid);
    if (bone) selected.push(bone);
  }
  if (selected.length < type.minBones) {
    return { ok: false, error: `Fuer „${type.label}“ mindestens ${type.minBones} Koerperteil(e) auswaehlen.` };
  }

  try {
    switch (config.generatorId) {
      case 'breathing':
        return {
          ok: true,
          clip: buildChained(config, selected, (bone, uuid) =>
            withFreshUuids(
              generateBreathing({
                boneUuid: bone.uuid,
                boneName: bone.name,
                duration: config.duration,
                loop: config.loop,
                positionAmplitude: config.amplitude,
                seed: config.seed ?? `breathing-${bone.uuid}`,
                name: config.name,
              }),
              uuid,
            ),
          ),
        };
      case 'bobbing':
      case 'stagger': {
        if (config.generatorId === 'stagger') return buildStagger(config, selected);
        return {
          ok: true,
          clip: buildChained(config, selected, (bone, uuid) =>
            withFreshUuids(
              generateBobbing({
                boneUuid: bone.uuid,
                boneName: bone.name,
                duration: config.duration,
                loop: config.loop,
                amplitude: config.amplitude,
                rotationAmplitude: Math.max(1, config.amplitude * 4),
                seed: config.seed ?? `bobbing-${bone.uuid}`,
                name: config.name,
              }),
              uuid,
            ),
          ),
        };
      }
      case 'blink':
        return {
          ok: true,
          clip: buildChained(config, selected, (bone, uuid) =>
            withFreshUuids(
              generateBlink({
                boneUuid: bone.uuid,
                boneName: bone.name,
                duration: config.duration,
                loop: config.loop,
                closed: Math.max(0.02, 1 - config.amplitude),
                seed: config.seed ?? `blink-${bone.uuid}`,
                name: config.name,
              }),
              uuid,
            ),
          ),
        };
      case 'nodding':
      case 'headshake':
      case 'waving':
      case 'trembling':
        return { ok: true, clip: buildDirect(config, selected) };
      case 'idle':
        return buildIdle(config, selected);
      case 'secondary':
        return buildSecondary(config, selected);
      case 'symmetric':
        return buildSymmetric(config, selected);
      default:
        return { ok: false, error: `Generatortyp '${config.generatorId}' ist nicht implementiert.` };
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/* ------------------------------------------------------------------ */
/* Links/Rechts-Paare fuer „symmetrisch“                               */
/* ------------------------------------------------------------------ */

function sideKey(name: string): { key: string; side: -1 | 1 | 0 } {
  const n = name.toLowerCase();
  if (/left/.test(n)) return { key: n.replace(/left/g, '§'), side: -1 };
  if (/right/.test(n)) return { key: n.replace(/right/g, '§'), side: 1 };
  if (/^l[_\-.]?/.test(n)) return { key: n.replace(/^l/, '§'), side: -1 };
  if (/^r[_\-.]?/.test(n)) return { key: n.replace(/^r/, '§'), side: 1 };
  if (/[_\-.]l\d*$/.test(n)) return { key: n.replace(/[_\-.]l(\d*)$/, '_§$1'), side: -1 };
  if (/[_\-.]r\d*$/.test(n)) return { key: n.replace(/[_\-.]r(\d*)$/, '_§$1'), side: 1 };
  if (/l$/.test(n)) return { key: `${n.slice(0, -1)}§`, side: -1 };
  if (/r$/.test(n)) return { key: `${n.slice(0, -1)}§`, side: 1 };
  return { key: n, side: 0 };
}

/**
 * Findet Links/Rechts-Paare unter den ausgewaehlten Bones. Allein Paare
 * werden gespiegelt — unpaarte Bones bleiben unangetastet, daher ist die
 * Namens-Heuristik gefahrlos (falsch erkannte Seiten erzeugen kein Paar).
 */
export function findSymmetricPairs(bones: readonly BoneInfo[]): SymmetricPair[] {
  const left = new Map<string, string>();
  const right = new Map<string, string>();
  for (const bone of bones) {
    const { key, side } = sideKey(bone.name);
    if (side === -1) left.set(key, bone.uuid);
    else if (side === 1) right.set(key, bone.uuid);
  }
  const pairs: SymmetricPair[] = [];
  for (const [key, leftUuid] of left) {
    const rightUuid = right.get(key);
    if (rightUuid) pairs.push({ left: leftUuid, right: rightUuid });
  }
  return pairs;
}

/* ------------------------------------------------------------------ */
/* Vorschau + Uebergabe in den existierenden Editor                    */
/* ------------------------------------------------------------------ */

/** Live-Pose-Vorschau ueber den ECHTEN Kern `evaluateAt`. */
export function previewPoseAt(clip: AnimationClip, time: number): Pose {
  return evaluateAt(clip, time);
}

const assistantHandoff = new Map<string, AnimationClip>();

/** Legt den fertigen Clip fuer die Uebergabe in die Editor-Session ab. */
export function storeAssistantClip(clip: AnimationClip): string {
  assistantHandoff.set(clip.uuid, clip);
  return clip.uuid;
}

/** Liefert einen uebergebenen Clip, OHNE ihn zu konsumieren (StrictMode-sicher). */
export function peekAssistantClip(id: string): AnimationClip | null {
  return assistantHandoff.get(id) ?? null;
}

/** Entfernt einen uebergebenen Clip wieder (fuer Tests/Routinen). */
export function clearAssistantClip(id: string): void {
  assistantHandoff.delete(id);
}
