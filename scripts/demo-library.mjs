#!/usr/bin/env node
/**
 * demo-library.mjs — vollstaendig eigene Demo-Assets fuer Mission 4.
 *
 * Erzeugt ZWEI Artefakte, beide ausnahmslos NEU berechnet (kein Copieren
 * aus dem privaten Avatar-Datensatz `source-model.json` / `mood-animations.json`):
 *
 *   1. `model`       -> packages/figura-format/data/demo.bbmodel.json
 *        Minimaler Figura-kompatibler Demo-Koerper (Kopf, Torso, Arme,
 *        Beine) mit sinnvollen Pivot-Origins, klarer Bone-Hierarchie und
 *        einer SELBST erzeugten 32x32-Pixel-PNG-Textur (per Skript kodiert,
 *        eingebettet als base64 data-URL).
 *
 *   2. `animations`  -> tests/own-animation-fixtures/<kategorie>-<intensitaet>.animation.json
 *        24 eigene Beispiel-Animationen = 8 Kategorien
 *        (neutral, happy, scared, tense, annoyed, exhausted, energetic, angry)
 *        x genau 3 Intensitaetsstufen (subtle, normal, intense).
 *        Alle Keyframes entstehen NEU ueber die vorhandenen prozeduralen
 *        Generatoren des Shared Cores (`@moodlab/animation-core`) mit
 *        deterministischen Seeds — keine Daten aus alten Clips.
 *
 *   3. `validate`    -> liest beide Artefakte zurueck und prueft real:
 *        parseBbmodel + validateExport (0 Fehler), 24 eindeutige Clips,
 *        Byte-identische Reproduzierbarkeit (Determinismus) und
 *        NICHT-Vorhandensein von Markern des privaten Datensatzes.
 *
 * Nutzung (Repo-Wurzel, nach `pnpm build`):
 *   node scripts/demo-library.mjs model
 *   node scripts/demo-library.mjs animations [--out tests/own-animation-fixtures]
 *   node scripts/demo-library.mjs validate [--out tests/own-animation-fixtures]
 *   node scripts/demo-library.mjs all
 *
 * Lizenz: eigene Erzeugnisse, veroeffentlicht unter der Repo-MIT-Lizenz,
 * siehe docs/LICENSE_ASSETS.md.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import process from 'node:process';
import zlib from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..');
const coreUrl = new URL('../packages/figura-format/dist/index.js', import.meta.url);

/* ------------------------------------------------------------------ */
/* Kleiner deterministischer PNG-Encoder (RGBA, 8 Bit)                */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 4 + 1)] = 0; // Filter: None
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Eigene Pixel-Textur, prozedural gezeichnet (32x32 RGBA):
 * 8x8-Kacheln pro Koerperteil — Kopf mit einfachem Pixel-Gesicht
 * (2 Augen, Mund), Torso (Hemd + Brustband), Arme (Haut + Aermel),
 * Beine (Hose + Schuhe). Freie Flaechen bleiben transparent.
 */
function buildDemoTexturePng() {
  const S = 32;
  const px = Buffer.alloc(S * S * 4, 0);
  const put = (x, y, [r, g, b, a = 255]) => {
    const i = (y * S + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
  };
  const tile = (x0, y0, color) => {
    for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) put(x0 + x, y0 + y, color);
  };

  const SKIN = [232, 186, 152];
  const SHIRT = [58, 150, 168];
  const SHIRT_DARK = [38, 104, 120];
  const PANTS = [62, 80, 132];
  const SHOE = [36, 36, 48];
  const EYE = [40, 40, 60];
  const MOUTH = [150, 80, 80];

  // Kopf-Kachel (0,0): Haut + Gesicht
  tile(0, 0, SKIN);
  put(2, 3, EYE); put(5, 3, EYE);          // Augen
  put(3, 5, MOUTH); put(4, 5, MOUTH);      // Mund
  // Torso-Kachel (8,0): Hemd + Brustband
  tile(8, 0, SHIRT);
  for (let x = 8; x < 16; x += 1) put(x, 7, SHIRT_DARK);
  // Arm-Kacheln (16,0)/(24,0): Haut + Aermel oben
  tile(16, 0, SKIN); tile(24, 0, SKIN);
  for (let x = 16; x < 24; x += 1) put(x, 0, SHIRT_DARK);
  for (let x = 24; x < 32; x += 1) put(x, 0, SHIRT_DARK);
  // Bein-Kacheln (0,8)/(8,8): Hose + Schuh unten
  tile(0, 8, PANTS); tile(8, 8, PANTS);
  for (let x = 0; x < 16; x += 1) put(x, 15, SHOE);

  return encodePng(S, S, px);
}

/* ------------------------------------------------------------------ */
/* Deterministische, UUID-förmige IDs aus stabilen Namen              */
/* ------------------------------------------------------------------ */

function demoUuid(key) {
  const hex = createHash('sha1').update(`moodlab-demo:${key}`).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/* ------------------------------------------------------------------ */
/* Modell: eigener blockiger Demo-Koerper                             */
/* ------------------------------------------------------------------ */

const FACE_SIDES = ['north', 'east', 'south', 'west', 'up', 'down'];

function cubeFaces(region) {
  // region = [x0, y0, x1, y1] in Texturpixeln (32x32-Aufloesung)
  const faces = {};
  for (const side of FACE_SIDES) {
    faces[side] = { uv: [...region], texture: 0, rotation: 0 };
  }
  return faces;
}

/**
 * Baut die demo.bbmodel.json-Struktur: 6 Cubes, 7 Bones,
 * Hierarchie Root -> Torso -> (Head, ArmLeft, ArmRight, LegLeft, LegRight).
 * Alle Zahlen hier sind frisch gewaehlte Standard-Humanoid-Blockmasse
 * (Kopf 8x8x8 ueber Torso 8x12x4, Arme/Beine 4x12x4) — nichts davon stammt
 * aus einem bestehenden Modell.
 */
function buildDemoModel() {
  const png = buildDemoTexturePng();
  const textureSource = `data:image/png;base64,${png.toString('base64')}`;

  const uuids = {
    root: demoUuid('group/root'),
    torso: demoUuid('group/torso'),
    head: demoUuid('group/head'),
    armL: demoUuid('group/arm_left'),
    armR: demoUuid('group/arm_right'),
    legL: demoUuid('group/leg_left'),
    legR: demoUuid('group/leg_right'),
    torsoCube: demoUuid('cube/torso'),
    headCube: demoUuid('cube/head'),
    armLCube: demoUuid('cube/arm_left'),
    armRCube: demoUuid('cube/arm_right'),
    legLCube: demoUuid('cube/leg_left'),
    legRCube: demoUuid('cube/leg_right'),
    tex: demoUuid('texture/skin'),
  };

  const elements = [
    {
      name: 'TorsoCube', uuid: uuids.torsoCube, type: 'cube',
      from: [-4, 12, -2], to: [4, 24, 2], origin: [0, 12, 0],
      faces: cubeFaces([8, 0, 16, 8]),
    },
    {
      name: 'HeadCube', uuid: uuids.headCube, type: 'cube',
      from: [-4, 24, -4], to: [4, 32, 4], origin: [0, 24, 0],
      faces: cubeFaces([0, 0, 8, 8]),
    },
    {
      name: 'ArmLeftCube', uuid: uuids.armLCube, type: 'cube',
      from: [4, 12, -2], to: [8, 24, 2], origin: [6, 22, 0],
      faces: cubeFaces([16, 0, 24, 8]),
    },
    {
      name: 'ArmRightCube', uuid: uuids.armRCube, type: 'cube',
      from: [-8, 12, -2], to: [-4, 24, 2], origin: [-6, 22, 0],
      faces: cubeFaces([24, 0, 32, 8]),
    },
    {
      name: 'LegLeftCube', uuid: uuids.legLCube, type: 'cube',
      from: [0, 0, -2], to: [4, 12, 2], origin: [2, 12, 0],
      faces: cubeFaces([0, 8, 8, 16]),
    },
    {
      name: 'LegRightCube', uuid: uuids.legRCube, type: 'cube',
      from: [-4, 0, -2], to: [0, 12, 2], origin: [-2, 12, 0],
      faces: cubeFaces([8, 8, 16, 16]),
    },
  ].map((e) => ({ ...e, autouv: 0, color: 0, export: true, visibility: true, locked: false }));

  const groups = [
    { name: 'Root', uuid: uuids.root, origin: [0, 0, 0], rotation: [0, 0, 0], children: [uuids.torso], export: true, visibility: true, isOpen: true },
    { name: 'Torso', uuid: uuids.torso, origin: [0, 12, 0], rotation: [0, 0, 0], children: [uuids.torsoCube, uuids.head, uuids.armL, uuids.armR, uuids.legL, uuids.legR], export: true, visibility: true, isOpen: true },
    { name: 'Head', uuid: uuids.head, origin: [0, 24, 0], rotation: [0, 0, 0], children: [uuids.headCube], export: true, visibility: true, isOpen: true },
    { name: 'ArmLeft', uuid: uuids.armL, origin: [6, 22, 0], rotation: [0, 0, 0], children: [uuids.armLCube], export: true, visibility: true, isOpen: true },
    { name: 'ArmRight', uuid: uuids.armR, origin: [-6, 22, 0], rotation: [0, 0, 0], children: [uuids.armRCube], export: true, visibility: true, isOpen: true },
    { name: 'LegLeft', uuid: uuids.legL, origin: [2, 12, 0], rotation: [0, 0, 0], children: [uuids.legLCube], export: true, visibility: true, isOpen: true },
    { name: 'LegRight', uuid: uuids.legR, origin: [-2, 12, 0], rotation: [0, 0, 0], children: [uuids.legRCube], export: true, visibility: true, isOpen: true },
  ];

  return {
    meta: {
      format_version: '5.0',
      model_format: 'figura',
      box_uv: false,
      model_name: 'moodlab-demo-figure',
      creation: 'authored fresh by scripts/demo-library.mjs (Mission 4); MIT, see docs/LICENSE_ASSETS.md',
    },
    name: 'moodlab-demo-figure',
    resolution: { width: 32, height: 32 },
    elements,
    groups,
    outliner: [
      {
        name: 'Root', uuid: uuids.root, isOpen: true,
        children: [
          {
            name: 'Torso', uuid: uuids.torso, isOpen: true,
            children: [
              uuids.torsoCube,
              { name: 'Head', uuid: uuids.head, isOpen: true, children: [uuids.headCube] },
              { name: 'ArmLeft', uuid: uuids.armL, isOpen: true, children: [uuids.armLCube] },
              { name: 'ArmRight', uuid: uuids.armR, isOpen: true, children: [uuids.armRCube] },
              { name: 'LegLeft', uuid: uuids.legL, isOpen: true, children: [uuids.legLCube] },
              { name: 'LegRight', uuid: uuids.legR, isOpen: true, children: [uuids.legRCube] },
            ],
          },
        ],
      },
    ],
    textures: [
      {
        name: 'demo_skin', id: '0', uuid: uuids.tex,
        width: 32, height: 32,
        relative_path: 'demo_skin.png',
        source: textureSource,
        internal: true,
      },
    ],
    animations: [],
  };
}

const DEMO_MODEL_PATH = join(repoRoot, 'packages/figura-format/data/demo.bbmodel.json');

function cmdModel(fmt) {
  const model = buildDemoModel();
  writeFileSync(DEMO_MODEL_PATH, `${JSON.stringify(model, null, 2)}\n`);
  const raw = JSON.parse(readFileSync(DEMO_MODEL_PATH, 'utf8'));
  const parsed = fmt.parseBbmodel(raw);
  const validation = fmt.validateExport(parsed.document, parsed.model, { raw });
  if (!validation.ok) {
    console.error('demo.bbmodel.json validiert NICHT:');
    for (const issue of validation.errors) console.error('  ', issue.code, issue.path, issue.message);
    process.exit(1);
  }
  console.log(`OK model ${DEMO_MODEL_PATH} (bones=${parsed.model.bones.length}, elements=${parsed.model.elements.length}, textures=${parsed.model.textures.length}, errors=0)`);
  return raw;
}

/* ------------------------------------------------------------------ */
/* Animationen: 8 Kategorien x 3 Intensitaeten ueber Shared-Core-Gen   */
/* ------------------------------------------------------------------ */

const CATEGORIES = ['neutral', 'happy', 'scared', 'tense', 'annoyed', 'exhausted', 'energetic', 'angry'];
const INTENSITIES = ['subtle', 'normal', 'intense'];
const INTENSITY_SCALE = { subtle: 0.55, normal: 1, intense: 1.75 };
const INTENSITY_DURATION = { subtle: 1.2, normal: 1, intense: 0.85 };

function boneUuidsFromModel(modelRaw) {
  const byName = {};
  for (const g of modelRaw.groups) byName[g.name] = g.uuid;
  for (const required of ['Root', 'Torso', 'Head', 'ArmLeft', 'ArmRight', 'LegLeft', 'LegRight']) {
    if (!byName[required]) throw new Error(`demo.bbmodel.json: Bone '${required}' fehlt`);
  }
  return byName;
}

/** Fuegt Generatoren-Clips zu einem Clip mit mehreren animators zusammen. */
function mergeClips(clips, name, seedFactory) {
  const animators = {};
  let maxTime = 0;
  for (const clip of clips) {
    maxTime = Math.max(maxTime, clip.length);
    for (const [bone, animator] of Object.entries(clip.animators)) {
      for (const kf of animator.keyframes) maxTime = Math.max(maxTime, kf.time);
      const existing = animators[bone];
      if (!existing) {
        animators[bone] = { ...animator, keyframes: [...animator.keyframes] };
      } else {
        existing.keyframes.push(...animator.keyframes);
      }
    }
  }
  for (const animator of Object.values(animators)) {
    animator.keyframes.sort((a, b) => a.time - b.time || (a.uuid < b.uuid ? -1 : 1));
  }
  return {
    uuid: seedFactory(),
    name,
    length: maxTime,
    loop: 'loop',
    override: false,
    snapping: 24,
    animators,
  };
}

/**
 * Rezept pro Kategorie. Jedes Rezept kombiniert ausschliesslich vorhandene
 * Generatoren aus @moodlab/animation-core (Breathing, Bobbing, Nodding,
 * HeadShake, Waving, Trembling, Blink, SecondaryMotion, Symmetric,
 * Procedural-Presets) — Amplituden/Dauern sind ueber k = Intensitaet skaliert.
 */
function buildCategoryClip(category, intensity, bones, core) {
  const k = INTENSITY_SCALE[intensity];
  const d = INTENSITY_DURATION[intensity];
  const seedRoot = `moodlab-demo-lib:${category}:${intensity}`;
  const g = core;
  const parts = [];

  const DUR = (base) => Number((base * d).toFixed(3));

  if (category === 'neutral') {
    parts.push(g.generateBreathing({ boneUuid: bones.Torso, boneName: 'Torso', duration: DUR(4), positionAmplitude: 0.25 * k, scaleAmplitude: 0.015 * k, samples: 12, seed: `${seedRoot}:breath`, name: 'breath' }));
    parts.push(g.generateBobbing({ boneUuid: bones.Root, boneName: 'Root', duration: DUR(4), amplitude: 0.22 * k, rotationAmplitude: 1 * k, samples: 10, seed: `${seedRoot}:bob`, name: 'bob' }));
    parts.push(g.generateNodding({ boneUuid: bones.Head, boneName: 'Head', duration: DUR(4), amplitude: 1.6 * k, repeats: 2, seed: `${seedRoot}:nod`, name: 'nod' }));
  } else if (category === 'happy') {
    parts.push(g.generateBobbing({ boneUuid: bones.Root, boneName: 'Root', duration: DUR(1.8), amplitude: 0.7 * k, rotationAmplitude: 3 * k, samples: 12, seed: `${seedRoot}:bounce`, name: 'bounce' }));
    parts.push(g.generateNodding({ boneUuid: bones.Head, boneName: 'Head', duration: DUR(1.8), amplitude: 8 * k, repeats: 2, seed: `${seedRoot}:nod`, name: 'nod' }));
    parts.push(g.generateWaving({ boneUuid: bones.ArmLeft, boneName: 'ArmLeft', duration: DUR(1.8), amplitude: 18 * k, swings: 3, baseAngle: 10 * k, seed: `${seedRoot}:wave`, name: 'wave' }));
  } else if (category === 'scared') {
    parts.push(g.generateTrembling({ boneUuid: bones.Head, boneName: 'Head', duration: DUR(1.5), amplitude: 2.6 * k, frequency: 13, decay: intensity === 'subtle' ? 0.5 : 0, seed: `${seedRoot}:tremble`, name: 'tremble' }));
    parts.push(g.generateTrembling({ boneUuid: bones.Torso, boneName: 'Torso', duration: DUR(1.5), amplitude: 1.1 * k, frequency: 9, seed: `${seedRoot}:shiver`, name: 'shiver' }));
    parts.push(g.generateBobbing({ boneUuid: bones.Root, boneName: 'Root', duration: DUR(1.5), amplitude: 0.16 * k, rotationAmplitude: 0.8 * k, samples: 8, seed: `${seedRoot}:cower`, name: 'cower' }));
  } else if (category === 'tense') {
    parts.push(g.generateBreathing({ boneUuid: bones.Torso, boneName: 'Torso', duration: DUR(2.2), positionAmplitude: 0.18 * k, scaleAmplitude: 0.01 * k, samples: 16, seed: `${seedRoot}:breath`, name: 'breath' }));
    parts.push(g.generateTrembling({ boneUuid: bones.ArmLeft, boneName: 'ArmLeft', duration: DUR(2.2), amplitude: 0.7 * k, frequency: 6, seed: `${seedRoot}:tight`, name: 'tight' }));
    parts.push(g.generateNodding({ boneUuid: bones.Head, boneName: 'Head', duration: DUR(2.2), amplitude: -2.2 * k, repeats: 1, seed: `${seedRoot}:stare`, name: 'stare' }));
  } else if (category === 'annoyed') {
    parts.push(g.generateHeadShake({ boneUuid: bones.Head, boneName: 'Head', duration: DUR(1.6), amplitude: 9 * k, repeats: 2, seed: `${seedRoot}:shake`, name: 'shake' }));
    parts.push(g.generateWaving({ boneUuid: bones.ArmRight, boneName: 'ArmRight', duration: DUR(1.6), amplitude: 7 * k, swings: 2, baseAngle: -4 * k, seed: `${seedRoot}:flick`, name: 'flick' }));
    parts.push(g.generateBreathing({ boneUuid: bones.Torso, boneName: 'Torso', duration: DUR(1.6), positionAmplitude: 0.12 * k, scaleAmplitude: 0.008 * k, samples: 20, seed: `${seedRoot}:huff`, name: 'huff' }));
  } else if (category === 'exhausted') {
    const driver = g.generateBobbing({ boneUuid: bones.Torso, boneName: 'Torso', duration: DUR(3.4), amplitude: 0.34 * k, rotationAmplitude: 2.4 * k, samples: 8, seed: `${seedRoot}:heave`, name: 'heave' });
    parts.push(driver);
    parts.push(g.generateSecondaryMotion({ boneUuid: bones.Head, boneName: 'Head', source: driver, sourceBone: bones.Torso, channel: 'rotation', delay: 0.28, damping: 0.6, name: 'droop', seed: `${seedRoot}:droop` }));
    parts.push(g.generateWaving({ boneUuid: bones.ArmLeft, boneName: 'ArmLeft', duration: DUR(3.4), amplitude: 3.2 * k, swings: 1, baseAngle: -6 * k, seed: `${seedRoot}:sag`, name: 'sag' }));
  } else if (category === 'energetic') {
    parts.push(g.generateBobbing({ boneUuid: bones.Root, boneName: 'Root', duration: DUR(1.1), amplitude: 1.1 * k, rotationAmplitude: 5 * k, samples: 16, seed: `${seedRoot}:hop`, name: 'hop' }));
    const armWave = g.generateWaving({ boneUuid: bones.ArmLeft, boneName: 'ArmLeft', duration: DUR(1.1), amplitude: 26 * k, swings: 4, baseAngle: 14 * k, seed: `${seedRoot}:pump`, name: 'pump' });
    parts.push(armWave);
    parts.push(g.generateNodding({ boneUuid: bones.Head, boneName: 'Head', duration: DUR(1.1), amplitude: 11 * k, repeats: 3, seed: `${seedRoot}:beat`, name: 'beat' }));
  } else if (category === 'angry') {
    parts.push(g.generateHeadShake({ boneUuid: bones.Head, boneName: 'Head', duration: DUR(1.4), amplitude: 14 * k, repeats: 3, seed: `${seedRoot}:snarl`, name: 'snarl' }));
    const fist = g.generateTrembling({ boneUuid: bones.ArmLeft, boneName: 'ArmLeft', duration: DUR(1.4), amplitude: 3.4 * k, frequency: 10, seed: `${seedRoot}:fist`, name: 'fist' });
    parts.push(fist);
    parts.push(g.generateTrembling({ boneUuid: bones.Torso, boneName: 'Torso', duration: DUR(1.4), amplitude: 1.4 * k, frequency: 7, seed: `${seedRoot}:seethe`, name: 'seethe' }));
  } else {
    throw new Error(`Unbekannte Kategorie ${category}`);
  }

  let clip = mergeClips(parts, `mood_${category}_${intensity}`, () => g.createUuidFactory(`${seedRoot}:clip`)());
  if (category === 'happy' || category === 'energetic' || category === 'angry') {
    // Spiegelpaar links/rechts ueber vorhandenen makeSymmetric-Generator
    clip = g.makeSymmetric(clip, [{ left: bones.ArmLeft, right: bones.ArmRight }], {
      name: clip.name,
      seed: `${seedRoot}:sym`,
    });
    clip.length = Math.max(clip.length, ...Object.values(clip.animators).flatMap((a) => a.keyframes.map((kf) => kf.time)));
  }
  return clip;
}

function clipToFixture(clip, category, intensity) {
  return {
    format: 'figura-animation',
    format_version: 1,
    generator: 'scripts/demo-library.mjs',
    generator_version: 'moodlab-demo-library-v1',
    target_model: 'packages/figura-format/data/demo.bbmodel.json',
    license: 'MIT (see docs/LICENSE_ASSETS.md) — own generated content',
    category,
    intensity,
    animation: clip,
  };
}

const DEFAULT_OUT = join(repoRoot, 'tests/own-animation-fixtures');

function cmdAnimations(core, outDir) {
  const modelRaw = JSON.parse(readFileSync(DEMO_MODEL_PATH, 'utf8'));
  const bones = boneUuidsFromModel(modelRaw);
  mkdirSync(outDir, { recursive: true });
  const index = {
    format: 'moodlab-demo-animation-library',
    format_version: 1,
    generator: 'scripts/demo-library.mjs',
    generator_version: 'moodlab-demo-library-v1',
    target_model: 'packages/figura-format/data/demo.bbmodel.json',
    license: 'MIT (see docs/LICENSE_ASSETS.md) — own generated content',
    categories: CATEGORIES,
    intensities: INTENSITIES,
    clips: [],
  };
  for (const category of CATEGORIES) {
    for (const intensity of INTENSITIES) {
      const clip = buildCategoryClip(category, intensity, bones, core);
      const fixture = clipToFixture(clip, category, intensity);
      const file = `${category}-${intensity}.animation.json`;
      writeFileSync(join(outDir, file), `${JSON.stringify(fixture, null, 2)}\n`);
      const keyframes = Object.values(clip.animators).reduce((n, a) => n + a.keyframes.length, 0);
      index.clips.push({
        file,
        name: clip.name,
        category,
        intensity,
        length: clip.length,
        keyframes,
        bones: Object.keys(clip.animators).length,
      });
    }
  }
  writeFileSync(join(outDir, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  console.log(`OK animations ${index.clips.length} Clips -> ${outDir}`);
  return index.clips.length;
}

/* ------------------------------------------------------------------ */
/* Validate: real zuruecklesen, validieren, Determinismus belegen     */
/* ------------------------------------------------------------------ */

function privateMarkerSet() {
  // Marker des privaten Datensatzes: Clip-Namen + alle vorkommenden UUIDs.
  const markers = new Set();
  const names = new Set();
  const kfSignatures = new Set();
  const moodPath = join(repoRoot, 'apps/web/src/data/mood-animations.json');
  const srcPath = join(repoRoot, 'packages/figura-format/data/source-model.json');
  for (const p of [moodPath, srcPath]) {
    if (!existsSync(p)) continue;
    const data = JSON.parse(readFileSync(p, 'utf8'));
    for (const anim of data.animations ?? []) {
      if (anim.name) names.add(String(anim.name));
      for (const [uuid, animator] of Object.entries(anim.animators ?? {})) {
        markers.add(String(uuid));
        for (const kf of animator.keyframes ?? []) {
          const dp = kf.data_points?.[0] ?? {};
          kfSignatures.add(`${kf.channel}:${kf.time}:${dp.x}:${dp.y}:${dp.z}`);
        }
      }
    }
    for (const grp of data.groups ?? []) {
      // Nur UUIDs (eindeutige Bezeichner). Gruppennamen wie "Head"/"Body"
      // waeren zu generisch und wuerden eigene legitime Treffer erzeugen.
      if (grp.uuid) markers.add(String(grp.uuid));
    }
    for (const el of data.elements ?? []) {
      if (el.uuid) markers.add(String(el.uuid));
    }
    for (const tex of data.textures ?? []) {
      if (tex.uuid) markers.add(String(tex.uuid));
    }
  }
  return {
    uuids: new Set([...markers].filter((m) => m.length >= 4)),
    clipNames: names,
    kfSignatures,
  };
}

function cmdValidate(fmt, core, outDir) {
  const problems = [];
  const modelRaw = JSON.parse(readFileSync(DEMO_MODEL_PATH, 'utf8'));
  const parsedModel = fmt.parseBbmodel(modelRaw);
  const modelValidation = fmt.validateExport(parsedModel.document, parsedModel.model, { raw: modelRaw });
  if (!modelValidation.ok) problems.push(`demo.bbmodel.json: ${modelValidation.errors.length} Fehler`);

  const files = readdirSync(outDir).filter((f) => f.endsWith('.animation.json')).sort();
  if (files.length !== 24) problems.push(`Erwartet 24 .animation.json, gefunden: ${files.length}`);

  const privateMarkers = privateMarkerSet();
  const clipNames = new Set();
  const clipUuids = new Set();
  const contents = new Set();
  let keyframeTotal = 0;

  const bones = boneUuidsFromModel(modelRaw);
  for (const file of files) {
    const text = readFileSync(join(outDir, file), 'utf8');
    const fixture = JSON.parse(text);
    const clip = fixture.animation;
    if (contents.has(text)) problems.push(`${file}: Inhalt doppelt`);
    contents.add(text);
    if (clipNames.has(clip.name)) problems.push(`${file}: doppelter Clip-Name ${clip.name}`);
    clipNames.add(clip.name);
    if (clipUuids.has(clip.uuid)) problems.push(`${file}: doppelte Clip-UUID`);
    clipUuids.add(clip.uuid);

  // Keine Wiederverwendung privater Keyframe-Daten: keine Clip-Uebernahme
  // (identische Clip-Namen), keine privaten UUIDs, und keine nennenswerte
  // Ueberlappung der Keyframe-Signaturen (triviale Null-Anfangsposen einzelner
  // Keyframes duerfen zufaellig zusammentreffen, ganze Clips nicht).
  for (const marker of privateMarkers.uuids) {
    if (marker && text.includes(marker)) {
      problems.push(`${file}: private UUID '${String(marker).slice(0, 24)}' gefunden`);
      break;
    }
  }
  if (privateMarkers.clipNames.has(clip.name)) {
    problems.push(`${file}: Clip-Name '${clip.name}' stammt aus dem privaten Datensatz`);
  }
  {
    const allKf = Object.values(clip.animators).flatMap((a) => a.keyframes);
    const hits = allKf.filter((kf) => {
      const dp = kf.data_points?.[0] ?? {};
      return privateMarkers.kfSignatures.has(`${kf.channel}:${kf.time}:${dp.x}:${dp.y}:${dp.z}`);
    }).length;
    const ratio = allKf.length > 0 ? hits / allKf.length : 0;
    if (ratio > 0.5) {
      problems.push(`${file}: ${Math.round(ratio * 100)}% der Keyframes identisch zu privaten Daten`);
    }
  }

    // Real validieren: Clip + Demo-Modell durch den Export-Validator.
    const doc = fmt.parseBbmodel({ ...modelRaw, animations: [clip] });
    const validation = fmt.validateExport(doc.document, doc.model);
    if (!validation.ok) problems.push(`${file}: validateExport Fehler -> ${validation.errors.map((e) => e.code).join(',')}`);

    // Animator-Bones muessen echte Demo-Bones sein.
    for (const boneUuid of Object.keys(clip.animators)) {
      if (![bones.Root, bones.Torso, bones.Head, bones.ArmLeft, bones.ArmRight, bones.LegLeft, bones.LegRight].includes(boneUuid)) {
        problems.push(`${file}: unbekannter Bone ${boneUuid}`);
      }
    }
    keyframeTotal += Object.values(clip.animators).reduce((n, a) => n + a.keyframes.length, 0);
  }

  // Determinismus: Rezepte muessen byte-identisch reproduzierbar sein.
  if (files.length === 24) {
    const idx = JSON.parse(readFileSync(join(outDir, 'index.json'), 'utf8'));
    for (const entry of idx.clips) {
      const [category, intensity] = [entry.category, entry.intensity];
      const clip = buildCategoryClip(category, intensity, bones, core);
      const expected = `${JSON.stringify(clipToFixture(clip, category, intensity), null, 2)}\n`;
      const actual = readFileSync(join(outDir, entry.file), 'utf8');
      if (expected !== actual) problems.push(`${entry.file}: nicht deterministisch reproduzierbar`);
    }
    if (idx.clips.length !== 24) problems.push(`index.json: ${idx.clips.length} Clips statt 24`);
    const distinct = new Set(idx.clips.map((c) => c.name)).size;
    if (distinct !== 24) problems.push(`index.json: nur ${distinct} eindeutige Clip-Namen`);
  }

  if (problems.length > 0) {
    console.error('validate: PROBLEME');
    for (const p of problems) console.error('  -', p);
    process.exit(1);
  }
  console.log(`OK validate: ${files.length} Clips, ${keyframeTotal} Keyframes, 0 validateExport-Fehler, deterministisch reproduzierbar, 0 private Marker`);
}

/* ------------------------------------------------------------------ */

async function main() {
  const args = process.argv.slice(2);
  const command = args.find((a) => !a.startsWith('--')) ?? 'all';
  const outIdx = args.indexOf('--out');
  const outDir = outIdx >= 0 ? join(repoRoot, args[outIdx + 1]) : DEFAULT_OUT;

  const fmt = await import(coreUrl.href);
  const core = await import(new URL('../packages/animation-core/dist/index.js', import.meta.url).href);

  if (command === 'model' || command === 'all') cmdModel(fmt);
  if (command === 'animations' || command === 'all') cmdAnimations(core, outDir);
  if (command === 'validate' || command === 'all') cmdValidate(fmt, core, outDir);
  if (!['model', 'animations', 'validate', 'all'].includes(command)) {
    console.error(`Unbekannter Befehl '${command}'. Erlaubt: model | animations | validate | all`);
    process.exit(2);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
