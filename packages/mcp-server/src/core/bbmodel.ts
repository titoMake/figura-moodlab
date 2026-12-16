/**
 * Referenz-Implementierung des `FiguraFormatScope`
 * (stabil, bis `@moodlab/figura-format` denselben Scope erfuellt — siehe
 * `src/contracts/index.ts`).
 */

import type {
  BBModelDocument,
  BoneInfo,
  Animation,
  FiguraFormatScope,
} from '../contracts/index.js';

export class FormatError extends Error {}

type Raw = Record<string, unknown>;

function isRaw(v: unknown): v is Raw {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function parseBbmodel(rawText: string): BBModelDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (e) {
    throw new FormatError(`Ungueltiges JSON: ${(e as Error).message}`);
  }
  if (!isRaw(parsed)) {
    throw new FormatError('.bbmodel muss ein JSON-Objekt sein.');
  }
  if (!Array.isArray(parsed.elements) || !Array.isArray(parsed.outliner)) {
    throw new FormatError('.bbmodel braucht die Felder `elements` und `outliner` (Arrays).');
  }
  return parsed as unknown as BBModelDocument;
}

export function serializeBbmodel(doc: BBModelDocument): string {
  return `${JSON.stringify(doc, null, 2)}\n`;
}

/** Bones = Outliner-Gruppen (rekursiv); wenn es keine Gruppen gibt, die
 *  Elemente als animierbare Bones. */
export function extractBones(doc: BBModelDocument): BoneInfo[] {
  const bones: BoneInfo[] = [];
  const seen = new Set<string>();
  const walk = (nodes: unknown[], parent: string | null): void => {
    for (const node of nodes) {
      if (!isRaw(node)) continue;
      if (Array.isArray(node.children)) {
        const uuid = typeof node.uuid === 'string' ? node.uuid : null;
        if (uuid && !seen.has(uuid)) {
          seen.add(uuid);
          const name = typeof node.name === 'string' ? node.name : uuid;
          bones.push({ uuid, name, parent });
          walk(node.children, uuid);
        } else {
          walk(node.children, parent);
        }
      }
    }
  };
  walk(doc.outliner as unknown[], null);

  if (bones.length === 0) {
    for (const el of doc.elements) {
      const uuid = typeof el.uuid === 'string' ? el.uuid : null;
      if (uuid && !seen.has(uuid)) {
        seen.add(uuid);
        bones.push({
          uuid,
          name: typeof el.name === 'string' ? el.name : uuid,
          parent: null,
        });
      }
    }
  }
  return bones;
}

/** BB-Loop-String aus unserem LoopMode. */
function bbLoop(loop: Animation['loop']): string {
  return loop === 'once' ? 'once' : loop;
}

/**
 * Baut das Export-Dokument: verlustfreier Klon der eingefuehrten Modellrohdaten
 * plus die aktuellen Animationen im .bbmodel-Animator-Format.
 */
export function buildExportDocument(
  modelRaw: BBModelDocument | null,
  animations: Animation[],
  name: string,
): BBModelDocument {
  const base: BBModelDocument = modelRaw
    ? (JSON.parse(JSON.stringify(modelRaw)) as BBModelDocument)
    : ({ meta: { model_format: 'figura', box_uv: true }, name, elements: [], outliner: [] } as BBModelDocument);

  base.animations = animations.map((anim) => ({
    uuid: anim.id,
    name: anim.name,
    length: anim.length,
    loop: bbLoop(anim.loop),
    override: false,
    animators: Object.fromEntries(
      Object.values(anim.animators).map((animator) => [
        animator.boneUuid,
        {
          name: animator.boneName,
          keyframes: animator.keyframes.map((kf) => ({
            channel: kf.channel,
            data_points: [{ x: kf.value[0], y: kf.value[1], z: kf.value[2] }],
            uuid: kf.id,
            time: kf.time,
            color: -1,
            interpolation: kf.interpolation,
          })),
        },
      ]),
    ),
  }));
  return base;
}

/** Import-Richtung: .bbmodel-Animationen -> Vertragstypen. */
export function animationsFromBbmodel(doc: BBModelDocument): Animation[] {
  const out: Animation[] = [];
  for (const raw of doc.animations ?? []) {
    if (!isRaw(raw)) continue;
    const id = typeof raw.uuid === 'string' ? raw.uuid : `anim-${out.length + 1}`;
    const animators: Animation['animators'] = {};
    const rawAnimators = isRaw(raw.animators) ? raw.animators : {};
    for (const [boneUuid, animator] of Object.entries(rawAnimators)) {
      if (!isRaw(animator)) continue;
      const keyframes = Array.isArray(animator.keyframes) ? animator.keyframes : [];
      animators[boneUuid] = {
        boneUuid,
        boneName: typeof animator.name === 'string' ? animator.name : boneUuid,
        keyframes: keyframes.filter(isRaw).map((kf, i) => {
          const dp = Array.isArray(kf.data_points) && isRaw(kf.data_points[0]) ? kf.data_points[0] : {};
          return {
            id: typeof kf.uuid === 'string' ? kf.uuid : `${id}-${boneUuid}-${i}`,
            channel: (['rotation', 'position', 'scale'].includes(String(kf.channel))
              ? (kf.channel as Animation['animators'][string]['keyframes'][number]['channel'])
              : 'rotation'),
            time: typeof kf.time === 'number' ? kf.time : 0,
            value: [Number(dp.x ?? 0), Number(dp.y ?? 0), Number(dp.z ?? 0)],
            interpolation: (['normal', 'linear', 'catmullrom', 'bezier'].includes(String(kf.interpolation))
              ? (kf.interpolation as 'normal')
              : 'normal'),
          };
        }),
      };
    }
    const loopRaw = String(raw.loop ?? 'once');
    out.push({
      id,
      name: typeof raw.name === 'string' ? raw.name : id,
      length: typeof raw.length === 'number' ? raw.length : 1,
      loop: loopRaw === 'loop' ? 'loop' : loopRaw === 'pingpong' ? 'pingpong' : 'once',
      animators,
    });
  }
  return out;
}

export function extractElements(doc: BBModelDocument): Array<{ uuid: string; name: string }> {
  const out: Array<{ uuid: string; name: string }> = [];
  for (const el of doc.elements) {
    const uuid = typeof el.uuid === 'string' ? el.uuid : null;
    if (uuid) out.push({ uuid, name: typeof el.name === 'string' ? el.name : uuid });
  }
  return out;
}

export const figuraFormatReference: FiguraFormatScope = {
  parseBbmodel,
  serializeBbmodel,
  extractBones,
};
