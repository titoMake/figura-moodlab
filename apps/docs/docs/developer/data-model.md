# Datenmodell

## Projekt: `.moodlab.json` (schemaVersion 1)

```jsonc
{
  "schemaVersion": 1,
  "modelRef": {                    // null, solange kein Modell importiert
    "source": "/…/hero.bbmodel",   // realer Pfad in der Projektwurzel
    "bones":    [{ "uuid": "…", "name": "arm_left", "parent": "…" }],
    "elements": [{ "uuid": "…", "name": "cube" }],
    "raw": { /* komplette .bbmodel-Rohdaten — verlustfreier Rundlauf */ }
  },
  "animations": [ /* Animation[] */ ],
  "meta": {
    "name": "Held Laufen",
    "description": "", "category": "allgemein", "tags": [],
    "createdAt": "2026-12-16T…", "updatedAt": "2026-12-16T…"
  }
}
```

## Animation (Vertragstypen in `packages/mcp-server/src/contracts/index.ts`)

```ts
interface Animation {
  id: string; name: string;
  length: number;               // Sekunden
  loop: 'once' | 'loop' | 'pingpong';
  animators: Record<string /* boneUuid */, BoneAnimator>;
}
interface BoneAnimator { boneUuid: string; boneName: string; keyframes: Keyframe[]; }
interface Keyframe {
  id: string;
  channel: 'rotation' | 'position' | 'scale';
  time: number;                 // Sekunden, 0 <= time <= length
  value: [number, number, number];   // Grad / BB-Einheiten / Faktor
  interpolation: 'normal' | 'linear' | 'catmullrom' | 'bezier';
}
```

## .bbmodel-Abbildung

| Vertrag | .bbmodel |
|---|---|
| `Animation.id` | `animations[].uuid` |
| `Animation.loop` | `animations[].loop` (`once`/`loop`/`pingpong`) |
| `BoneAnimator.keyframes` | `animators{boneUuid}.keyframes[]` |
| `Keyframe.value` | `data_points[0] = {x, y, z}` |
| `Keyframe.time` | `time` (Sekunden) |

## Vertragsregeln (Contracts)

- **Der Scope ist der Vertrag:** `src/contracts/index.ts` beschreibt die
  Typen/Signaturen, die `@moodlab/animation-core` und
  `@moodlab/figura-format` erfüllen müssen, um übernommen zu werden.
- Operationen auf Animationen sind **rein** (geben neue Objekte zurück,
  mutieren die Eingabe nicht).
- Nicht im Scope beschriebene Felder der Nachbarpakete sind kein Vertrag und
  werden ignoriert.
- `src/bridge.ts` wählt zur Laufzeit die Implementierung (echtes Paket, wenn
  scope-konform, sonst Referenz `src/core/*`) und meldet die aktive Quelle über
  `get_documentation` → `activeImplementations` — nichts wird so getan, als
  wäre eine nicht vorhandene Implementierung aktiv.
