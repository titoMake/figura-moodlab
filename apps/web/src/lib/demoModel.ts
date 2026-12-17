/**
 * 3D-Modellquelle des Editors (BLOCKER 04 Integration): Das EIGENE,
 * MIT-lizenzierte Demo-Modell wird EINE MAL ueber die Subpath-Export von
 * `@moodlab/figura-format` eingebunden und EINE MAL mit `parseBbmodel`
 * geparst. Der 3D-Viewport bindet genau diese `ParsedBbmodel`-Instanz —
 * keine zweite Modellquelle, keine eigene Geometrie, keine Zweit-Copy.
 *
 * Die Web-App kennt damit nur eine Modellquelle: das Demo-Modell. Importierte
 * Nutzer-Modelle koennten dieselben Helfer (parseBbmodel + buildElementToBoneMap
 * + buildViewportBones) verwenden — die hier bewusst modulbar gehalten werden,
 * damit der Viewport auch fremde geparste Modelle rendert.
 */
import {
  parseBbmodel,
  type ParsedBbmodel,
  type ModelStructure,
  type OutlinerNode,
} from '@moodlab/figura-format';
import demoJson from '@moodlab/figura-format/data/demo.bbmodel.json';

let cached: ParsedBbmodel | null = null;

/** Ein animierbarer Bone mit seiner Position in der Outliner-Hierarchie. */
export interface ViewportBone {
  uuid: string;
  name: string;
  /** Direct child bone uuids (Outliner). */
  childBoneUuids: string[];
  /** Element-UUIDs, die diesem Bone direkt zugeordnet sind. */
  elementUuids: string[];
  depth: number;
}

/**
 * Parst das Demo-Modell und memoisiert das Ergebnis (parseBbmodel ist der
 * einzige Parse-Pfad — dieselbe Funktion wie beim Import).
 */
export function getDemoModel(): ParsedBbmodel {
  if (cached) return cached;
  cached = parseBbmodel(demoJson);
  return cached;
}

/**
 * Element -> Bone-Karte aus der Modellstruktur: jedes Element (Cube/Mesh) ist
 * im Outliner genau einem Bone (Group) untergeordnet. Der Viewport nutzt die
 * Karte, um aus einer Raycast-Auswahl (Element) den animierbaren Bone zu
 * bestimmen — so wird "Teil anklicken = Bone auswaehlen" moeglich.
 */
export function buildElementToBoneMap(model: ModelStructure): Map<string, string> {
  const map = new Map<string, string>();
  for (const element of model.elements) {
    if (element.parent) map.set(element.uuid, element.parent);
  }
  return map;
}

/**
 * Hierarchie-Liste fuer das Modell-Panel: alle Bones in Outliner-Reihenfolge
 * mit Depth, Kind-Bones und direkt zugeordneten Elementen.
 */
export function buildViewportBones(model: ModelStructure): ViewportBone[] {
  const byUuid = new Map<string, ViewportBone>();
  for (const bone of model.bones) {
    byUuid.set(bone.uuid, {
      uuid: bone.uuid,
      name: bone.name,
      childBoneUuids: [],
      elementUuids: [],
      depth: 0,
    });
  }
  const result: ViewportBone[] = [];

  // Die Outliner-Hierarchie ist verschachtelt (Kinder liegen in `children`,
  // nicht als separate Top-Level-Eintraege). Alle Group-Knoten in eine flache
  // Map legen, damit jeder Bone beim Walk auffindbar ist.
  const nodeByUuid = new Map<string, OutlinerNode>();
  const index = (node: OutlinerNode): void => {
    nodeByUuid.set(node.uuid, node);
    for (const child of node.children) if (child.type === 'group') index(child);
  };
  for (const root of model.outliner) index(root);

  const walk = (uuid: string, depth: number): void => {
    const node = nodeByUuid.get(uuid);
    const bone = byUuid.get(uuid);
    if (!node || !bone) return;
    bone.depth = depth;
    result.push(bone);
    for (const child of node.children) {
      if (child.type === 'group') {
        bone.childBoneUuids.push(child.uuid);
        walk(child.uuid, depth + 1);
      } else {
        bone.elementUuids.push(child.uuid);
      }
    }
  };

  for (const rootUuid of model.rootUuids) walk(rootUuid, 0);
  return result;
}
